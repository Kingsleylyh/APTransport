import { DAY } from './time'

type B = { status: string; departAt: number }

/**
 * Misses and bans are derived, never stored (SPEC decision 7).
 * A booking is missed if it was never boarded or cancelled and its slot departed before simNow.
 * 3 misses within 7 days → banned from the 3rd miss until +24 h; counting restarts after the ban.
 * (Boarding sets status 'boarded' in the same transaction that writes the boarding, so status is enough.)
 */
export function deriveMissBan(bookings: B[], simNow: number): { missedAt: number[]; bannedUntil?: number } {
  const missedAt = bookings
    .filter((b) => b.status === 'active' && b.departAt < simNow)
    .map((b) => b.departAt)
    .sort((a, b) => a - b)
  let bannedUntil: number | undefined
  let recent: number[] = []
  for (const t of missedAt) {
    if (bannedUntil !== undefined && t < bannedUntil) continue // misses during a ban don't count toward the next
    recent = recent.filter((x) => x > t - 7 * DAY)
    recent.push(t)
    if (recent.length >= 3) {
      bannedUntil = t + DAY
      recent = []
    }
  }
  return { missedAt, bannedUntil: bannedUntil !== undefined && bannedUntil > simNow ? bannedUntil : undefined }
}
