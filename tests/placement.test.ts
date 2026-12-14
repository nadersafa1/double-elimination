import { describe, it, expect } from 'vitest'
import { generateDoubleElimination } from '../src'
import {
  chalk,
  createIdFactory,
  createParticipants,
  seededPicker,
  simulate,
} from './helpers'

const generate = (count: number, overrides = {}) =>
  generateDoubleElimination({
    eventId: 'event-1',
    participants: createParticipants(count),
    idFactory: createIdFactory(),
    fifthPlaceMatch: true,
    seventhPlaceMatch: true,
    ...overrides,
  })

const placementPlayers = (count: number, overrides = {}) => {
  const { played } = simulate(generate(count, overrides), chalk)
  const playersOf = (place: number) => {
    const result = played.find((p) => p.match.place === place)!
    return [result.winner, result.loser]
  }
  return { fifth: playersOf(5), seventh: playersOf(7) }
}

describe('5th and 7th place matches', () => {
  it('are left out by default', () => {
    const matches = generateDoubleElimination({
      eventId: 'event-1',
      participants: createParticipants(8),
      idFactory: createIdFactory(),
    })
    expect(matches.some((m) => m.bracketType === 'placement')).toBe(false)
  })

  it('each one is optional', () => {
    const fifthOnly = generate(8, { seventhPlaceMatch: false }).filter(
      (m) => m.bracketType === 'placement'
    )
    expect(fifthOnly.map((m) => m.place)).toEqual([5])
  })

  it.each([
    ['no grand final', {}],
    ['a grand final', { grandFinal: 'reset' }],
  ])('are played by the players tied 5th and 7th with %s', (_, overrides) => {
    expect(placementPlayers(8, overrides)).toEqual({
      fifth: ['player-5', 'player-6'],
      seventh: ['player-7', 'player-8'],
    })
    expect(placementPlayers(16, overrides)).toEqual({
      fifth: ['player-5', 'player-6'],
      seventh: ['player-7', 'player-8'],
    })
  })

  it('work with a delayed losers bracket', () => {
    expect(
      placementPlayers(16, { losersStartRoundsBeforeFinal: 2 })
    ).toEqual({
      fifth: ['player-5', 'player-6'],
      seventh: ['player-7', 'player-8'],
    })
  })

  it.each([5, 6, 7, 9, 13, 23, 33])(
    'never stall with byes (%i participants)',
    (count) => {
      for (const seed of [1, 7, 99]) {
        const { stalled } = simulate(generate(count), seededPicker(seed))
        expect(stalled).toEqual([])
      }
    }
  )

  it.each([
    [5, []],
    [6, [5]],
    [7, [5]],
    [8, [5, 7]],
  ])('are left out when byes leave nobody to play (%i participants)', (count, places) => {
    const matches = generate(count)
    const placements = matches.filter((m) => m.bracketType === 'placement')
    expect(placements.map((m) => m.place)).toEqual(places)
    expect(placements.map((m) => m.bracketPosition)).toEqual(
      places.map((_, i) => i)
    )
    const ids = new Set(matches.map((m) => m.id))
    for (const m of matches) if (m.loserTo) expect(ids.has(m.loserTo)).toBe(true)
  })

  it('need two losers bracket rounds of two matches', () => {
    expect(() => generate(4)).toThrow('at least 5 participants')
    expect(() =>
      generate(16, { losersStartRoundsBeforeFinal: 1 })
    ).toThrow('losersStartRoundsBeforeFinal of at least 2')
  })
})
