import { describe, expect, it } from 'vitest'
import {
  createRound,
  createTileSet,
  dealHands,
  dealRound,
  getNextTile,
  isSameColorRun,
  isSameNumberGroup,
  shuffleTiles,
} from './engine'
import type { Tile } from './types'

const tile = (color: Tile['color'], number: number, id = `${color}-${number}`): Tile => ({
  id, color, number, isFakeJoker: false,
})

describe('Klasik Okey temel motoru', () => {
  it('106 taşlık standart set oluşturur', () => {
    const tiles = createTileSet()
    expect(tiles).toHaveLength(106)
    expect(tiles.filter((item) => item.isFakeJoker)).toHaveLength(2)
  })

  it('gösterge taşının bir sonraki sayısını okey kabul eder', () => {
    expect(getNextTile(tile('red', 7)).number).toBe(8)
    expect(getNextTile(tile('blue', 13)).number).toBe(1)
  })

  it('taşları kaybetmeden karıştırır', () => {
    const tiles = createTileSet()
    const shuffled = shuffleTiles(tiles, () => 0.42)
    expect(shuffled).toHaveLength(tiles.length)
    expect(new Set(shuffled.map((item) => item.id)).size).toBe(106)
  })

  it('4 oyuncuya 14, ilk oyuncuya 15 taş dağıtır', () => {
    const round = createRound(() => 0.37)
    const hands = dealHands(round, ['a', 'b', 'c', 'd'], 'a')
    expect(round.tiles).toHaveLength(105)
    expect(round.tiles.some((item) => item.id === round.indicator.id)).toBe(false)
    expect(hands.map((hand) => hand.tiles.length)).toEqual([15, 14, 14, 14])
  })

  it('dağıtım sonunda 48 taşı ortada bırakır ve taşları çoğaltmaz', () => {
    const round = createRound(() => 0.19)
    const result = dealRound(round, ['a', 'b', 'c', 'd'], 'a')
    expect(result.wall).toHaveLength(48)
    const allIds = [...result.hands.flatMap((hand) => hand.tiles.map((item) => item.id)), ...result.wall.map((item) => item.id)]
    expect(allIds).toHaveLength(105)
    expect(new Set(allIds).size).toBe(105)
  })

  it('aynı renkte ardışık seriyi tanır', () => {
    expect(isSameColorRun([tile('red', 4), tile('red', 5), tile('red', 6)])).toBe(true)
    expect(isSameColorRun([tile('red', 4), tile('red', 6), tile('red', 7)])).toBe(false)
  })

  it('farklı renklerde aynı sayı grubunu tanır', () => {
    expect(isSameNumberGroup([tile('red', 9), tile('blue', 9), tile('black', 9)])).toBe(true)
    expect(isSameNumberGroup([tile('red', 9), tile('red', 9, 'red-9-copy'), tile('blue', 9)])).toBe(false)
  })

  it('sahte okeyi gösterge olarak kabul etmez', () => {
    expect(() => getNextTile({ id: 'fake', color: 'yellow', number: 0, isFakeJoker: true })).toThrow()
  })
})
