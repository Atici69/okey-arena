import { useEffect, useMemo, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import {
  applyBackgammonMove,
  createBackgammonState,
  finishBackgammonTurn,
  getBackgammonResult,
  offerBackgammonDouble,
  respondToBackgammonDouble,
  getLegalNextMoves,
  rollBackgammonDice,
  type BackgammonMove,
  type BackgammonState,
} from './engine'
import { chooseBackgammonTurn, type BackgammonDifficulty } from './bot'

const topPoints = Array.from({ length: 12 }, (_, index) => index + 12)
const bottomPoints = Array.from({ length: 12 }, (_, index) => 11 - index)

function pointLabel(index: number): string {
  return String(index + 1).padStart(2, '0')
}

export default function BackgammonTable({ onExit }: { onExit: () => void }) {
  const [state, setState] = useState<BackgammonState>(() => createBackgammonState())
  const [botMode, setBotMode] = useState(false)
  const [difficulty, setDifficulty] = useState<BackgammonDifficulty>('medium')
  const [selected, setSelected] = useState<number | 'bar' | null>(null)
  const [message, setMessage] = useState('Beyaz başlıyor. Zarları at ve hamleni seç.')
  const [matchScore, setMatchScore] = useState({ white: 0, black: 0 })
  const [matchWinner, setMatchWinner] = useState<'white' | 'black' | null>(null)
  const [onlineMode, setOnlineMode] = useState(false)
  const [roomCodeInput, setRoomCodeInput] = useState('')
  const [roomId, setRoomId] = useState('')
  const [seat, setSeat] = useState<'white' | 'black' | null>(null)
  const [roomPlayers, setRoomPlayers] = useState<{ white: boolean; black: boolean }>({ white: false, black: false })
  const [connectionStatus, setConnectionStatus] = useState('Bağlantı yok')
  const socketRef = useRef<Socket | null>(null)
  const seatTokenRef = useRef<string | null>(null)
  const roomIdRef = useRef('')
  const seatSessionKey = 'okey-arena:tavla-seat'
  const saveSeatSession = (savedRoomId: string, savedToken: string) => {
    try { sessionStorage.setItem(seatSessionKey, JSON.stringify({ roomId: savedRoomId, seatToken: savedToken })) } catch { /* Session storage may be unavailable in private browsing. */ }
  }
  const clearSeatSession = () => { try { sessionStorage.removeItem(seatSessionKey) } catch { /* Ignore unavailable session storage. */ } }

  const getOnlineSocket = () => {
    if (socketRef.current) return socketRef.current
    const socket = io((window as Window & { OKEY_ARENA_GAME_SERVER?: string }).OKEY_ARENA_GAME_SERVER || 'http://localhost:3001', { autoConnect: false, reconnection: true, reconnectionAttempts: 8 })
    socketRef.current = socket
    socket.on('connect', () => {
      setConnectionStatus('Bağlandı')
      if (seatTokenRef.current && roomIdRef.current) {
        socket.emit('room:reconnect', { roomId: roomIdRef.current, seatToken: seatTokenRef.current }, (response: any) => {
          if (!response?.ok) { setConnectionStatus('Yeniden bağlanılamadı'); setMessage(response?.error || 'Masa bağlantısı geri alınamadı.'); seatTokenRef.current = null; clearSeatSession(); roomIdRef.current = ''; setRoomId(''); setSeat(null); return }
          seatTokenRef.current = response.seatToken
          saveSeatSession(roomIdRef.current, response.seatToken)
          setState(response.state)
          if (response.matchScore) setMatchScore(response.matchScore)
          if (response.matchWinner !== undefined) setMatchWinner(response.matchWinner)
          setSeat(response.player)
          if (response.players) setRoomPlayers(response.players)
          setMessage('Masa bağlantısı yeniden kuruldu.')
        })
      }
    })
    socket.on('disconnect', () => setConnectionStatus('Bağlantı kesildi · yeniden deneniyor'))
    socket.on('connect_error', () => setConnectionStatus('Sunucuya bağlanılamıyor'))
    socket.on('room:state', (payload: any) => {
      if (payload?.roomId === roomIdRef.current && payload.state) {
        setState(payload.state)
        if (payload.matchScore) setMatchScore(payload.matchScore)
        if (payload.matchWinner !== undefined) setMatchWinner(payload.matchWinner)
        if (payload.players) setRoomPlayers(payload.players)
      }
    })
    socket.on('room:closed', (payload: any) => {
      setConnectionStatus('Masa kapandı')
      setMessage(payload?.reason || 'Masa kapatıldı.')
      seatTokenRef.current = null
      clearSeatSession()
      roomIdRef.current = ''
      setRoomId('')
      setSeat(null)
      setRoomPlayers({ white: false, black: false })
    })
    return socket
  }

  const ensureOnlineConnection = (socket: Socket) => new Promise<void>((resolve, reject) => {
    if (socket.connected) return resolve()
    const timeout = window.setTimeout(() => reject(new Error('Bağlantı zaman aşımına uğradı.')), 10_000)
    socket.once('connect', () => { window.clearTimeout(timeout); resolve() })
    socket.once('connect_error', (error) => { window.clearTimeout(timeout); reject(error) })
    socket.connect()
  })

  const createOnlineRoom = async () => {
    const socket = getOnlineSocket()
    setConnectionStatus('Bağlanıyor…')
    try {
      await ensureOnlineConnection(socket)
      socket.emit('room:create', {}, (response: any) => {
        if (!response?.ok) { setMessage(response?.error || 'Masa oluşturulamadı.'); return }
        seatTokenRef.current = response.seatToken
        roomIdRef.current = response.roomId
        saveSeatSession(response.roomId, response.seatToken)
        setRoomId(response.roomId)
        setSeat(response.player)
        if (response.players) setRoomPlayers(response.players)
        setState(response.state)
        if (response.matchScore) setMatchScore(response.matchScore)
        if (response.matchWinner !== undefined) setMatchWinner(response.matchWinner)
        setOnlineMode(true)
        setBotMode(false)
        setMessage('Masa hazır. Oda kodunu arkadaşınla paylaş.')
      })
    } catch { setConnectionStatus('Bağlantı kurulamadı'); setMessage('Oyun sunucusuna bağlanılamadı.') }
  }

  const joinOnlineRoom = async () => {
    const code = roomCodeInput.trim().toUpperCase()
    if (!/^[A-F0-9]{8}$/.test(code)) { setMessage('8 karakterli geçerli masa kodunu gir.'); return }
    const socket = getOnlineSocket()
    setConnectionStatus('Bağlanıyor…')
    try {
      await ensureOnlineConnection(socket)
      socket.emit('room:join', { roomId: code }, (response: any) => {
        if (!response?.ok) { setMessage(response?.error || 'Masaya katılınamadı.'); return }
        seatTokenRef.current = response.seatToken
        roomIdRef.current = response.roomId
        saveSeatSession(response.roomId, response.seatToken)
        setRoomId(response.roomId)
        setSeat(response.player)
        if (response.players) setRoomPlayers(response.players)
        setState(response.state)
        if (response.matchScore) setMatchScore(response.matchScore)
        if (response.matchWinner !== undefined) setMatchWinner(response.matchWinner)
        setOnlineMode(true)
        setBotMode(false)
        setMessage('Masaya katıldın. Oyun sırasını bekle.')
      })
    } catch { setConnectionStatus('Bağlantı kurulamadı'); setMessage('Oyun sunucusuna bağlanılamadı.') }
  }

  const leaveOnlineRoom = () => {
    socketRef.current?.disconnect()
    socketRef.current = null
    seatTokenRef.current = null
    clearSeatSession()
    roomIdRef.current = ''
    setRoomId('')
    setSeat(null)
    setRoomPlayers({ white: false, black: false })
    setOnlineMode(false)
    setConnectionStatus('Bağlantı yok')
    setState(createBackgammonState())
    setSelected(null)
    setMessage('Yerel oyun moduna döndün.')
  }

  const sendOnlineAction = (event: string, payload: Record<string, unknown> = {}) => {
    const socket = socketRef.current
    if (!socket?.connected) { setMessage('Sunucu bağlantısı yok. Yeniden bağlanması bekleniyor.'); return }
    socket.emit(event, payload, (response: any) => {
      if (!response?.ok) { setMessage(response?.error || 'İşlem sunucu tarafından reddedildi.'); return }
      if (response.state) setState(response.state)
      if (response.matchScore) setMatchScore(response.matchScore)
      if (response.matchWinner !== undefined) setMatchWinner(response.matchWinner)
    })
  }

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(seatSessionKey)
      if (raw) {
        const saved = JSON.parse(raw) as { roomId?: unknown; seatToken?: unknown }
        if (typeof saved.roomId === 'string' && /^[A-F0-9]{8}$/.test(saved.roomId) && typeof saved.seatToken === 'string' && saved.seatToken.length > 0) {
          roomIdRef.current = saved.roomId
          seatTokenRef.current = saved.seatToken
          setRoomId(saved.roomId)
          setOnlineMode(true)
          setConnectionStatus('Masa geri yükleniyor…')
          getOnlineSocket().connect()
        }
      }
    } catch { clearSeatSession() }
    return () => { socketRef.current?.disconnect() }
  }, [])
  const legalMoves = useMemo(() => getLegalNextMoves(state), [state])
  const current = state.currentPlayer
  const movesFromSelected = legalMoves.filter((move) => move.from === selected)
  const result = getBackgammonResult(state)

  const startNextGame = () => {
    if (onlineMode) { sendOnlineAction('game:next'); setSelected(null); return }
    if (!result) return
    const updated = { ...matchScore, [result.winner]: matchScore[result.winner] + result.points }
    setMatchScore(updated)
    setSelected(null)
    if (updated[result.winner] >= 5) {
      setMatchWinner(result.winner)
      setMessage(`${result.winner === 'white' ? 'Beyaz' : 'Siyah'} maçı kazandı!`)
      return
    }
    setState(createBackgammonState(result.winner === 'white' ? 'black' : 'white'))
    setMessage('Yeni oyun başladı. İlk zar sırası değişti.')
  }

  const resetMatch = () => {
    setMatchScore({ white: 0, black: 0 })
    setMatchWinner(null)
    setState(createBackgammonState())
    setSelected(null)
    setMessage('Yeni maç başladı. Beyaz başlıyor.')
  }

  useEffect(() => {
    if (!botMode || state.winner) return
    if (state.pendingDoubleBy && state.pendingDoubleBy !== 'black') {
      const timer = window.setTimeout(() => setState((previous) => previous.pendingDoubleBy ? respondToBackgammonDouble(previous, true) : previous), 350)
      return () => window.clearTimeout(timer)
    }
    if (state.currentPlayer !== 'black') return
    const timer = window.setTimeout(() => {
      setState((previous) => {
        if (previous.currentPlayer !== 'black' || previous.winner) return previous
        if (previous.dice.length === 0) return rollBackgammonDice(previous)
        const sequence = chooseBackgammonTurn(previous, difficulty)
        let next = previous
        for (const move of sequence) next = applyBackgammonMove(next, move)
        if (next.winner) return next
        if (next.dice.length === 0 || getLegalNextMoves(next).length === 0) {
          return finishBackgammonTurn(next)
        }
        return next
      })
      setSelected(null)
      setMessage('Bilgisayar hamlesini yaptı.')
    }, 550)
    return () => window.clearTimeout(timer)
  }, [botMode, difficulty, state])

  const offerDouble = () => {
    if (onlineMode) { sendOnlineAction('game:double-offer'); return }
    try { setState((previous) => offerBackgammonDouble(previous)); setMessage('Katlama teklifi yapıldı. Rakibin yanıtı bekleniyor.') }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Katlama teklifi yapılamadı.') }
  }
  const answerDouble = (accept: boolean) => {
    if (onlineMode) { sendOnlineAction('game:double-response', { accept }); return }
    try { setState((previous) => respondToBackgammonDouble(previous, accept)); setSelected(null); setMessage(accept ? 'Katlama kabul edildi.' : 'Katlama reddedildi. Teklif sahibi kazandı.') }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Katlama yanıtı verilemedi.') }
  }
  const roll = () => {
    if (onlineMode) { sendOnlineAction('game:roll'); return }
    if (botMode && current === 'black') return
    try {
      setState((previous) => rollBackgammonDice(previous))
      setSelected(null)
      setMessage(`${current === 'white' ? 'Beyaz' : 'Siyah'} zar attı. Uygun pulunu seç.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Zar atılamadı.')
    }
  }

  const chooseSource = (from: number | 'bar') => {
    if ((botMode && current === 'black') || (onlineMode && seat !== current) || state.dice.length === 0 || state.winner) return
    const choices = legalMoves.filter((move) => move.from === from)
    if (choices.length === 0) {
      setMessage('Bu pul için geçerli hamle yok.')
      setSelected(null)
      return
    }
    setSelected(from)
    setMessage('Hedef noktayı seç.')
  }

  const makeMove = (move: BackgammonMove) => {
    if (onlineMode) { sendOnlineAction('game:move', { move }); setSelected(null); return }
    try {
      const next = applyBackgammonMove(state, move)
      setSelected(null)
      if (next.winner) {
        setState(next)
        const score = getBackgammonResult(next)
        setMessage(score ? `${score.winner === 'white' ? 'Beyaz' : 'Siyah'} kazandı · ${score.type === 'single' ? 'tek oyun' : score.type === 'gammon' ? 'mars' : 'katmerli mars'} · ${score.points} puan` : 'Oyun bitti.')
      } else if (next.dice.length === 0 || getLegalNextMoves(next).length === 0) {
        const finished = finishBackgammonTurn(next)
        setState(finished)
        setMessage(`${finished.currentPlayer === 'white' ? 'Beyaz' : 'Siyah'} sırası. Zarları at.`)
      } else {
        setState(next)
        setMessage('Hamle tamamlandı. Kalan zarını kullan.')
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Hamle yapılamadı.')
    }
  }

  const endTurn = () => {
    if (onlineMode) { sendOnlineAction('game:turn-end'); setSelected(null); return }
    try {
      setState((previous) => finishBackgammonTurn(previous))
      setSelected(null)
      setMessage(`${current === 'white' ? 'Siyah' : 'Beyaz'} sırası. Zarları at.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Tur bitirilemedi.')
    }
  }

  const renderPoint = (index: number, top: boolean) => {
    const point = state.points[index]
    const isSelected = selected === index
    const isTarget = movesFromSelected.some((move) => move.to === index)
    return (
      <button
        key={index}
        className={`bg-point ${top ? 'point-top' : 'point-bottom'} ${index % 2 ? 'point-tone-a' : 'point-tone-b'} ${isSelected ? 'point-selected' : ''} ${isTarget ? 'point-target' : ''}`}
        onClick={() => {
          if (isTarget) {
            const move = movesFromSelected.find((candidate) => candidate.to === index)
            if (move) makeMove(move)
          } else if (point.owner === current && point.count > 0) chooseSource(index)
        }}
        aria-label={`Nokta ${pointLabel(index)}, ${point.count} pul`}
      >
        <span className="bg-point-number">{pointLabel(index)}</span>
        <span className="bg-checker-stack">
          {Array.from({ length: Math.min(point.count, 5) }, (_, i) => (
            <i key={i} className={`bg-checker ${point.owner === 'white' ? 'checker-white' : 'checker-black'}`} />
          ))}
          {point.count > 5 && <b>+{point.count - 5}</b>}
        </span>
      </button>
    )
  }

  return (
    <div className="content bg-game">
      <button className="text-button" onClick={onExit}>← Oyunlara dön</button>
      <div className="bg-game-heading">
        <div><div className="eyebrow">OKEY ARENA · TAVLA</div><h1>Tavla masası</h1><p>{message}</p><div className="bg-mode-controls"><button className={onlineMode ? 'active' : ''} onClick={() => { setOnlineMode(true); setBotMode(false); setMessage('Yeni masa oluştur veya bir masa koduyla katıl.'); }}>Çevrimiçi masa</button><button className={botMode ? 'active' : ''} onClick={() => { if (onlineMode) leaveOnlineRoom(); setBotMode(true); resetMatch(); setMessage('Beyaz sensin. Siyah bilgisayar rakibi.') }}>Bilgisayara karşı</button><button className={!botMode ? 'active' : ''} onClick={() => { if (onlineMode) leaveOnlineRoom(); setBotMode(false); resetMatch(); setMessage('Yerel iki oyunculu oyun başladı.') }}>İki oyuncu</button>{botMode && <select aria-label="Bot seviyesi" value={difficulty} onChange={(event) => setDifficulty(event.target.value as BackgammonDifficulty)}><option value="easy">Kolay</option><option value="medium">Orta</option><option value="hard">Zor</option></select>}</div></div>
        <div className="bg-turn-pill"><i className={current === 'white' ? 'white-dot' : 'black-dot'} />{current === 'white' ? 'Beyaz' : 'Siyah'} sırası · Maç {matchScore.white}–{matchScore.black} · Küp ×{state.cube.value}</div>
      </div>
      <section className="bg-online-panel">
        <div className="bg-online-title"><strong>Çevrimiçi Tavla</strong><span>{connectionStatus}</span></div>
        {!roomId ? <div className="bg-online-actions"><button onClick={createOnlineRoom} disabled={Boolean(roomId)}>Yeni masa oluştur</button><input aria-label="Masa kodu" maxLength={8} placeholder="8 karakterli masa kodu" value={roomCodeInput} disabled={Boolean(roomId)} onChange={(event) => setRoomCodeInput(event.target.value.toUpperCase())} /><button onClick={joinOnlineRoom} disabled={Boolean(roomId)}>Masaya katıl</button></div> : <div className="bg-online-room"><span>Masa kodu: <b>{roomId}</b></span><span>Sen: <b>{seat === 'white' ? 'Beyaz' : 'Siyah'}</b></span><span>Rakip: <b>{seat ? (roomPlayers[seat === 'white' ? 'black' : 'white'] ? 'Bağlı' : 'Bekleniyor') : '—'}</b></span><button onClick={() => navigator.clipboard?.writeText(roomId)}>Kodu kopyala</button><button onClick={leaveOnlineRoom}>Masadan ayrıl</button></div>}
      </section>
      <section className="bg-board-shell">
        <div className="bg-board">
          <div className="bg-row">{topPoints.map((index) => renderPoint(index, true))}</div>
          <div className="bg-center">
            <div className="bg-bar-area">
              <span>BAR</span>
              <button disabled={!legalMoves.some((move) => move.from === 'bar')} onClick={() => chooseSource('bar')}>
                {state.bar.white > 0 && <i className="bg-checker checker-white" />}
                {state.bar.black > 0 && <i className="bg-checker checker-black" />}
                <small>{state.bar.white + state.bar.black}</small>
              </button>
            </div>
            <div className="bg-dice-area">
              <div className="bg-dice">{state.dice.length ? state.dice.map((die, index) => <b key={index}>{die}</b>) : <span>ZAR</span>}</div>
              <div className="bg-actions"><button onClick={offerDouble} disabled={(onlineMode && seat !== current) || state.dice.length > 0 || Boolean(state.winner) || Boolean(state.pendingDoubleBy) || state.cube.value >= 64 || (state.cube.owner !== null && state.cube.owner !== current) || (botMode && current === 'black')}>Katla</button>
                <button onClick={roll} disabled={(onlineMode && seat !== current) || state.dice.length > 0 || Boolean(state.winner) || Boolean(state.pendingDoubleBy)}>Zar at</button>
                <button onClick={endTurn} disabled={(onlineMode && seat !== current) || Boolean(state.winner) || state.dice.length === 0 || legalMoves.length > 0}>Turu bitir</button>
              </div>
            </div>
            <div className="bg-bar-area bg-off-area">
              <span>TOPLANAN</span>
              <div><small>Beyaz {state.borneOff.white}</small><small>Siyah {state.borneOff.black}</small></div>
            </div>
          </div>
          <div className="bg-row bg-row-bottom">{bottomPoints.map((index) => renderPoint(index, false))}</div>
        </div>
      </section>
      <div className="bg-legend"><span><i className="bg-checker checker-white" /> Beyaz: {state.points.reduce((sum, point) => sum + (point.owner === 'white' ? point.count : 0), 0)} pul</span><span><i className="bg-checker checker-black" /> Siyah: {state.points.reduce((sum, point) => sum + (point.owner === 'black' ? point.count : 0), 0)} pul</span></div>
      {state.pendingDoubleBy && <div className="bg-result"><strong>{state.pendingDoubleBy === "white" ? "Beyaz" : "Siyah"} katlama teklif etti.</strong><span>Küp {state.cube.value} → {state.cube.value * 2} puan</span><button disabled={onlineMode && seat === state.pendingDoubleBy} onClick={() => answerDouble(true)}>Kabul et</button><button disabled={onlineMode && seat === state.pendingDoubleBy} onClick={() => answerDouble(false)}>Reddet</button></div>}
      {result && <div className="bg-result"><strong>{result.winner === 'white' ? 'Beyaz' : 'Siyah'} kazandı!</strong><span>{state.resigned ? 'Katlama reddedildi' : result.type === 'single' ? 'Tek oyun' : result.type === 'gammon' ? 'Mars' : 'Katmerli mars'} · {result.points} puan</span>{matchWinner ? <><strong>{matchWinner === 'white' ? 'Beyaz' : 'Siyah'} maçı kazandı!</strong><button onClick={onlineMode ? leaveOnlineRoom : resetMatch}>{onlineMode ? 'Masadan ayrıl' : 'Yeni maç'}</button></> : <button onClick={startNextGame}>Sonraki oyun</button>}</div>}
      <p className="table-note">{onlineMode ? 'Hamleler sunucuda doğrulanır ve masadaki iki oyuncuya eşzamanlı iletilir.' : botMode ? 'Bilgisayar rakibi seçilen seviyede yasal hamleler yapar.' : 'Bu sürüm aynı cihazda iki oyunculu yerel demodur.'}</p>
    </div>
  )
}
