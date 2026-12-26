import type { Tile } from './types'
import { canFinishHand } from './engine'
import type { OkeyGameState } from './turns'
import { discardFromHand, drawFromDiscard, drawFromWall } from './turns'

function isRealOkey(tile: Tile, okey: Tile): boolean {
  return !tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number
}

/** Scores how useful a tile is to retain in a basic Okey strategy. */
export function tilePotential(tile: Tile, hand: Tile[], okey: Tile): number {
  if (tile.isFakeJoker) return 8
  if (isRealOkey(tile, okey)) return 100

  let score = 0
  for (const other of hand) {
    if (other.id === tile.id || other.isFakeJoker || isRealOkey(other, okey)) continue
    if (other.color === tile.color) {
      const distance = Math.abs(other.number - tile.number)
      if (distance === 1) score += 4
      else if (distance === 2) score += 2
    }
    if (other.number === tile.number && other.color !== tile.color) score += 3
  }
  return score
}

export function chooseBotDiscard(hand: Tile[], okey: Tile): Tile {
  if (hand.length === 0) throw new Error('Botun elinde atılacak taş yok.')
  return hand.reduce((worst, candidate) =>
    tilePotential(candidate, hand, okey) < tilePotential(worst, hand, okey)
      ? candidate
      : worst,
  )
}

/**
 * Plays one complete bot turn. A bot takes the visible discard only when it
 * connects to its hand; otherwise it draws from the wall.
 */
export function playBotTurn(state: OkeyGameState, playerId: string, okey: Tile, indicator?: Tile): OkeyGameState {
  if (state.playerIds[state.currentPlayerIndex] !== playerId) {
    throw new Error('Sıra bu botta değil.')
  }

  let next = state
  if (!next.hasDrawn) {
    const topDiscard = next.discard[next.discard.length - 1]
    const botHand = next.hands[next.currentPlayerIndex].tiles
    const shouldTakeDiscard = topDiscard !== undefined &&
      tilePotential(topDiscard, botHand, okey) >= 3

    next = shouldTakeDiscard
      ? drawFromDiscard(next, playerId)
      : drawFromWall(next, playerId)
  }

  const hand = next.hands[next.currentPlayerIndex].tiles
  const winningTile = indicator === undefined
    ? undefined
    : hand.find((candidate) => canFinishHand(hand.filter((tile) => tile.id !== candidate.id), okey, indicator))
  const discarded = winningTile ?? chooseBotDiscard(hand, okey)
  const remaining = hand.filter((tile) => tile.id !== discarded.id)
  const winning = indicator !== undefined && canFinishHand(remaining, okey, indicator)
  return discardFromHand(next, playerId, discarded.id, winning, okey)
}
