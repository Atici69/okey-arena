import { useMemo, useState } from 'react'
import { ArrowLeft, CircleHelp, RotateCcw, Send, Sparkles } from 'lucide-react'
import { canFinishHand, createRound, dealRound, sortHand } from './engine'
import type { Tile, TileColor } from './types'

const colors: Record<TileColor, string> = { red: '#cf5148', blue: '#4384bd', black: '#303a35', yellow: '#d59a38' }

function makeDemo() {
  const round = createRound()
  const dealt = dealRound(round, ['you', 'bot-1', 'bot-2', 'bot-3'], 'bot-1')
  return {
    hand: sortHand(dealt.hands[0].tiles),
    wall: dealt.wall,
    indicator: round.indicator,
    okey: round.okey,
  }
}

export default function OkeyTable({ onExit }: { onExit: () => void }) {
  const initial = useMemo(makeDemo, [])
  const [hand, setHand] = useState<Tile[]>(initial.hand)
  const [wall, setWall] = useState<Tile[]>(initial.wall)
  const [indicator, setIndicator] = useState<Tile>(initial.indicator)
  const [okey, setOkey] = useState<Tile>(initial.okey)
  const [selected, setSelected] = useState<string | null>(null)
  const [discard, setDiscard] = useState<Tile[]>([])
  const [message, setMessage] = useState('Sıra sende. Ortadan taş çek veya önceki oyuncunun attığı taşı al.')
  const [hasDrawn, setHasDrawn] = useState(false)
  const [turn, setTurn] = useState(1)
  const [hasWon, setHasWon] = useState(false)

  const draw = (fromDiscard = false) => {
    if (hasWon) return
    if (hasDrawn) {
      setMessage('Bu tur zaten taş çektin. Elinden bir taş seçip at.')
      return
    }
    if (fromDiscard && discard.length === 0) {
      setMessage('Atılmış taş bulunmuyor.')
      return
    }
    if (fromDiscard) {
      const tile = discard[discard.length - 1]
      setDiscard((items) => items.slice(0, -1))
      setHand((items) => sortHand([...items, tile]))
    } else {
      const tile = wall[0]
      if (!tile) {
        setMessage('Ortadaki taşlar bitti. Demo turu sona erdi.')
        return
      }
      setWall((items) => items.slice(1))
      setHand((items) => sortHand([...items, tile]))
    }
    setHasDrawn(true)
    setSelected(null)
    setMessage('Taş çektin. Şimdi elinden atmak istediğin taşı seç.')
  }

  const throwTile = () => {
    if (!hasDrawn) {
      setMessage('Önce ortadan veya atılmış taşlardan birini çekmelisin.')
      return
    }
    if (!selected) {
      setMessage('Atmak için önce elindeki bir taşa dokun.')
      return
    }
    const tile = hand.find((item) => item.id === selected)
    if (!tile) return
    const remaining = hand.filter((item) => item.id !== selected)
    setHand(remaining)
    setDiscard((items) => [...items, tile])
    setSelected(null)
    setHasDrawn(false)
    if (canFinishHand(remaining, okey, indicator)) {
      setHasWon(true)
      setMessage('Tebrikler! 14 taşını geçerli seri ve gruplara ayırdın. Bu demo elini kazandın.')
      return
    }
    setTurn((value) => value + 1)
    setMessage('Taşını attın. Demo masasında bot hamleleri henüz etkin değil; yeni el başlatabilirsin.')
  }

  const restart = () => {
    const next = makeDemo()
    setHand(next.hand)
    setWall(next.wall)
    setIndicator(next.indicator)
    setOkey(next.okey)
    setDiscard([])
    setSelected(null)
    setHasDrawn(false)
    setTurn(1)
    setHasWon(false)
    setMessage('Yeni demo eli başladı. Sıra sende.')
  }

  return (
    <section className="play-table">
      <div className="table-toolbar">
        <button className="table-back" onClick={onExit}><ArrowLeft size={16} /> Lobiye dön</button>
        <div><span className="table-live-dot" /> KLASİK OKEY <small>· DENEME MASASI</small></div>
        <button className="table-icon-button" onClick={restart} aria-label="Yeni el"><RotateCcw size={16} /></button>
      </div>
      <div className="table-felt">
        <div className="table-seat seat-top"><span className="seat-avatar">A</span><div><b>Arda</b><small>Bilgisayar oyuncusu</small></div><span className="seat-count">14 taş</span></div>
        <div className="table-seat seat-left"><span className="seat-avatar">D</span><div><b>Deniz</b><small>Bilgisayar oyuncusu</small></div></div>
        <div className="table-seat seat-right"><span className="seat-avatar">E</span><div><b>Emre</b><small>Bilgisayar oyuncusu</small></div></div>
        <div className="table-center">
          <div className="table-center-label">ORTA ALAN</div>
          <div className="table-piles">
            <button className="draw-stack" onClick={() => draw(false)} disabled={hasDrawn || wall.length === 0}><span>▥</span><b>{wall.length}</b><small>TAŞ ÇEK</small></button>
            <div className="indicator-stack"><small>GÖSTERGE</small><div className="demo-tile"><b style={{ color: colors[indicator.color] }}>{indicator.number}</b></div><small>OKEY: <b style={{ color: colors[okey.color] }}>{okey.number} {okey.color.toUpperCase()}</b></small></div>
            <button className="discard-stack" onClick={() => draw(true)} disabled={hasDrawn || discard.length === 0}><span>{discard.length ? discard[discard.length - 1].number : '—'}</span><small>ATILAN TAŞ</small></button>
          </div>
          <div className="table-turn">EL {turn} <span>·</span> {hasDrawn ? 'TAŞ ATMA SIRASI' : 'TAŞ ÇEKME SIRASI'}</div>
        </div>
        <div className="table-seat seat-bottom"><span className="seat-avatar player-avatar">S</span><div><b>Sen</b><small>{hasWon ? 'ELİ KAZANDIN' : 'Oyuncu · Sıra sende'}</small></div><span className="seat-count">{hand.length} taş</span></div>
      </div>
      <div className="hand-panel">
        <div className="hand-heading"><div><span className="eyebrow">OYUNCU ELİ</span><h3>Taşların <small>{hand.length} / 15</small></h3></div><button className="sort-hand" onClick={() => setHand((items) => sortHand(items))}>Taşları sırala</button></div>
        <div className="player-hand">
          {hand.map((tile) => <button key={tile.id} className={`hand-tile ${selected === tile.id ? 'tile-selected' : ''} ${tile.isFakeJoker ? 'fake-joker' : ''}`} onClick={() => setSelected((current) => current === tile.id ? null : tile.id)} aria-pressed={selected === tile.id}><b style={{ color: tile.isFakeJoker ? '#997c39' : colors[tile.color] }}>{tile.isFakeJoker ? '★' : tile.number}</b><small>{tile.isFakeJoker ? 'SAHTE' : tile.color.toUpperCase()}</small></button>)}
        </div>
        <div className="hand-controls"><div className="table-message"><Sparkles size={15} />{message}</div><button className="throw-button" onClick={throwTile} disabled={!hasDrawn || !selected || hasWon}><Send size={15} /> {hasWon ? 'El kazanıldı' : 'Taşı at'}</button></div>
        <div className="table-note"><CircleHelp size={13} /> Bu sürüm yerel arayüz demosudur. 14 taşla bitiş kontrolü etkin; bot hamleleri ve çevrimiçi masa sonraki aşamadadır.</div>
      </div>
    </section>
  )
}
