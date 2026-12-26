import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import { io as createClient, type Socket } from 'socket.io-client'

const clients: Socket[] = []
let processServer: ChildProcess
let endpoint = ''

async function freePort() {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test portu alınamadı.')
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  return address.port
}

async function connectClient() {
  const socket = createClient(endpoint, {
    transports: ['websocket'],
    reconnection: false,
    timeout: 2_000,
  })
  clients.push(socket)
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve())
    socket.once('connect_error', reject)
  })
  return socket
}

function emitAck<T extends Record<string, any>>(socket: Socket, event: string, payload: unknown = {}) {
  return new Promise<T>((resolve, reject) => {
    socket.timeout(2_000).emit(event, payload, (error: Error | null, response: T) => {
      if (error) reject(error)
      else resolve(response)
    })
  })
}

async function waitForServer() {
  const deadline = Date.now() + 8_000
  while (Date.now() < deadline) {
    if (processServer.exitCode !== null) throw new Error('Oyun sunucusu beklenmedik şekilde kapandı.')
    try {
      return await connectClient()
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }
  throw new Error('Oyun sunucusu zamanında başlamadı.')
}

before(async () => {
  const port = await freePort()
  endpoint = `http://127.0.0.1:${port}`
  processServer = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'src/index.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), CLIENT_ORIGIN: endpoint },
    stdio: 'ignore',
  })
  const first = await waitForServer()
  first.disconnect()
})

after(async () => {
  for (const client of clients) {
    if (client.connected) client.disconnect()
  }
  if (processServer && processServer.exitCode === null) {
    processServer.kill('SIGTERM')
    await Promise.race([once(processServer, 'exit'), new Promise((resolve) => setTimeout(resolve, 2_000))])
  }
})


test('health endpoint reports service readiness without exposing room details', async () => {
  const response = await fetch(`${endpoint}/health`)
  assert.equal(response.status, 200)
  const body = await response.json() as Record<string, unknown>
  assert.equal(body.ok, true)
  assert.equal(body.service, 'okey-arena-game-server')
  assert.equal(typeof body.activeRooms, 'number')
})

test('iki farklı istemci aynı Tavla masasına katılır ve sunucu sırasını doğrular', async () => {
  const host = await connectClient()
  const guest = await connectClient()
  const created = await emitAck<Record<string, any>>(host, 'room:create')
  assert.equal(created.ok, true)
  assert.match(created.roomId, /^[A-F0-9]{8}$/)
  assert.equal(created.player, 'white')
  assert.equal(typeof created.seatToken, 'string')
  const duplicateRoom = await emitAck<Record<string, any>>(host, 'room:create')
  assert.equal(duplicateRoom.ok, false)
  assert.equal(duplicateRoom.error, 'Zaten bir masadasınız.')

  const joined = await emitAck<Record<string, any>>(guest, 'room:join', { roomId: created.roomId })
  assert.equal(joined.ok, true)
  assert.equal(joined.player, 'black')
  assert.deepEqual(joined.players, { white: true, black: true })

  const spectator = await connectClient()
  const thirdSeat = await emitAck<Record<string, any>>(spectator, 'room:join', { roomId: created.roomId })
  assert.equal(thirdSeat.ok, false)
  assert.equal(thirdSeat.error, 'Masa dolu.')
  const malformedRoom = await emitAck<Record<string, any>>(spectator, 'room:join', { roomId: 123 })
  assert.equal(malformedRoom.ok, false)
  assert.equal(malformedRoom.error, 'Masa bulunamadı.')
  const malformedReconnect = await emitAck<Record<string, any>>(spectator, 'room:reconnect', { roomId: created.roomId, seatToken: 123 })
  assert.equal(malformedReconnect.ok, false)
  assert.equal(malformedReconnect.error, 'Masa veya koltuk anahtarı bulunamadı.')

  const wrongTurn = await emitAck<Record<string, any>>(guest, 'game:roll')
  assert.equal(wrongTurn.ok, false)
  assert.equal(wrongTurn.error, 'Sıra sizde değil.')

  const guestUpdate = new Promise<Record<string, any>>((resolve) => guest.once('room:state', resolve))
  const roll = await emitAck<Record<string, any>>(host, 'game:roll')
  assert.equal(roll.ok, true)
  assert.ok(Array.isArray(roll.state.dice))
  assert.ok(roll.state.dice.length === 2 || roll.state.dice.length === 4)
  const synchronized = await guestUpdate
  assert.deepEqual(synchronized.state.dice, roll.state.dice)

  const prematureNext = await emitAck<Record<string, any>>(host, 'game:next')
  assert.equal(prematureNext.ok, false)
  assert.equal(prematureNext.error, 'Önce mevcut oyunun bitmesi gerekir.')
})

test('yeniden bağlanma koltuk anahtarını döndürür ve eski anahtar tekrar kullanılamaz', async () => {
  const host = await connectClient()
  const created = await emitAck<Record<string, any>>(host, 'room:create')
  assert.equal(created.ok, true)
  const oldToken = created.seatToken as string
  host.disconnect()

  const replacement = await connectClient()
  const reclaimed = await emitAck<Record<string, any>>(replacement, 'room:reconnect', {
    roomId: created.roomId,
    seatToken: oldToken,
  })
  assert.equal(reclaimed.ok, true)
  assert.equal(reclaimed.player, 'white')
  assert.notEqual(reclaimed.seatToken, oldToken)

  const replaySocket = await connectClient()
  const replay = await emitAck<Record<string, any>>(replaySocket, 'room:reconnect', {
    roomId: created.roomId,
    seatToken: oldToken,
  })
  assert.equal(replay.ok, false)
  assert.equal(replay.error, 'Koltuk anahtarı geçersiz.')
})
