import { vehicleById } from '../data'
import { DAY, MIN, fmtTime } from './time'

// end: peak windows only. Omit it for off-peak, never store null: the rules read end ?? start.
export type Slot = { id: string; stopId: string; routeId: string; start: number; end?: number; vehicleIds: string[] }
export type BookingStatus = 'active' | 'cancelled' | 'boarded'
export type Booking = { id: string; uid: string; slotId: string; status: BookingStatus; createdAt: number; departAt: number }

/** When the last vehicle of the slot leaves: start (off-peak) or end of the window (peak). */
export const slotDeparture = (s: Slot) => s.end ?? s.start
export const bookingOpens = (s: Slot) => s.start - DAY
export const bookingCloses = (s: Slot) => s.start - 30 * MIN
export const isBookingOpen = (s: Slot, now: number) => bookingOpens(s) <= now && now <= bookingCloses(s)
export const seatsPlanned = (s: Slot) => s.vehicleIds.reduce((n, id) => n + vehicleById(id).seats, 0)

/** Bookings holding a seat in the slot (active or boarded). */
export const seatsTaken = (slotId: string, bookings: Booking[]) =>
  bookings.filter((b) => b.slotId === slotId && b.status !== 'cancelled').length

export const seatsLeft = (s: Slot, bookings: Booking[]) => Math.max(0, seatsPlanned(s) - seatsTaken(s.id, bookings))

/** The student's booking that still matters: active and its slot hasn't departed. */
export const currentBooking = (mine: Booking[], now: number) =>
  mine.find((b) => b.status === 'active' && b.departAt > now)

export type BookBlock = 'closed' | 'full' | 'banned' | 'hasBooking' | null
export function bookBlock(s: Slot, now: number, allBookings: Booking[], mine: Booking[], bannedUntil?: number): BookBlock {
  if (!isBookingOpen(s, now)) return 'closed'
  if (bannedUntil && bannedUntil > now) return 'banned'
  if (currentBooking(mine, now)) return 'hasBooking'
  if (seatsLeft(s, allBookings) === 0) return 'full'
  return null
}

/** Nearest earlier and later slot on the same route with free seats and booking open. */
export function alternatives(s: Slot, slots: Slot[], bookings: Booking[], now: number) {
  const ok = slots
    .filter((o) => o.id !== s.id && o.routeId === s.routeId && isBookingOpen(o, now) && seatsLeft(o, bookings) > 0)
    .sort((a, b) => a.start - b.start)
  const earlier = ok.filter((o) => o.start < s.start).at(-1)
  const later = ok.find((o) => o.start > s.start)
  return [earlier, later].filter((o): o is Slot => !!o)
}

/** Scans are accepted from 10 min before the slot departure until the vehicle departs. */
export const inBoardingWindow = (s: Slot, now: number) => slotDeparture(s) - 10 * MIN <= now && now <= slotDeparture(s)

/**
 * Walk-up seat rule (SPEC decision 15, Option B). Before the last 2 min, walk-ups only get seats no booking holds;
 * in the last 2 min any free seat on the vehicle is open.
 */
export function walkUpAllowed(p: {
  now: number; departAt: number; seatsPlanned: number; boardedInSlot: number; unscannedBookings: number
  vehicleSeats: number; vehicleBoarded: number
}) {
  if (p.vehicleBoarded >= p.vehicleSeats) return false
  if (p.now >= p.departAt - 2 * MIN) return true
  return p.seatsPlanned - p.boardedInSlot - p.unscannedBookings > 0
}

export const SLOT_REASONS = {
  classEnds: 'Class ends just before',
  late: 'Running late',
  onlyTime: 'Only time that fits my day',
  other: 'Other',
} as const
export type SlotReason = keyof typeof SLOT_REASONS

/** "5:30 pm" off-peak, "7:30–7:45 am" for a peak window */
export const slotLabel = (s: Slot) => (s.end ? `${fmtTime(s.start).replace(/ [ap]m$/, '')}–${fmtTime(s.end)}` : fmtTime(s.start))
