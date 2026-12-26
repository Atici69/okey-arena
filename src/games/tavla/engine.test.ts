import { describe, expect, it } from 'vitest'
import {
  applyBackgammonMove,
  createBackgammonState,
  finishBackgammonTurn,
  getLegalMovesForDie,
  getLegalNextMoves,
  getLegalTurnSequences,
  getBackgammonResult,
  rollBackgammonDice,
  offerBackgammonDouble,
  respondToBackgammonDouble,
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

  it('iki zarı da kullanabilen en uzun hamle dizilerini üretir', () => {
    const state = createBackgammonState()
    state.dice = [1, 2]
    const sequences = getLegalTurnSequences(state)
    expect(sequences.length).toBeGreaterThan(0)
    expect(sequences.every((sequence) => sequence.length === 2)).toBe(true)
    expect(getLegalNextMoves(state).length).toBeGreaterThan(0)
  })

  it('zorunlu hamle dizisinin dışında kalan hamleyi reddeder', () => {
    const state = createBackgammonState()
    state.dice = [1, 2]
    const legal = getLegalNextMoves(state)
    expect(() => applyBackgammonMove(state, { from: 0, to: 1, die: 6 })).toThrow()
    expect(legal.every((move) => move.die === 1 || move.die === 2)).toBe(true)
  })

  it('yalnızca bir zar kullanılabiliyorsa yüksek zarı zorunlu tutar', () => {
    const state = createBackgammonState()
    state.points = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }))
    state.points[23] = { owner: 'white', count: 1 }
    state.borneOff.white = 14
    state.dice = [1, 2]
    const legal = getLegalNextMoves(state)
    expect(legal).toEqual([{ from: 23, to: 'off', die: 2 }])
    expect(() => applyBackgammonMove(state, { from: 23, to: 'off', die: 1 })).toThrow()
    expect(applyBackgammonMove(state, { from: 23, to: 'off', die: 2 }).winner).toBe('white')
  })

  it('rakip en az bir pul toplamışsa tek oyun puanı verir', () => {
    const state = createBackgammonState()
    state.winner = 'white'
    state.borneOff.black = 1
    expect(getBackgammonResult(state, 4)).toMatchObject({
      type: 'single', multiplier: 1, points: 4,
    })
  })

  it('rakip pul toplamadan ve kazananın iç sahasında pulu kalmadan bitirirse mars puanı verir', () => {
    const state = createBackgammonState()
    state.winner = 'white'
    state.points = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }))
    state.points[8] = { owner: 'black', count: 2 }
    expect(getBackgammonResult(state, 3)).toMatchObject({
      type: 'gammon', multiplier: 2, points: 6,
    })
  })

  it('rakibin pulu barda veya kazananın iç sahasındaysa katmerli mars verir', () => {
    const onBar = createBackgammonState()
    onBar.winner = 'white'
    onBar.bar.black = 1
    expect(getBackgammonResult(onBar, 2)).toMatchObject({
      type: 'backgammon', multiplier: 3, points: 6,
    })

    const inWinnerHome = createBackgammonState()
    inWinnerHome.winner = 'white'
    inWinnerHome.points[20] = { owner: 'black', count: 1 }
    expect(getBackgammonResult(inWinnerHome, 2)?.type).toBe('backgammon')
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

  it('iç sahadaki son pulu tam zarla toplar ve oyunu bitirir', () => {
    const state = createBackgammonState()
    state.points = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }))
    state.points[23] = { owner: 'white', count: 1 }
    state.borneOff.white = 14
    state.dice = [1]
    const next = applyBackgammonMove(state, { from: 23, to: 'off', die: 1 })
    expect(next.borneOff.white).toBe(15)
    expect(next.winner).toBe('white')
  })

  it('yüksek zarla pul toplamayı yalnızca daha uzakta pul yoksa kabul eder', () => {
    const state = createBackgammonState()
    state.points = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }))
    state.points[20] = { owner: 'white', count: 1 }
    state.points[21] = { owner: 'white', count: 1 }
    state.borneOff.white = 13
    state.dice = [6]
    expect(getLegalMovesForDie(state, 'white', 6)).toContainEqual({
      from: 20, to: 'off', die: 6,
    })

    state.points[19] = { owner: 'white', count: 1 }
    expect(getLegalMovesForDie(state, 'white', 6)).not.toContainEqual({
      from: 20, to: 'off', die: 6,
    })
  })

  it('kırık pul varken tahtadaki diğer pulları hareket ettirmeye izin vermez', () => {
    const state = createBackgammonState()
    state.points = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }))
    state.points[10] = { owner: 'white', count: 2 }
    state.bar.white = 1
    state.dice = [3, 4]
    const moves = getLegalNextMoves(state)
    expect(moves.length).toBeGreaterThan(0)
    expect(moves.every((move) => move.from === 'bar')).toBe(true)
  })

  it('katlama teklifi zar atmadan önce yapılır ve küp sahibi yeniden katlayabilir, rakip katlayamaz', () => {
    const state = createBackgammonState()
    expect(offerBackgammonDouble(state).pendingDoubleBy).toBe('white')
    expect(() => offerBackgammonDouble({ ...state, dice: [2] })).toThrow()
    expect(offerBackgammonDouble({ ...state, cube: { value: 2, owner: 'white' } }).pendingDoubleBy).toBe('white')
    expect(() => offerBackgammonDouble({ ...state, currentPlayer: 'black', cube: { value: 2, owner: 'white' } })).toThrow()
  })
  it('kabul edilen katlama küpü ikiye katlar ve sahipliği kabul edene verir', () => {
    const accepted = respondToBackgammonDouble(offerBackgammonDouble(createBackgammonState()), true)
    expect(accepted.cube).toEqual({ value: 2, owner: 'black' })
    expect(accepted.pendingDoubleBy).toBeNull()
    expect(accepted.currentPlayer).toBe('white')
  })
  it('reddedilen katlama teklif sahibine mevcut küp değeri kadar puan kazandırır', () => {
    const state = createBackgammonState()
    state.cube = { value: 4, owner: 'white' }
    state.currentPlayer = 'white'
    const declined = respondToBackgammonDouble(offerBackgammonDouble(state), false)
    expect(declined.winner).toBe('white')
    expect(declined.resigned).toBe(true)
    expect(getBackgammonResult(declined)).toMatchObject({ type: 'single', points: 4 })
  })
  it('küp sahibi yeniden katlayabilir, karşı taraf katlayamaz', () => {
    const accepted = respondToBackgammonDouble(offerBackgammonDouble(createBackgammonState()), true)
    expect(() => offerBackgammonDouble({ ...accepted, currentPlayer: 'white' })).toThrow()
    expect(offerBackgammonDouble({ ...accepted, currentPlayer: 'black' }).pendingDoubleBy).toBe('black')
  })

})
