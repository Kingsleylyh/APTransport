// DUMMY forecast (SPEC 7, decision 9): a lookup table plus adjustments, labelled "simulated" in the UI.
// Same inputs/outputs a real model would have, so a trained model can replace forecastRiders later.
import { history } from '../data'

export type ForecastInput = {
  dayOfWeek: number // 0=Mon..6=Sun
  slotTime: string // 'HH:mm' (start of window for peak slots)
  stopId: string
  routeId: string
  bookingsSoFar: number
  hoursUntilSlot: number
  fullSlotTapsSoFar: number
}

/** Typical demand from history (average of the last 5 same weekdays). 0 on weekends / unknown slots. */
export function typicalRiders(routeId: string, slotTime: string, dayOfWeek: number) {
  const weeks = history.slots[`${routeId}_${slotTime.replace(':', '')}`]
  if (!weeks || dayOfWeek > 4) return 0
  return weeks.reduce((n, w) => n + w[dayOfWeek], 0) / weeks.length
}

export function forecastRiders(i: ForecastInput): number {
  const base = typicalRiders(i.routeId, i.slotTime, i.dayOfWeek)
  // bookings arrive over the 24 h window; close to the slot, they say more than history does
  const bookingSignal = i.bookingsSoFar * (i.hoursUntilSlot > 6 ? 1.6 : 1.15)
  // each full-slot tap is a student who wanted this slot and maybe didn't get it
  return Math.max(0, Math.round(Math.max(base, bookingSignal) + 0.5 * i.fullSlotTapsSoFar))
}

export type Plan = { bus: number; van: number }
const BUS = 40, VAN = 12

/** Fewest vehicles with seats ≥ forecast × 1.1, buses first, then one van for a remainder ≤ 12. */
export function planFor(forecast: number): Plan {
  const need = Math.ceil(forecast * 1.1)
  let bus = Math.floor(need / BUS)
  const rest = need - bus * BUS
  let van = 0
  if (rest > VAN) bus++
  else if (rest > 0) van = 1
  return { bus, van }
}

const n = (k: number, what: string) => `${k} ${what}${k > 1 ? (what === 'bus' ? 'es' : 's') : ''}`

export function adviceText(plan: Plan, scheduled: Plan): string {
  const db = plan.bus - scheduled.bus, dv = plan.van - scheduled.van
  if (!db && !dv) return 'No change'
  if (db < 0 && dv > 0) return `Use ${n(dv, 'van')} instead of ${db === -1 ? 'the bus' : n(-db, 'bus')}`
  const parts = [
    db > 0 && `Add ${n(db, 'bus')}`, dv > 0 && `Add ${n(dv, 'van')}`,
    db < 0 && `Remove ${n(-db, 'bus')}`, dv < 0 && `Remove ${n(-dv, 'van')}`,
  ].filter(Boolean)
  return parts.join(', ')
}

export function vehicleAdvice(forecast: number, scheduled: Plan) {
  const plan = planFor(forecast)
  return { plan, text: adviceText(plan, scheduled) }
}
