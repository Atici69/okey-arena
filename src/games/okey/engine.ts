import type { OkeyRound, PlayerHand, Tile, TileColor } from './types'

const COLORS: TileColor[] = ['red', 'blue', 'black', 'yellow']

function randomIndex(max: number, random: () => number): number {
  return Math.floor(random() * max)
}

export function createTileSet(): Tile[] {
  const tiles: Tile[] = []
  for (const color of COLORS) {
    for (let number = 1; number <= 13; number += 1) {
      for (let copy = 0; copy < 2; copy += 1) {
        tiles.push({
          id: `${color}-${number}-${copy + 1}`,
          color,
          number,
          isFakeJoker: false,
        })
      }
    }
  }

  tiles.push(
    { id: 'fake-joker-1', color: 'yellow', number: 0, isFakeJoker: true },
    { id: 'fake-joker-2', color: 'yellow', number: 0, isFakeJoker: true },
  )
  return tiles
}

export function shuffleTiles(tiles: Tile[], random: () => number = Math.random): Tile[] {
  const shuffled = [...tiles]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1, random)
    ;[shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]]
  }
  return shuffled
}

export function getNextTile(tile: Tile): Tile {
  if (tile.isFakeJoker) {
    throw new Error('Sahte okey gösterge taşı olamaz.')
  }
  return {
    id: `okey-from-${tile.id}`,
    color: tile.color,
    number: tile.number === 13 ? 1 : tile.number + 1,
    isFakeJoker: false,
  }
}

export function createRound(random: () => number = Math.random): OkeyRound {
  const tiles = shuffleTiles(createTileSet(), random)
  const indicator = tiles.find((tile) => !tile.isFakeJoker)!
  const okey = getNextTile(indicator)
  return { tiles: tiles.filter((tile) => tile.id !== indicator.id), indicator, okey }
}

export function dealHands(round: OkeyRound, playerIds: string[], firstPlayerId: string): PlayerHand[] {
  if (playerIds.length !== 4) {
    throw new Error('Klasik Okey dağıtımı için tam olarak 4 oyuncu gerekir.')
  }
  if (!playerIds.includes(firstPlayerId)) {
    throw new Error('İlk başlayacak oyuncu masada bulunmalıdır.')
  }

  const hands = new Map(playerIds.map((playerId) => [playerId, [] as Tile[]]))
  let cursor = 0

  for (const playerId of playerIds) {
    const count = playerId === firstPlayerId ? 15 : 14
    hands.get(playerId)!.push(...round.tiles.slice(cursor, cursor + count))
    cursor += count
  }

  return playerIds.map((playerId) => ({
    playerId,
    tiles: hands.get(playerId)!,
  }))
}

export function sortHand(tiles: Tile[]): Tile[] {
  const colorOrder: Record<TileColor, number> = { red: 0, blue: 1, black: 2, yellow: 3 }
  return [...tiles].sort((a, b) => {
    if (a.isFakeJoker !== b.isFakeJoker) return a.isFakeJoker ? 1 : -1
    return colorOrder[a.color] - colorOrder[b.color] || a.number - b.number || a.id.localeCompare(b.id)
  })
}

export function isSameColorRun(tiles: Tile[]): boolean {
  if (tiles.length < 3 || tiles.length > 13 || tiles.some((tile) => tile.isFakeJoker)) return false
  const [first] = tiles
  if (!tiles.every((tile) => tile.color === first.color)) return false
  const numbers = tiles.map((tile) => tile.number).sort((a, b) => a - b)
  return numbers.every((number, index) => index === 0 || number === numbers[index - 1] + 1)
}

export function isSameNumberGroup(tiles: Tile[]): boolean {
  if (tiles.length < 3 || tiles.length > 4 || tiles.some((tile) => tile.isFakeJoker)) return false
  const number = tiles[0].number
  return tiles.every((tile) => tile.number === number) &&
    new Set(tiles.map((tile) => tile.color)).size === tiles.length
}

export interface DealtRound {
  hands: PlayerHand[]
  wall: Tile[]
}

export function dealRound(round: OkeyRound, playerIds: string[], firstPlayerId: string): DealtRound {
  const hands = dealHands(round, playerIds, firstPlayerId)
  const dealtIds = new Set(hands.flatMap((hand) => hand.tiles.map((tile) => tile.id)))
  return {
    hands,
    wall: round.tiles.filter((tile) => !dealtIds.has(tile.id)),
  }
}
