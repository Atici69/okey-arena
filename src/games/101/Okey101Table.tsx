import { useEffect, useMemo, useState } from 'react'
import type { Tile } from '../okey/types'
import { chooseBotDiscard101, findBotOpening101 } from './bot'
import type { BotDifficulty101 } from './bot'
import {
  canOpen101,
  evaluateMeld101,
  findPairs101,
} from './engine'
import {
  canUseDiscard101,
  createGameState101,
  discard101FromHand,
  draw101FromDiscard,
  draw101FromWall,
  lay101OnMeld,
  open101Double,
  open101Melds,
  type GameState101,
} from './state'

const HUMAN = 'you'
const PLAYER_NAMES = ['Sen', 'Mavi', 'Kırmızı', 'Yeşil']

function pairSelection(tiles: Tile[], okey: Tile): Tile[][] | null {
  const pairs = findPairs101(tiles, okey)
  if (!pairs || pairs.length < 5 || pairs.flat().length !== tiles.length) return null
  return pairs
}

function findFivePairs(tiles: Tile[], requiredTileId: string | null, okey: Tile): Tile[][] | null {
  const pairs = findPairs101(tiles, okey, requiredTileId ?? undefined)
  if (!pairs || pairs.length < 5) return null
  const requiredPair = requiredTileId
    ? pairs.find((pair) => pair.some((tile) => tile.id === requiredTileId))
    : undefined
  if (requiredTileId && !requiredPair) return null
  return requiredPair
    ? [requiredPair, ...pairs.filter((pair) => pair !== requiredPair).slice(0, 4)]
    : pairs.slice(0, 5)
}

function tileColorClass(tile: Tile): string {
  return tile.isFakeJoker ? 'tile-joker' : `tile-${tile.color}`
}

export default function Okey101Table({ onExit }: { onExit: () => void }) {
  const [game, setGame] = useState<GameState101>(() =>
    createGameState101([HUMAN, 'bot-blue', 'bot-red', 'bot-green'], HUMAN),
  )
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [stagedMelds, setStagedMelds] = useState<Tile[][]>([])
  const [message, setMessage] = useState('İlk oyuncu sensin. 22 taşın var; ilk hamlende taş çekmeden taş at.')
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty101>('medium')
  const current = game.players[game.currentPlayerIndex]
  const human = game.players.find((player) => player.playerId === HUMAN)!
  const selectedTiles = useMemo(
    () => human.tiles.filter((tile) => selectedIds.includes(tile.id)),
    [human.tiles, selectedIds],
  )
  const stagedIds = new Set(stagedMelds.flat().map((tile) => tile.id))
  const pendingPairs = pairSelection(selectedTiles, game.okey)
  const stagedPoints = stagedMelds.reduce(
    (sum, meld) => sum + evaluateMeld101(meld, game.okey, game.indicator).points,
    0,
  )
  const canOpenStaged = canOpen101(stagedMelds, game.okey, game.indicator)
  const isHumanTurn = current.playerId === HUMAN && !game.finished
  const doubleProcessingLimitReached = human.tablePairs.length > 0 && game.processedMeldTilesThisTurn >= 2

  useEffect(() => {
    if (game.finished || current.playerId === HUMAN) return
    const timer = window.setTimeout(() => {
      try {
        let next = game
        const botId = current.playerId
        if (!next.hasDrawn) {
          const canTakeDiscard = next.discard.length > 0 && canUseDiscard101(next, botId)
          next = canTakeDiscard
            ? draw101FromDiscard(next, botId)
            : next.wall.length > 0
              ? draw101FromWall(next, botId)
              : next
        }
        let bot = next.players[next.currentPlayerIndex]
        if (!next.hasDrawn || bot.tiles.length === 0) {
          setMessage('Ortadaki taşlar bitti. Bu demo eli burada durdu.')
          return
        }

        if (!bot.opened) {
          const opening = findBotOpening101(bot.tiles, next.okey, next.indicator, 101, next.discardDrawnTileId ?? undefined)
          if (opening) {
            next = open101Melds(next, botId, opening.melds)
            bot = next.players[next.currentPlayerIndex]
          } else {
            const pairs = findFivePairs(bot.tiles, next.discardDrawnTileId, next.okey)
            if (pairs) {
              next = open101Double(next, botId, pairs)
              bot = next.players[next.currentPlayerIndex]
            }
          }
        }

        if (bot.opened) {
          if (next.discardDrawnTileId) {
            const requiredTile = bot.tiles.find((tile) => tile.id === next.discardDrawnTileId)
            if (requiredTile) {
              const target = next.players.flatMap((player) => player.tableMelds.map((meld, index) => ({ player, meld, index })))
                .find(({ meld }) => evaluateMeld101([...meld, requiredTile], next.okey, next.indicator).valid)
              if (target) {
                next = lay101OnMeld(next, botId, requiredTile.id, target.player.playerId, target.index)
                bot = next.players[next.currentPlayerIndex]
              }
            }
          }
          for (const meld of [...bot.tableMelds]) {
            if (bot.tablePairs.length > 0 && next.processedMeldTilesThisTurn >= 2) break
            const tileToLay = bot.tiles.find((tile) =>
              evaluateMeld101([...meld, tile], next.okey, next.indicator).valid,
            )
            if (!tileToLay) continue
            const meldIndex = bot.tableMelds.indexOf(meld)
            next = lay101OnMeld(next, botId, tileToLay.id, botId, meldIndex)
            bot = next.players[next.currentPlayerIndex]
          }
        }

        const discard = chooseBotDiscard101(bot.tiles, next.indicator, next.okey, botDifficulty)
        if (!discard) {
          setMessage('Bilgisayar oyuncusu atacak taş bulamadı.')
          return
        }
        next = discard101FromHand(next, botId, discard.id)
        setGame(next)
        setMessage(`${PLAYER_NAMES[next.currentPlayerIndex]} sırası. Taşını çek.`)
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Bilgisayar oyuncusu hamle yapamadı.')
      }
    }, 550)
    return () => window.clearTimeout(timer)
  }, [botDifficulty, game, current.playerId])

  const drawWall = () => {
    try {
      setGame((previous) => draw101FromWall(previous, HUMAN))
      setSelectedIds([])
      setMessage('Taş çektin. Per oluşturabilir, açabilir veya taş atabilirsin.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Taş çekilemedi.')
    }
  }

  const drawDiscard = () => {
    try {
      setGame((previous) => draw101FromDiscard(previous, HUMAN))
      setSelectedIds([])
      setMessage('Atılan taşı aldın. Hamleni tamamla.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Atılan taş alınamadı.')
    }
  }

  const toggleTile = (tile: Tile) => {
    if (!isHumanTurn || !game.hasDrawn || stagedIds.has(tile.id)) return
    setSelectedIds((previous) =>
      previous.includes(tile.id)
        ? previous.filter((id) => id !== tile.id)
        : [...previous, tile.id],
    )
  }

  const stageMeld = () => {
    const evaluation = evaluateMeld101(selectedTiles, game.okey, game.indicator)
    if (!evaluation.valid) {
      setMessage('Seçtiğin taşlar geçerli bir seri veya grup oluşturmuyor.')
      return
    }
    setStagedMelds((previous) => [...previous, selectedTiles])
    setSelectedIds([])
    setMessage(`Per eklendi. Toplam açılış puanın: ${stagedPoints + evaluation.points}`)
  }

  const openStaged = () => {
    try {
      setGame((previous) => open101Melds(previous, HUMAN, stagedMelds))
      setStagedMelds([])
      setSelectedIds([])
      setMessage('101 açılışın kabul edildi. Artık masadaki perlere taş işleyebilirsin.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Açılış yapılamadı.')
    }
  }

  const openPairs = () => {
    if (!pendingPairs) {
      setMessage('Çift açmak için en az beş gerçek çift seçmelisin.')
      return
    }
    try {
      setGame((previous) => open101Double(previous, HUMAN, pendingPairs))
      setSelectedIds([])
      setStagedMelds([])
      setMessage('Çift açılışın kabul edildi. Sıra sonunda taş atmalısın.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Çift açılamadı.')
    }
  }

  const processOnMeld = (targetPlayerId: string, meldIndex: number) => {
    if (selectedTiles.length !== 1) {
      setMessage('İşlemek için elinden yalnızca bir taş seç.')
      return
    }
    try {
      setGame((previous) => lay101OnMeld(previous, HUMAN, selectedTiles[0].id, targetPlayerId, meldIndex))
      setSelectedIds([])
      setMessage('Taşın masadaki pere işlendi.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Taş işlenemedi.')
    }
  }

  const discardSelected = () => {
    if (selectedTiles.length !== 1) {
      setMessage('Taş atmak için elinden bir taş seç.')
      return
    }
    try {
      const next = discard101FromHand(game, HUMAN, selectedTiles[0].id)
      setGame(next)
      setSelectedIds([])
      setStagedMelds([])
      setMessage(next.finished ? 'Tebrikler, eli kazandın!' : 'Taşını attın. Bilgisayar oyuncuları oynuyor.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Taş atılamadı.')
    }
  }

  const restart = () => {
    setGame(createGameState101([HUMAN, 'bot-blue', 'bot-red', 'bot-green'], HUMAN))
    setSelectedIds([])
    setStagedMelds([])
    setMessage('Yeni el başladı. 22 taşın var; ilk hamlende taş çekmeden taş at.')
  }

  const allTableMelds = game.players.flatMap((player) =>
    player.tableMelds.map((meld, index) => ({ player, meld, index })),
  )

  return (
    <div className="content game-game101-table">
      <div className="table-toolbar"><button className="text-button" onClick={onExit}>← Oyunlara dön</button><span>101 OKEY · BİLGİSAYARA KARŞI</span><label className="okey-difficulty-control">BOT SEVİYESİ <select value={botDifficulty} onChange={(event) => setBotDifficulty(event.target.value as BotDifficulty101)}><option value="easy">Kolay</option><option value="medium">Orta</option><option value="hard">Zor</option></select></label><button className="text-button" onClick={restart}>Yeni el</button></div>
      <div className="welcome-row"><div><div className="eyebrow">OKEY ARENA · 101 OKEY</div><h1>101 Okey masası</h1><p>Üç bilgisayar rakibine karşı yerel deneme eli.</p></div><div className="game-tag">4 OYUNCU</div></div>
      <section className="game101-status-panel">
        <div className="game101-status-main"><strong>{game.finished ? 'EL TAMAMLANDI' : isHumanTurn ? 'SENİN SIRAN' : 'RAKİP OYNUYOR'}</strong><span>{message}</span></div>
        <div className="game101-indicator"><small>GÖSTERGE</small><b className={tileColorClass(game.indicator)}>{game.indicator.number}</b><small>OKEY: {game.okey.color.toUpperCase()} {game.okey.number}</small></div>
      </section>
      {game.roundResult && <section className="game101-result-panel">
        <div><strong>EL SONUÇLARI</strong><span>Kazanan: {PLAYER_NAMES[game.players.findIndex((player) => player.playerId === game.roundResult?.winnerId)]}</span></div>
        <div className="game101-result-scores">
          {game.players.map((player) => <div key={player.playerId}><span>{PLAYER_NAMES[game.players.indexOf(player)]}</span><b>{game.roundResult?.scores[player.playerId] ?? 0} ceza puanı</b></div>)}
        </div>
      </section>}
      <section className="game101-opponents">
        {game.players.slice(1).map((player, index) => (
          <div key={player.playerId} className={`game101-opponent ${current.playerId === player.playerId ? 'opponent-active' : ''}`}>
            <span className={`game101-avatar avatar-${index}`}>{PLAYER_NAMES[index + 1][0]}</span>
            <div><strong>{PLAYER_NAMES[index + 1]}</strong><small>{player.tiles.length} taş · {player.opened ? 'Açtı' : 'Açmadı'}</small></div>
            <i />
          </div>
        ))}
      </section>
      <section className="game101-table-area">
        <div className="game101-table-head"><strong>MASADAKİ PERLER</strong><small>{allTableMelds.length} per açıldı</small></div>
        <div className="game101-melds">
          {allTableMelds.length === 0 ? <span className="game101-empty">Henüz açılan per yok. İlk açılış için toplam 101 puan gerekir.</span> :
            allTableMelds.map(({ player, meld, index }) => (
              <div className="game101-meld" key={`${player.playerId}-${index}`}>
                <small>{player.playerId === HUMAN ? 'Sen' : PLAYER_NAMES[game.players.indexOf(player)]}</small>
                <div>{meld.map((tile) => <b className={tileColorClass(tile)} key={tile.id}>{tile.number}</b>)}</div>
                {isHumanTurn && human.opened && <button disabled={selectedTiles.length !== 1 || doubleProcessingLimitReached} onClick={() => processOnMeld(player.playerId, index)}>Seçili taşı işle</button>}
              </div>
            ))
          }
        </div>
      </section>
      {stagedMelds.length > 0 && <section className="game101-staged">
        <div><strong>AÇILIŞ İÇİN HAZIRLANAN PERLER</strong><b>{stagedPoints} PUAN</b></div>
        {stagedMelds.map((meld, index) => <span key={index}>{meld.map((tile) => tile.number).join(' · ')}</span>)}
        <button onClick={() => setStagedMelds([])}>Perleri temizle</button>
      </section>}
      <section className="game101-hand-panel">
        <div className="game101-hand-heading"><div><strong>TAŞLARIN</strong><small>{human.tiles.length} taş · {human.opened ? (human.tablePairs.length > 0 ? `Çift açtın · bu tur ${game.processedMeldTilesThisTurn}/2 işleme` : 'Açılış yaptın') : 'Henüz açmadın'}</small></div><span>{game.wall.length} taş ortada</span></div>
        <div className="game101-hand">
          {human.tiles.map((tile) => (
            <button key={tile.id} className={`game101-tile ${tileColorClass(tile)} ${selectedIds.includes(tile.id) ? 'tile-picked' : ''} ${stagedIds.has(tile.id) ? 'tile-staged' : ''}`} onClick={() => toggleTile(tile)} disabled={!isHumanTurn || !game.hasDrawn || stagedIds.has(tile.id)}>
              <b>{tile.isFakeJoker ? '★' : tile.number}</b><small>{tile.isFakeJoker ? 'SAHTE OKEY' : tile.color.toUpperCase()}</small>
            </button>
          ))}
        </div>
        <div className="game101-controls">
          <button onClick={drawWall} disabled={!isHumanTurn || game.hasDrawn || game.wall.length === 0}>Ortadan taş çek</button>
          <button onClick={drawDiscard} disabled={!isHumanTurn || game.hasDrawn || !canUseDiscard101(game, HUMAN)}>Atılanı al {game.discard.length ? `(${game.discard[game.discard.length - 1].number})` : ''}</button>
          <button onClick={stageMeld} disabled={!isHumanTurn || !game.hasDrawn || selectedTiles.length < 3}>Seçili perleri ekle</button>
          <button onClick={openStaged} disabled={!isHumanTurn || !canOpenStaged}>101 aç ({stagedPoints})</button>
          <button onClick={openPairs} disabled={!isHumanTurn || !game.hasDrawn || !pendingPairs}>Çift aç</button>
          <button className="game101-discard-button" onClick={discardSelected} disabled={!isHumanTurn || !game.hasDrawn || selectedTiles.length !== 1 || stagedIds.has(selectedTiles[0]?.id)}>Taş at</button>
        </div>
      </section>
      <div className="game101-discard-pile"><span>SON ATILAN</span><b>{game.discard.length ? game.discard[game.discard.length - 1].number : '—'}</b><small>{game.discard.length} taş atıldı</small></div>
      <p className="table-note">Bu yerel deneme sürümünde insan oyuncu ve üç bot bulunur. Botlar doğal perlerle açılış arar, uygun taş işler ve bağlantılı taşlarını koruyarak atış yapar. Normal el bitişinde kazanan ve varsayılan ceza puanları gösterilir; jokerli gelişmiş strateji, masa kuralı seçenekleri ve çevrimiçi çok oyunculu geliştirme aşamasındadır.</p>
    </div>
  )
}
