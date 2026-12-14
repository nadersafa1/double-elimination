import { IdFactory, TournamentMatch } from './types.js'
import { createMatch } from './participants.js'

/**
 * Creates the optional 5th and 7th place matches and routes losers into them.
 *
 * Losers bracket rounds come in pairs of equal size, so the last two rounds of
 * two matches always exist together: losing in the later one leaves a player
 * tied 5th, losing in the earlier one tied 7th.
 */
export const createPlacementMatches = (
  eventId: string,
  losersMatches: TournamentMatch[],
  places: number[],
  idFactory: IdFactory
): TournamentMatch[] => {
  if (places.length === 0) return []

  const twoMatchRounds = [
    ...new Set(losersMatches.map((match) => match.round)),
  ].filter(
    (round) => losersMatches.filter((m) => m.round === round).length === 2
  )
  const [seventhRound, fifthRound] = twoMatchRounds.slice(-2)

  if (fifthRound === undefined) {
    throw new Error(
      'fifthPlaceMatch and seventhPlaceMatch need at least 5 participants and losersStartRoundsBeforeFinal of at least 2'
    )
  }

  return places.map((place, bracketPosition) => {
    const match = createMatch(
      { eventId, round: 1, bracketPosition, bracketType: 'placement' },
      idFactory
    )
    match.place = place

    const sourceRound = place === 5 ? fifthRound : seventhRound
    for (const source of losersMatches) {
      if (source.round !== sourceRound) continue
      source.loserTo = match.id
      source.loserToSlot = source.bracketPosition + 1
    }
    return match
  })
}
