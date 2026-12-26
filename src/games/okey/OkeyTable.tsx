import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CircleHelp, RotateCcw, Send, Sparkles } from 'lucide-react'
import { canFinishHand, createRound, dealRound, sortHand } from './engine'
import { playBotTurn } from './bot'
import type { OkeyBotDifficulty } from './bot'
import { createGameState, discardFromHand, drawFromDiscard, drawFromWall } from './turns'
import type { OkeyGameState } from './turns'
import type { Tile, TileColor } from './types'

const colors: Record<TileColor, string> = { red: '#cf5148', blue: '#4384bd', black: '#303a35', yellow: '#d59a38' }
const playerIds = ['bot-1', 'bot-2', 'bot-3', 'you']

function makeDemo() {
  const round = createRound()
  const dealt = dealRound(round, playerIds, 'bot-1')
  return {
    game: createGameState(dealt.hands, dealt.wall, 'bot-1'),
    indicator: round.indicator,
    okey: round.okey,
  }
}

export default function OkeyTable({ onExit }: { onExit: () => void }) {
  const initial = useMemo(makeDemo, [])
  const [game, setGame] = useState<OkeyGameState>(initial.game)
  const [indicator, setIndicator] = useState<Tile>(initial.indicator)
  const [okey, setOkey] = useState<Tile>(initial.okey)
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState('Bilgisayar oyuncuları ilk hamlelerini yapıyor.')
  const [hasWon, setHasWon] = useState(false)
  const [turn, setTurn] = useState(1)
  const [botDifficulty, setBotDifficulty] = useState<OkeyBotDifficulty>('medium')

  const currentPlayerId = game.playerIds[game.currentPlayerIndex]
  useEffect(() => {
    if (game.finished && game.winnerId) {
      const winnerName = game.winnerId === 'you'
        ? 'Sen'
        : game.winnerId === 'bot-1' ? 'Arda'
        : game.winnerId === 'bot-2' ? 'Deniz' : 'Emre'
      setMessage(`${winnerName} eli kazandı.`)
    }
  }, [game.finished, game.winnerId])

  const isHumanTurn = currentPlayerId === 'you'
  const hand = game.hands.find((item) => item.playerId === 'you')?.tiles ?? []
  const topDiscard = game.discard[game.discard.length - 1]

  useEffect(() => {
    if (hasWon || game.finished || isHumanTurn) return
    const botId = currentPlayerId
    const timer = window.setTimeout(() => {
      setGame((current) => {
        if (current.playerIds[current.currentPlayerIndex] !== botId) return current
        try {
          return playBotTurn(current, botId, okey, indicator, botDifficulty)
        } catch {
          setMessage('Bilgisayar oyuncusu hamlesini tamamlayamadı. Yeni el başlatabilirsin.')
          return current
        }
      })
      setMessage('Bilgisayar oyuncusu hamlesini yaptı.')
      if (botId === 'bot-3') setMessage('Sıra sende. Taş çekebilir veya atılan son taşı alabilirsin.')
    }, 650)
    return () => window.clearTimeout(timer)
  }, [botDifficulty, currentPlayerId, game.finished, hasWon, indicator, isHumanTurn, okey])

  const draw = (fromDiscard = false) => {
    if (hasWon || game.finished || !isHumanTurn) return
    try {
      setGame((current) => fromDiscard
        ? drawFromDiscard(current, 'you')
        : drawFromWall(current, 'you'))
      setSelected(null)
      setMessage('Taş çektin. Şimdi elinden bir taş seçip at.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Taş çekilemedi.')
    }
  }

  const throwTile = () => {
    if (hasWon || game.finished || !isHumanTurn || !game.hasDrawn) {
      setMessage('Önce taş çekmelisin.')
      return
    }
    if (!selected) {
      setMessage('Atmak için önce elindeki bir taşa dokun.')
      return
    }
    const remaining = hand.filter((item) => item.id !== selected)
    if (remaining.length === hand.length) return
    const won = canFinishHand(remaining, okey, indicator)
    const next = discardFromHand(game, 'you', selected, won, okey)
    setGame(next)
    setSelected(null)
    setTurn((value) => value + 1)
    if (won) {
      setHasWon(true)
      setMessage('Tebrikler! 14 taşını geçerli seri ve gruplara ayırdın. Bu demo elini kazandın.')
      return
    }
    setMessage('Taşını attın. Bilgisayar oyuncuları sırayla oynuyor.')
  }

  const restart = () => {
    const next = makeDemo()
    setGame(next.game)
    setIndicator(next.indicator)
    setOkey(next.okey)
    setSelected(null)
    setHasWon(false)
    setTurn(1)
    setMessage('Yeni el başladı. Bilgisayar oyuncuları hamle yapıyor.')
  }

  return (
    <section className="play-table">
      <div className="table-toolbar">
        <button className="table-back" onClick={onExit}><ArrowLeft size={16} /> Lobiye dön</button>
        <div><span className="table-live-dot" /> KLASİK OKEY <small>· BİLGİSAYARA KARŞI</small></div>
        <label className="okey-difficulty-control">BOT SEVİYESİ <select value={botDifficulty} onChange={(event) => setBotDifficulty(event.target.value as OkeyBotDifficulty)}><option value="easy">Kolay</option><option value="medium">Orta</option><option value="hard">Zor</option></select></label>
        <button className="table-icon-button" onClick={restart} aria-label="Yeni el"><RotateCcw size={16} /></button>
      </div>
      <div className="table-felt">
        <div className="table-seat seat-top"><span className="seat-avatar">A</span><div><b>Arda</b><small>Bilgisayar oyuncusu</small></div><span className="seat-count">{game.hands[0]?.tiles.length ?? 14} taş</span></div>
        <div className="table-seat seat-left"><span className="seat-avatar">D</span><div><b>Deniz</b><small>Bilgisayar oyuncusu</small></div><span className="seat-count">{game.hands[1]?.tiles.length ?? 14} taş</span></div>
        <div className="table-seat seat-right"><span className="seat-avatar">Emre</span><div><b>Emre</b><small>Bilgisayar oyuncusu</small></div><span className="seat-count">{game.hands[2]?.tiles.length ?? 14} taş</span></div>
        <div className="table-center">
          <div className="table-center-label">ORTA ALAN</div>
          <div className="table-piles">
            <button className="draw-stack" onClick={() => draw(false)} disabled={!isHumanTurn || game.finished || game.hasDrawn || game.wall.length === 0 || hasWon}><span>▥</span><b>{game.wall.length}</b><small>TAŞ ÇEK</small></button>
            <div className="indicator-stack"><small>GÖSTERGE</small><div className="demo-tile"><b style={{ color: colors[indicator.color] }}>{indicator.number}</b></div><small>OKEY: <b style={{ color: colors[okey.color] }}>{okey.number} {okey.color.toUpperCase()}</b></small></div>
            <button className="discard-stack" onClick={() => draw(true)} disabled={!isHumanTurn || game.finished || game.hasDrawn || !topDiscard || hasWon}><span>{topDiscard ? topDiscard.number : '—'}</span><small>ATILAN TAŞ</small></button>
          </div>
          <div className="table-turn">EL {turn} <span>·</span> {hasWon ? 'EL TAMAMLANDI' : !isHumanTurn ? 'BİLGİSAYAR OYNUYOR' : game.hasDrawn ? 'TAŞ ATMA SIRASI' : 'TAŞ ÇEKME SIRASI'}</div>
        </div>
        <div className="table-seat seat-bottom"><span className="seat-avatar player-avatar">S</span><div><b>Sen</b><small>{game.winnerId === 'you' ? 'ELİ KAZANDIN' : game.finished ? 'EL BİTTİ' : isHumanTurn ? 'Sıra sende' : 'Sıranı bekle'}</small></div><span className="seat-count">{hand.length} taş</span></div>
      </div>
      {game.result && <section className="okey-round-result">
        <div><strong>EL SONUCU</strong><span>{game.result.winnerId === 'you' ? 'Tebrikler, eli kazandın!' : game.result.winnerId === 'bot-1' ? 'Arda eli kazandı.' : game.result.winnerId === 'bot-2' ? 'Deniz eli kazandı.' : 'Emre eli kazandı.'}</span></div>
        <small>{game.result.finishType === 'okey' ? 'OKEY ATARAK BİTİŞ · ÇİFTE CEZA' : 'NORMAL BİTİŞ'} · Ceza puanları</small>
        <div className="okey-round-scores">{game.playerIds.map((playerId) => <div key={playerId}><span>{playerId === 'you' ? 'Sen' : playerId === 'bot-1' ? 'Arda' : playerId === 'bot-2' ? 'Deniz' : 'Emre'}</span><b>{game.result?.penalties[playerId] ?? 0} puan</b></div>)}</div>
      </section>}
      <div className="hand-panel">
        <div className="hand-heading"><div><span className="eyebrow">OYUNCU ELİ</span><h3>Taşların <small>{hand.length} / 15</small></h3></div><button className="sort-hand" onClick={() => setGame((current) => ({ ...current, hands: current.hands.map((item) => item.playerId === 'you' ? { ...item, tiles: sortHand(item.tiles) } : item) }))}>Taşları sırala</button></div>
        <div className="player-hand">
          {hand.map((tile) => <button key={tile.id} className={`hand-tile ${selected === tile.id ? 'tile-selected' : ''} ${tile.isFakeJoker ? 'fake-joker' : ''}`} onClick={() => isHumanTurn && !hasWon && setSelected((current) => current === tile.id ? null : tile.id)} aria-pressed={selected === tile.id} disabled={!isHumanTurn || hasWon}><b style={{ color: tile.isFakeJoker ? '#997c39' : colors[tile.color] }}>{tile.isFakeJoker ? '★' : tile.number}</b><small>{tile.isFakeJoker ? 'SAHTE' : tile.color.toUpperCase()}</small></button>)}
        </div>
        <div className="hand-controls"><div className="table-message"><Sparkles size={15} />{message}</div><button className="throw-button" onClick={throwTile} disabled={!isHumanTurn || game.finished || !game.hasDrawn || !selected || hasWon}><Send size={15} /> {hasWon ? 'El kazanıldı' : 'Taşı at'}</button></div>
        <div className="table-note"><CircleHelp size={13} /> Bilgisayar oyuncuları otomatik oynar. Bu sürüm yerel demo masasıdır; çevrimiçi çok oyunculu bağlantı sonraki aşamadadır.</div>
      </div>
    </section>
  )
}
