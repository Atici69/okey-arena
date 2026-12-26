import { useEffect, useMemo, useState } from 'react'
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
  const legalMoves = useMemo(() => getLegalNextMoves(state), [state])
  const current = state.currentPlayer
  const movesFromSelected = legalMoves.filter((move) => move.from === selected)
  const result = getBackgammonResult(state)

  const startNextGame = () => {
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
    try { setState((previous) => offerBackgammonDouble(previous)); setMessage('Katlama teklifi yapıldı. Rakibin yanıtı bekleniyor.') }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Katlama teklifi yapılamadı.') }
  }
  const answerDouble = (accept: boolean) => {
    try { setState((previous) => respondToBackgammonDouble(previous, accept)); setSelected(null); setMessage(accept ? 'Katlama kabul edildi.' : 'Katlama reddedildi. Teklif sahibi kazandı.') }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Katlama yanıtı verilemedi.') }
  }
  const roll = () => {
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
    if ((botMode && current === 'black') || state.dice.length === 0 || state.winner) return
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
        <div><div className="eyebrow">OKEY ARENA · TAVLA</div><h1>Tavla masası</h1><p>{message}</p><div className="bg-mode-controls"><button className={botMode ? 'active' : ''} onClick={() => { setBotMode(true); resetMatch(); setMessage('Beyaz sensin. Siyah bilgisayar rakibi.') }}>Bilgisayara karşı</button><button className={!botMode ? 'active' : ''} onClick={() => { setBotMode(false); resetMatch(); setMessage('Yerel iki oyunculu oyun başladı.') }}>İki oyuncu</button>{botMode && <select aria-label="Bot seviyesi" value={difficulty} onChange={(event) => setDifficulty(event.target.value as BackgammonDifficulty)}><option value="easy">Kolay</option><option value="medium">Orta</option><option value="hard">Zor</option></select>}</div></div>
        <div className="bg-turn-pill"><i className={current === 'white' ? 'white-dot' : 'black-dot'} />{current === 'white' ? 'Beyaz' : 'Siyah'} sırası · Maç {matchScore.white}–{matchScore.black} · Küp ×{state.cube.value}</div>
      </div>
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
              <div className="bg-actions"><button onClick={offerDouble} disabled={state.dice.length > 0 || Boolean(state.winner) || Boolean(state.pendingDoubleBy) || state.cube.value >= 64 || (state.cube.owner !== null && state.cube.owner !== current) || (botMode && current === 'black')}>Katla</button>
                <button onClick={roll} disabled={state.dice.length > 0 || Boolean(state.winner) || Boolean(state.pendingDoubleBy)}>Zar at</button>
                <button onClick={endTurn} disabled={Boolean(state.winner) || state.dice.length === 0 || legalMoves.length > 0}>Turu bitir</button>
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
      {state.pendingDoubleBy && <div className="bg-result"><strong>{state.pendingDoubleBy === "white" ? "Beyaz" : "Siyah"} katlama teklif etti.</strong><span>Küp {state.cube.value} → {state.cube.value * 2} puan</span><button onClick={() => answerDouble(true)}>Kabul et</button><button onClick={() => answerDouble(false)}>Reddet</button></div>}
      {result && <div className="bg-result"><strong>{result.winner === 'white' ? 'Beyaz' : 'Siyah'} kazandı!</strong><span>{state.resigned ? 'Katlama reddedildi' : result.type === 'single' ? 'Tek oyun' : result.type === 'gammon' ? 'Mars' : 'Katmerli mars'} · {result.points} puan</span>{matchWinner ? <><strong>{matchWinner === 'white' ? 'Beyaz' : 'Siyah'} maçı kazandı!</strong><button onClick={resetMatch}>Yeni maç</button></> : <button onClick={startNextGame}>Sonraki oyun</button>}</div>}
      <p className="table-note">{botMode ? "Bilgisayar rakibi seçilen seviyede yasal hamleler yapar." : "Bu sürüm aynı cihazda iki oyunculu yerel demodur."} Çevrimiçi eşleşme ve sunucu tabanlı oyun henüz eklenmedi.</p>
    </div>
  )
}
