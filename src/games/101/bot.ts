import { evaluateMeld101, tilePenalty101 } from './engine'
import type { Tile } from '../okey/types'

export interface BotOpening101 {
  melds: Tile[][]
  points: number
}

function effectiveFace(tile: Tile, indicator: Tile): { color: Tile['color']; number: number } | null {
  if (!tile.isFakeJoker) return { color: tile.color, number: tile.number }
  return { color: indicator.color, number: indicator.number }
}

function combinations<T>(items: T[], count: number): T[][] {
  const result: T[][] = []
  const visit = (start: number, chosen: T[]) => {
    if (chosen.length === count) {
      result.push([...chosen])
      return
    }
    for (let index = start; index <= items.length - (count - chosen.length); index += 1) {
      chosen.push(items[index])
      visit(index + 1, chosen)
      chosen.pop()
    }
  }
  visit(0, [])
  return result
}

/** Finds a high-scoring set of disjoint natural melds for a bot's first opening. */
export function findBotOpening101(
  hand: Tile[],
  okey: Tile,
  indicator: Tile,
  minimumPoints = 101,
): BotOpening101 | null {
  const candidates: BotOpening101[] = []
  const buckets = new Map<string, Tile[]>()

  for (const tile of hand) {
    // Real okey is kept as a flexible resource for later turns; this first
    // strategy deliberately builds deterministic natural melds.
    if (!tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number) continue
    const face = effectiveFace(tile, indicator)
    if (!face) continue
    const key = `${face.color}:${face.number}`
    buckets.set(key, [...(buckets.get(key) ?? []), tile])
  }

  const colors: Tile['color'][] = ['red', 'blue', 'black', 'yellow']
  for (const color of colors) {
    for (let start = 1; start <= 13; start += 1) {
      const selected: Tile[] = []
      const buildRuns = (number: number) => {
        if (number > 13) {
          if (selected.length >= 3) {
            for (let length = 3; length <= selected.length; length += 1) {
              const meld = selected.slice(0, length)
              const evaluation = evaluateMeld101(meld, okey, indicator)
              if (evaluation.valid) candidates.push({ melds: [meld], points: evaluation.points })
            }
          }
          return
        }
        const options = buckets.get(`${color}:${number}`) ?? []
        if (options.length === 0) {
          if (selected.length >= 3) {
            for (let length = 3; length <= selected.length; length += 1) {
              const meld = selected.slice(0, length)
              const evaluation = evaluateMeld101(meld, okey, indicator)
              if (evaluation.valid) candidates.push({ melds: [meld], points: evaluation.points })
            }
          }
          return
        }
        for (const tile of options) {
          selected.push(tile)
          buildRuns(number + 1)
          selected.pop()
        }
      }
      buildRuns(start)
    }
  }

  for (let number = 1; number <= 13; number += 1) {
    const byColor = colors.flatMap((color) => buckets.get(`${color}:${number}`) ?? [])
    for (const size of [3, 4]) {
      for (const meld of combinations(byColor, size)) {
        const evaluation = evaluateMeld101(meld, okey, indicator)
        if (evaluation.valid) candidates.push({ melds: [meld], points: evaluation.points })
      }
    }
  }

  const unique = new Map<string, BotOpening101>()
  for (const candidate of candidates) {
    const ids = candidate.melds[0].map((tile) => tile.id).sort().join('|')
    unique.set(ids, candidate)
  }
  const ordered = [...unique.values()].sort((a, b) => b.points - a.points)
  let best: BotOpening101 | null = null
  let visited = 0

  const search = (index: number, used: Set<string>, melds: Tile[][], points: number) => {
    visited += 1
    if (points >= minimumPoints) {
      if (!best || points > best.points) best = { melds: melds.map((meld) => [...meld]), points }
      return
    }
    if (index >= ordered.length || visited > 60000 || (best && points >= best.points)) return
    for (let cursor = index; cursor < ordered.length; cursor += 1) {
      const meld = ordered[cursor].melds[0]
      if (meld.some((tile) => used.has(tile.id))) continue
      const nextUsed = new Set(used)
      meld.forEach((tile) => nextUsed.add(tile.id))
      search(cursor + 1, nextUsed, [...melds, meld], points + ordered[cursor].points)
      if (best && best.points === minimumPoints) return
    }
  }
  search(0, new Set(), [], 0)
  return best
}

function discardRisk101(tile: Tile, hand: Tile[], indicator: Tile, okey?: Tile): number {
  const face = effectiveFace(tile, indicator)
  if (!face) return Number.POSITIVE_INFINITY

  // Keep the real okey whenever possible: it can complete many different melds.
  const isRealOkey = Boolean(okey && !tile.isFakeJoker &&
    tile.color === okey.color && tile.number === okey.number)
  if (isRealOkey) return -1000

  let connectionValue = 0
  for (const other of hand) {
    if (other.id === tile.id) continue
    const otherFace = effectiveFace(other, indicator)
    if (!otherFace) continue

    if (face.color === otherFace.color && Math.abs(face.number - otherFace.number) <= 2) {
      connectionValue += 5
    }
    if (face.number === otherFace.number && face.color !== otherFace.color) {
      connectionValue += 4
    }
  }

  // Higher penalty tiles are attractive discards, but tiles connected to
  // possible runs/groups are protected so the bot does not break useful hands.
  return tilePenalty101(tile, indicator) - Math.min(connectionValue, 18)
}

export function chooseBotDiscard101(hand: Tile[], indicator: Tile, okey?: Tile): Tile | null {
  if (hand.length === 0) return null
  return [...hand].sort(
    (a, b) => discardRisk101(b, hand, indicator, okey) - discardRisk101(a, hand, indicator, okey),
  )[0]
}
