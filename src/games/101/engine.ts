import type { Tile } from '../okey/types'

export type MeldKind101 = 'run' | 'group'

export interface MeldEvaluation101 {
  valid: boolean
  kind: MeldKind101 | null
  points: number
}

function isRealOkey(tile: Tile, okey: Tile): boolean {
  return !tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number
}

function naturalTile(tile: Tile, indicator: Tile): Tile {
  return tile.isFakeJoker
    ? { ...tile, color: indicator.color, number: indicator.number, isFakeJoker: false }
    : tile
}

function evaluateNaturalMeld(tiles: Tile[]): MeldEvaluation101 | null {
  if (tiles.length < 3 || tiles.length > 13) return null

  const sameColor = tiles.every((tile) => tile.color === tiles[0].color)
  const numbers = tiles.map((tile) => tile.number).sort((a, b) => a - b)
  const isRun = sameColor &&
    new Set(numbers).size === numbers.length &&
    numbers.every((number, index) => index === 0 || number === numbers[index - 1] + 1)

  if (isRun) {
    return { valid: true, kind: 'run', points: numbers.reduce((sum, number) => sum + number, 0) }
  }

  const sameNumber = tiles.every((tile) => tile.number === tiles[0].number)
  const uniqueColors = new Set(tiles.map((tile) => tile.color)).size === tiles.length
  if (sameNumber && uniqueColors && tiles.length <= 4) {
    return { valid: true, kind: 'group', points: tiles[0].number * tiles.length }
  }

  return null
}

/**
 * Evaluates a 101 meld. Real okey tiles are wild; fake jokers represent
 * the indicator tile. The best legal assignment is used for opening points.
 */
export function evaluateMeld101(
  tiles: Tile[],
  okey: Tile,
  indicator: Tile,
): MeldEvaluation101 {
  if (tiles.length < 3 || tiles.length > 13 || new Set(tiles.map((tile) => tile.id)).size !== tiles.length) {
    return { valid: false, kind: null, points: 0 }
  }

  const wildCount = tiles.filter((tile) => isRealOkey(tile, okey)).length
  const naturals = tiles
    .filter((tile) => !isRealOkey(tile, okey))
    .map((tile) => naturalTile(tile, indicator))

  if (wildCount === 0) {
    return evaluateNaturalMeld(naturals) ?? { valid: false, kind: null, points: 0 }
  }

  let best: MeldEvaluation101 | null = null
  const assignments: Tile[] = []
  const colors: Tile['color'][] = ['red', 'blue', 'black', 'yellow']

  const search = (remaining: number) => {
    if (remaining === 0) {
      const result = evaluateNaturalMeld([...naturals, ...assignments])
      if (result && (!best || result.points > best.points)) best = result
      return
    }
    for (const color of colors) {
      for (let number = 1; number <= 13; number += 1) {
        assignments.push({
          id: `wild-assignment-${remaining}-${color}-${number}`,
          color,
          number,
          isFakeJoker: false,
        })
        search(remaining - 1)
        assignments.pop()
      }
    }
  }

  search(wildCount)
  return best ?? { valid: false, kind: null, points: 0 }
}

export function canOpen101(
  melds: Tile[][],
  okey: Tile,
  indicator: Tile,
  minimumPoints = 101,
): boolean {
  if (melds.length === 0 || minimumPoints < 1) return false
  let total = 0
  for (const meld of melds) {
    const evaluation = evaluateMeld101(meld, okey, indicator)
    if (!evaluation.valid) return false
    total += evaluation.points
  }
  return total >= minimumPoints
}

/** A standard double-opening pair consists of two identical face tiles. */
export function isPair101(tiles: Tile[]): boolean {
  return tiles.length === 2 &&
    !tiles.some((tile) => tile.isFakeJoker) &&
    tiles[0].color === tiles[1].color &&
    tiles[0].number === tiles[1].number &&
    tiles[0].id !== tiles[1].id
}

export function canOpenDouble101(pairs: Tile[][], minimumPairs = 5): boolean {
  if (minimumPairs < 1 || pairs.length < minimumPairs || !pairs.every(isPair101)) return false
  const tileIds = pairs.flat().map((tile) => tile.id)
  return new Set(tileIds).size === tileIds.length
}

export function tilePenalty101(tile: Tile, indicator: Tile): number {
  return naturalTile(tile, indicator).number
}

export function handPenalty101(tiles: Tile[], indicator: Tile): number {
  return tiles.reduce((total, tile) => total + tilePenalty101(tile, indicator), 0)
}
