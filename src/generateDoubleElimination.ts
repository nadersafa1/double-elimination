import {
  DoubleEliminationOptions,
  Participant,
  TournamentMatch,
} from './types.js'
import { generateSeedPairs } from './bracketUtils.js'
import { planBracket } from './planBracket.js'
import { assertUniqueIds } from './participants.js'
import { createWinnersBracket } from './createWinnersBracket.js'
import { createLosersBracket } from './createLosersBracket.js'
import { createGrandFinal } from './createGrandFinal.js'
import { wireLoserRouting } from './wireLoserRouting.js'
import { resolveByes } from './resolveByes.js'
import { createPlacementMatches } from './createPlacementMatches.js'

/**
 * Generates a double elimination tournament: every match, already wired
 * together, so a loss only eliminates a player the second time.
 *
 * Matches are returned winners bracket first, then losers bracket, then grand
 * final, then placement matches, each ordered by round and then by position.
 */
export const generateDoubleElimination = (
  options: DoubleEliminationOptions
): TournamentMatch[] => {
  const {
    eventId,
    participants,
    bracketSize,
    winnersRounds,
    losersRounds,
    startFromWbRound,
    grandFinal,
  } = planBracket(options)

  const { idFactory, fifthPlaceMatch = false, seventhPlaceMatch = false } =
    options
  if (
    typeof fifthPlaceMatch !== 'boolean' ||
    typeof seventhPlaceMatch !== 'boolean'
  ) {
    throw new Error('fifthPlaceMatch and seventhPlaceMatch must be booleans')
  }

  const winnersMatches = createWinnersBracket(
    eventId,
    bracketSize,
    winnersRounds,
    idFactory
  )

  const losersMatches =
    losersRounds > 0
      ? createLosersBracket(
          eventId,
          bracketSize,
          losersRounds,
          startFromWbRound,
          idFactory
        )
      : []

  if (losersMatches.length > 0) {
    wireLoserRouting(
      winnersMatches,
      losersMatches,
      winnersRounds,
      startFromWbRound,
      grandFinal !== 'none'
    )
  }

  const grandFinalMatches = createGrandFinal(eventId, grandFinal, idFactory)
  if (grandFinalMatches.length > 0) {
    wireGrandFinal(winnersMatches, losersMatches, grandFinalMatches[0])
  }

  const placementMatches = createPlacementMatches(
    eventId,
    losersMatches,
    [...(fifthPlaceMatch ? [5] : []), ...(seventhPlaceMatch ? [7] : [])],
    idFactory
  )

  placeParticipants(winnersMatches, participants, bracketSize)

  const allMatches = [
    ...winnersMatches,
    ...losersMatches,
    ...grandFinalMatches,
    ...placementMatches,
  ]
  assertUniqueIds(allMatches)

  resolveByes(allMatches)

  return dropUncontestedPlacements(allMatches)
}

/**
 * Byes can leave a placement match with fewer than two players able to reach
 * it (with 6 players nobody finishes 7th), so it is dropped, along with any
 * link into it, and the remaining placement matches are renumbered.
 */
const dropUncontestedPlacements = (
  matches: TournamentMatch[]
): TournamentMatch[] => {
  const feedersOf = (id: string) => matches.filter((m) => m.loserTo === id)
  const dropped = new Set(
    matches
      .filter((m) => m.bracketType === 'placement' && feedersOf(m.id).length < 2)
      .map((m) => m.id)
  )
  if (dropped.size === 0) return matches

  for (const match of matches) {
    if (match.loserTo && dropped.has(match.loserTo)) {
      match.loserTo = null
      match.loserToSlot = null
    }
  }

  const kept = matches.filter((m) => !dropped.has(m.id))
  kept
    .filter((m) => m.bracketType === 'placement')
    .forEach((match, index) => {
      match.bracketPosition = index
      match.matchNumber = index + 1
    })
  return kept
}

/** Sends both bracket winners into the grand final. */
const wireGrandFinal = (
  winnersMatches: TournamentMatch[],
  losersMatches: TournamentMatch[],
  grandFinalMatch: TournamentMatch
): void => {
  const lastOf = (matches: TournamentMatch[]): TournamentMatch | undefined =>
    matches.reduce<TournamentMatch | undefined>(
      (latest, match) =>
        !latest || match.round > latest.round ? match : latest,
      undefined
    )

  const winnersFinal = lastOf(winnersMatches)
  if (winnersFinal) {
    winnersFinal.winnerTo = grandFinalMatch.id
    winnersFinal.winnerToSlot = 1
  }

  const losersFinal = lastOf(losersMatches)
  if (losersFinal) {
    losersFinal.winnerTo = grandFinalMatch.id
    losersFinal.winnerToSlot = 2
  }
}

const placeParticipants = (
  matches: TournamentMatch[],
  participants: Participant[],
  bracketSize: number
): void => {
  const round1 = matches.filter((match) => match.round === 1)
  const seedMap = new Map(
    participants.map((participant) => [
      participant.seed,
      participant.registrationId,
    ])
  )

  generateSeedPairs(bracketSize).forEach(([seed1, seed2], index) => {
    const match = round1[index]
    if (!match) return
    match.registration1Id = seedMap.get(seed1) ?? null
    match.registration2Id = seedMap.get(seed2) ?? null
  })
}
