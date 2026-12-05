import { routeById, type Route } from '../data'
import type { SimClock } from './simClock'
import { slotDeparture, type Slot } from './slots'
import { HOUR, MIN } from './time'

const CRUISE_KMH = 25
const SLOW_FACTOR = 0.3
const STEP_MS = 10_000 // integrate positions in 10 sim-second steps

const cumKm = new Map<string, number[]>()
function cumulative(r: Route) {
  let c = cumKm.get(r.id)
  if (!c) {
    c = [0]
    for (let i = 1; i < r.path.length; i++) {
      const [a, b] = r.path[i - 1], [p, q] = r.path[i]
      const x = ((q - b) * Math.PI / 180) * Math.cos(((a + p) / 2) * Math.PI / 180)
      const y = (p - a) * Math.PI / 180
      c.push(c[i - 1] + 6371 * Math.hypot(x, y))
    }
    cumKm.set(r.id, c)
  }
  return c
}
export const routeKm = (r: Route) => cumulative(r).at(-1)!

type Slowdown = SimClock['slowdown']

function speedKmh(r: Route, km: number, t: number, slow: Slowdown) {
  const s = r.slowStretchKm
  const slowed = slow && s && t >= slow.from && t < slow.to && km >= s[0] && km < s[1]
  return slowed ? CRUISE_KMH * SLOW_FACTOR : CRUISE_KMH
}

/** km travelled along the route at sim time t by a vehicle that departed at departAt. */
export function kmAt(r: Route, departAt: number, t: number, slow: Slowdown) {
  const total = routeKm(r)
  let km = 0
  for (let s = departAt; s < t && km < total; s += STEP_MS)
    km += (speedKmh(r, km, s, slow) * Math.min(STEP_MS, t - s)) / HOUR
  return Math.min(km, total)
}

export function pointAt(r: Route, km: number): [number, number] {
  const c = cumulative(r)
  const i = Math.max(1, c.findIndex((d) => d >= km))
  const f = c[i] === c[i - 1] ? 0 : (km - c[i - 1]) / (c[i] - c[i - 1])
  const [a, b] = r.path[i - 1], [p, q] = r.path[i]
  return [a + (p - a) * f, b + (q - b) * f]
}

export type TripState = {
  slotId: string; vehicleId: string; routeId: string; departAt: number
  status: 'waiting' | 'enroute' | 'arrived'
  km: number; latlng: [number, number]
  /** minutes to the route's end stop (only meaningful while enroute) */
  etaMin: number
}

/** SPEC 6: ETA from the vehicle's own speed over the last 5 sim-minutes (20 km/h if it just started). */
export function tripState(slot: Slot, vehicleId: string, t: number, slow: Slowdown): TripState {
  const r = routeById(slot.routeId)
  const departAt = slotDeparture(slot)
  const total = routeKm(r)
  const km = kmAt(r, departAt, t, slow)
  const status = t < departAt ? 'waiting' : km >= total ? 'arrived' : 'enroute'
  const avgKmh = t - departAt >= 5 * MIN ? (km - kmAt(r, departAt, t - 5 * MIN, slow)) / (5 / 60) : 20
  // dwell term (1 min × stops before it) is 0: each route has only its start and end stop
  const etaMin = ((total - km) / Math.max(avgKmh, 1)) * 60
  return { slotId: slot.id, vehicleId, routeId: r.id, departAt, status, km, latlng: pointAt(r, km), etaMin }
}

/** All vehicle trips of the given slots at sim time t. */
export const tripStates = (slots: Slot[], t: number, slow: Slowdown) =>
  slots.flatMap((s) => s.vehicleIds.map((v) => tripState(s, v, t, slow)))

export const fmtEta = (min: number) => (min < 1 ? 'Arriving' : `${Math.round(min)} min`)
