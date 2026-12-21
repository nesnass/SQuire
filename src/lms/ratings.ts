import { lmsCommand, lmsQuery } from './client'

// LMS keeps a track's rating as 0–100 in tracks_persistent (tag `R`); only a plugin can set it.
// Ratings Light stores multiples of 10, so 20 per star with optional half stars.
export const STARS = 5
const PER_STAR = 100 / STARS

interface CanResponse {
  _can?: number
}

export async function hasRatingsLight(): Promise<boolean> {
  const res = await lmsQuery<CanResponse>('', ['can', 'ratingslight', 'setratingpercent', '?'])
  return res._can === 1
}

// Needs a player: Ratings Light refuses the command without one
export async function setRating(playerId: string, trackId: number, percent: number): Promise<void> {
  await lmsCommand(playerId, ['ratingslight', 'setratingpercent', trackId, percent])
}

// In half-star steps, as LMS may hold values set elsewhere that aren't on Ratings Light's grid
export function starsFromPercent(percent: number | string | undefined): number {
  const n = Number(percent)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.min(STARS, Math.round(n / (PER_STAR / 2)) / 2)
}

export function percentFromStars(stars: number): number {
  return Math.round(Math.max(0, Math.min(STARS, stars)) * PER_STAR)
}

// Tapping the star that is already the rating clears it, as there is no other way back to unrated
export function nextRating(current: number, tapped: number): number {
  return current === tapped ? 0 : tapped
}
