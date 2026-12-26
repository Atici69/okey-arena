import type { Tile } from './types'
import { canFinishHand } from './engine'
import type { OkeyGameState } from './turns'
import { discardFromHand, drawFromDiscard, drawFromWall } from './turns'

function isRealOkey(tile: Tile, okey: Tile): boolean {
  return !tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number
}

function representedTile(tile: Tile, indicator?: Tile): Tile {
  if (!tile.isFakeJoker || !indicator) return tile
  return { ...tile, color: indicator.color, number: indicator.number, isFakeJoker: false }
}

/** Estimates the value of retaining a tile, including the fake-joker face. */
export function tilePotential(tile: Tile, hand: Tile[], okey: Tile, indicator?: Tile): number {
  if (isRealOkey(tile, okey)) return 100
  if (tile.isFakeJoker && !indicator) return 8

  const face = representedTile(tile, indicator)
  let score = tile.isFakeJoker ? 1 : 0
  for (const rawOther of hand) {
    if (rawOther.id === tile.id || isRealOkey(rawOther, okey)) continue
    if (rawOther.isFakeJoker && !indicator) continue
    const other = representedTile(rawOther, indicator)

    if (other.color === face.color) {
      const distance = Math.abs(other.number - face.number)
      if (distance === 1) score += 5
      else if (distance === 2) score += 2
    }
    if (other.number === face.number && other.color !== face.color) score += 4
  }
  return score
}

export function chooseBotDiscard(hand: Tile[], okey: Tile, indicator?: Tile): Tile {
  if (hand.length === 0) throw new Error('Botun elinde atılacak taş yok.')
  return hand.reduce((worst, candidate) =>
    tilePotential(candidate, hand, okey, indicator) < tilePotential(worst, hand, okey, indicator)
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
      tilePotential(topDiscard, botHand, okey, indicator) >= 4

    next = shouldTakeDiscard
      ? drawFromDiscard(next, playerId)
      : drawFromWall(next, playerId)
  }

  const hand = next.hands[next.currentPlayerIndex].tiles
  const winningTile = indicator === undefined
    ? undefined
    : hand.find((candidate) => canFinishHand(hand.filter((tile) => tile.id !== candidate.id), okey, indicator))
  const discarded = winningTile ?? chooseBotDiscard(hand, okey, indicator)
  const remaining = hand.filter((tile) => tile.id !== discarded.id)
  const winning = indicator !== undefined && canFinishHand(remaining, okey, indicator)
  return discardFromHand(next, playerId, discarded.id, winning, okey)
}
