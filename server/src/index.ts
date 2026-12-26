import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { Server } from 'socket.io'
import {
  applyBackgammonMove,
  createBackgammonState,
  finishBackgammonTurn,
  getBackgammonResult,
  offerBackgammonDouble,
  respondToBackgammonDouble,
  rollBackgammonDice,
  type BackgammonMove,
  type BackgammonPlayer,
  type BackgammonState,
} from '../../src/games/tavla/engine'
import { createSeatToken, isSeatExpired, SocketRateLimiter } from './security'

type Seat = { socketId: string; token: string; disconnectedAt: number | null }
type Room = {
  id: string
  state: BackgammonState
  seats: Record<BackgammonPlayer, Seat | null>
  createdAt: number
  matchScore: Record<BackgammonPlayer, number>
  matchWinner: BackgammonPlayer | null
}
type Ack = (value: Record<string, unknown>) => void

const rooms = new Map<string, Room>()
const httpServer = createServer()
httpServer.on('request', (request, response) => {
  if (request.url?.split('?')[0] !== '/health') return
  response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  response.end(JSON.stringify({ ok: true, service: 'okey-arena-game-server', activeRooms: rooms.size }))
})
const io = new Server(httpServer, {
  cors: { origin: process.env.CLIENT_ORIGIN?.split(',') ?? ['http://localhost:5173'] },
  pingInterval: 25_000,
  pingTimeout: 20_000,
})

function seatOf(room: Room, socketId: string): BackgammonPlayer | null {
  if (room.seats.white?.socketId === socketId) return 'white'
  if (room.seats.black?.socketId === socketId) return 'black'
  return null
}
function hasSeat(socketId: string) {
  return [...rooms.values()].some((room) => seatOf(room, socketId) !== null)
}
function publicRoom(room: Room) {
  return {
    roomId: room.id,
    state: room.state,
    players: {
      white: Boolean(room.seats.white && room.seats.white.disconnectedAt === null),
      black: Boolean(room.seats.black && room.seats.black.disconnectedAt === null),
    },
    matchScore: room.matchScore,
    matchWinner: room.matchWinner,
  }
}
function broadcast(room: Room) {
  io.to(room.id).emit('room:state', publicRoom(room))
}
function ackError(ack: Ack | undefined, message: string) {
  ack?.({ ok: false, error: message })
}
function attachSeat(room: Room, player: BackgammonPlayer, socketId: string) {
  const token = createSeatToken()
  room.seats[player] = { socketId, token, disconnectedAt: null }
  return token
}

io.on('connection', (socket) => {
  const rateLimiter = new SocketRateLimiter()
  socket.use((_packet, next) => {
    if (rateLimiter.allow(socket.id)) return next()
    next(new Error('Çok fazla işlem gönderildi. Lütfen biraz bekleyin.'))
  })

  socket.on('room:create', (_payload: unknown, ack?: Ack) => {
    if (hasSeat(socket.id)) return ackError(ack, 'Zaten bir masadasınız.')
    let id = randomBytes(4).toString('hex').toUpperCase()
    while (rooms.has(id)) id = randomBytes(4).toString('hex').toUpperCase()
    const room: Room = {
      id,
      state: createBackgammonState(),
      seats: { white: null, black: null },
      createdAt: Date.now(),
      matchScore: { white: 0, black: 0 },
      matchWinner: null,
    }
    const token = attachSeat(room, 'white', socket.id)
    rooms.set(id, room)
    void socket.join(id)
    ack?.({ ok: true, ...publicRoom(room), player: 'white', seatToken: token })
  })

  socket.on('room:join', (payload: { roomId?: string }, ack?: Ack) => {
    if (hasSeat(socket.id)) return ackError(ack, 'Önce mevcut masadan ayrılmalısınız.')
    const roomId = typeof payload?.roomId === 'string' ? payload.roomId.toUpperCase() : ''
    const room = rooms.get(roomId)
    if (!room) return ackError(ack, 'Masa bulunamadı.')
    if (room.seats.black) return ackError(ack, 'Masa dolu.')
    const token = attachSeat(room, 'black', socket.id)
    void socket.join(room.id)
    ack?.({ ok: true, ...publicRoom(room), player: 'black', seatToken: token })
    broadcast(room)
  })

  socket.on('room:reconnect', (payload: { roomId?: string; seatToken?: string }, ack?: Ack) => {
    const roomId = typeof payload?.roomId === 'string' ? payload.roomId.toUpperCase() : ''
    const seatToken = typeof payload?.seatToken === 'string' ? payload.seatToken : ''
    const room = rooms.get(roomId)
    if (!room || !seatToken) return ackError(ack, 'Masa veya koltuk anahtarı bulunamadı.')
    const player = (['white', 'black'] as const).find((side) => room.seats[side]?.token === seatToken)
    if (!player) return ackError(ack, 'Koltuk anahtarı geçersiz.')
    const seat = room.seats[player]!
    const currentSeat = seatOf(room, socket.id)
    const belongsToAnotherRoom = [...rooms.values()].some((candidate) => candidate.id !== room.id && seatOf(candidate, socket.id) !== null)
    if (currentSeat !== null && currentSeat !== player) return ackError(ack, 'Bu bağlantı başka bir koltuğu kullanıyor.')
    if (belongsToAnotherRoom) return ackError(ack, 'Önce mevcut masadan ayrılmalısınız.')
    if (seat.disconnectedAt === null && seat.socketId !== socket.id) return ackError(ack, 'Bu oyuncu zaten bağlı.')
    seat.socketId = socket.id
    seat.disconnectedAt = null
    // Rotate on every successful reclaim so a previously used token cannot be replayed.
    seat.token = createSeatToken()
    void socket.join(room.id)
    ack?.({ ok: true, ...publicRoom(room), player, seatToken: seat.token })
    broadcast(room)
  })

  socket.on('game:roll', (_payload: unknown, ack?: Ack) => {
    const room = [...rooms.values()].find((item) => seatOf(item, socket.id))
    if (!room) return ackError(ack, 'Aktif masa bulunamadı.')
    const player = seatOf(room, socket.id)!
    if (player !== room.state.currentPlayer) return ackError(ack, 'Sıra sizde değil.')
    try {
      room.state = rollBackgammonDice(room.state)
      broadcast(room)
      ack?.({ ok: true, state: room.state })
    } catch (error) { ackError(ack, error instanceof Error ? error.message : 'Zar atılamadı.') }
  })

  socket.on('game:move', (payload: { move?: BackgammonMove }, ack?: Ack) => {
    const room = [...rooms.values()].find((item) => seatOf(item, socket.id))
    if (!room) return ackError(ack, 'Aktif masa bulunamadı.')
    if (seatOf(room, socket.id) !== room.state.currentPlayer) return ackError(ack, 'Sıra sizde değil.')
    try {
      if (!payload?.move) throw new Error('Hamle eksik.')
      room.state = applyBackgammonMove(room.state, payload.move)
      broadcast(room)
      ack?.({ ok: true, state: room.state })
    } catch (error) { ackError(ack, error instanceof Error ? error.message : 'Hamle reddedildi.') }
  })

  socket.on('game:turn-end', (_payload: unknown, ack?: Ack) => {
    const room = [...rooms.values()].find((item) => seatOf(item, socket.id))
    if (!room) return ackError(ack, 'Aktif masa bulunamadı.')
    if (seatOf(room, socket.id) !== room.state.currentPlayer) return ackError(ack, 'Sıra sizde değil.')
    try {
      room.state = finishBackgammonTurn(room.state)
      broadcast(room)
      ack?.({ ok: true, state: room.state })
    } catch (error) { ackError(ack, error instanceof Error ? error.message : 'Tur bitirilemedi.') }
  })

  socket.on('game:double-offer', (_payload: unknown, ack?: Ack) => {
    const room = [...rooms.values()].find((item) => seatOf(item, socket.id))
    if (!room) return ackError(ack, 'Aktif masa bulunamadı.')
    if (seatOf(room, socket.id) !== room.state.currentPlayer) return ackError(ack, 'Sıra sizde değil.')
    try {
      room.state = offerBackgammonDouble(room.state)
      broadcast(room)
      ack?.({ ok: true, state: room.state })
    } catch (error) { ackError(ack, error instanceof Error ? error.message : 'Katlama yapılamadı.') }
  })

  socket.on('game:double-response', (payload: { accept?: boolean }, ack?: Ack) => {
    const room = [...rooms.values()].find((item) => seatOf(item, socket.id))
    if (!room) return ackError(ack, 'Aktif masa bulunamadı.')
    const player = seatOf(room, socket.id)!
    if (!room.state.pendingDoubleBy || player === room.state.pendingDoubleBy) return ackError(ack, 'Yanıtlanacak teklif yok.')
    try {
      room.state = respondToBackgammonDouble(room.state, payload?.accept === true)
      broadcast(room)
      ack?.({ ok: true, state: room.state })
    } catch (error) { ackError(ack, error instanceof Error ? error.message : 'Teklif yanıtlanamadı.') }
  })


  socket.on('game:next', (_payload: unknown, ack?: Ack) => {
    const room = [...rooms.values()].find((item) => seatOf(item, socket.id))
    if (!room) return ackError(ack, 'Aktif masa bulunamadı.')
    if (room.matchWinner) return ackError(ack, 'Maç tamamlandı.')
    if (!room.state.winner) return ackError(ack, 'Önce mevcut oyunun bitmesi gerekir.')
    const result = getBackgammonResult(room.state)
    if (!result) return ackError(ack, 'Oyun sonucu hesaplanamadı.')
    room.matchScore[result.winner] += result.points
    if (room.matchScore[result.winner] >= 5) {
      room.matchWinner = result.winner
    } else {
      room.state = createBackgammonState(result.winner === 'white' ? 'black' : 'white')
    }
    broadcast(room)
    ack?.({ ok: true, ...publicRoom(room) })
  })

  socket.on('disconnect', () => {
    rateLimiter.forget(socket.id)
    for (const room of rooms.values()) {
      const player = seatOf(room, socket.id)
      if (!player) continue
      room.seats[player]!.disconnectedAt = Date.now()
      broadcast(room)
    }
  })
})

setInterval(() => {
  const now = Date.now()
  for (const [id, room] of rooms) {
    const expired = (['white', 'black'] as const).some((player) => {
      const seat = room.seats[player]
      return seat !== null && isSeatExpired(seat.disconnectedAt, now, 120_000)
    })
    if (expired || now - room.createdAt > 6 * 60 * 60 * 1000) {
      io.to(id).emit('room:closed', { reason: 'Masa süresi sona erdi.' })
      rooms.delete(id)
    }
  }
}, 30_000).unref()

const port = Number(process.env.PORT ?? 3001)
httpServer.listen(port, () => {
  process.stdout.write(`Okey Arena game server listening on :${port}\\n`)
})
