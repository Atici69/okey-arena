import { describe, expect, it } from 'vitest'
import {
  applyBackgammonMove,
  createBackgammonState,
  finishBackgammonTurn,
  getLegalMovesForDie,
  rollBackgammonDice,
} from './engine'

describe('Tavla oyun motoru', () => {
  it('standart başlangıç diziliminde iki oyuncuya 15 pul verir', () => {
    const state = createBackgammonState()
    const count = (player: 'white' | 'black') =>
      state.points.reduce((sum, point) => sum + (point.owner === player ? point.count : 0), 0)
    expect(count('white')).toBe(15)
    expect(count('black')).toBe(15)
    expect(state.points).toHaveLength(24)
  })

  it('zar atışında çift gelirse dört hamle hakkı verir', () => {
    const state = rollBackgammonDice(createBackgammonState(), () => 0.5)
    expect(state.dice).toEqual([4, 4, 4, 4])
  })

  it('rakibin iki veya daha fazla pulu olan kapıya girişi engeller', () => {
    const state = createBackgammonState()
    state.dice = [1]
    state.bar.white = 1
    state.points[0] = { owner: 'black', count: 2 }
    expect(getLegalMovesForDie(state, 'white', 1)).toEqual([])
  })

  it('kırık pulun önce bara girmesini zorunlu kılar', () => {
    const state = createBackgammonState()
    state.dice = [1]
    state.bar.white = 1
    const moves = getLegalMovesForDie(state, 'white', 1)
    expect(moves.every((move) => move.from === 'bar')).toBe(true)
  })

  it('tek rakip pulunu kırıp rakibi bara gönderir', () => {
    const state = createBackgammonState()
    state.dice = [1]
    state.points[0] = { owner: 'white', count: 1 }
    state.points[1] = { owner: 'black', count: 1 }
    const next = applyBackgammonMove(state, { from: 0, to: 1, die: 1 })
    expect(next.bar.black).toBe(1)
    expect(next.points[1]).toEqual({ owner: 'white', count: 1 })
  })

  it('kullanılabilir hamle varken turu bitirmeyi reddeder', () => {
    const state = createBackgammonState()
    state.dice = [1]
    expect(() => finishBackgammonTurn(state)).toThrow()
  })

  it('kullanılabilir hamle kalmadığında sırayı değiştirir', () => {
    const state = createBackgammonState()
    state.dice = [1]
    state.bar.white = 1
    state.points[0] = { owner: 'black', count: 2 }
    const next = finishBackgammonTurn(state)
    expect(next.currentPlayer).toBe('black')
    expect(next.dice).toEqual([])
  })
})
