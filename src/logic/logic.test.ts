import { describe, expect, it } from 'vitest'
import { deriveMissBan } from './missBan'
import { alternatives, bookBlock, seatsLeft, walkUpAllowed, type Booking, type Slot } from './slots'
import { DAY, HOUR, MIN, fmtTime, mytAt, mytDow } from './time'
import { tripState } from './vehicles'
import { forecastRiders, vehicleAdvice } from '../ai/forecast'

const T0 = mytAt('2026-12-07', '17:30') // a Monday
const slot = (id: string, hhmm: string, vehicleIds = ['B2'], end?: string): Slot =>
  ({ id, stopId: 'LRT', routeId: 'R2', start: mytAt('2026-12-07', hhmm), ...(end && { end: mytAt('2026-12-07', end) }), vehicleIds })
const bk = (slotId: string, status: Booking['status'] = 'active', uid = 'u', departAt = 0): Booking =>
  ({ id: Math.random().toString(36).slice(2), uid, slotId, status, createdAt: 0, departAt })

describe('time', () => {
  it('uses Malaysia time', () => {
    expect(fmtTime(T0)).toBe('5:30 pm')
    expect(mytDow(T0)).toBe(0)
  })
})

describe('deriveMissBan', () => {
  const miss = (t: number) => ({ status: 'active', departAt: t })
  it('ignores boarded, cancelled and future bookings', () => {
    const r = deriveMissBan([{ status: 'boarded', departAt: 1 }, { status: 'cancelled', departAt: 1 }, miss(T0 + HOUR)], T0)
    expect(r).toEqual({ missedAt: [], bannedUntil: undefined })
  })
  it('2 misses: no ban', () => {
    expect(deriveMissBan([miss(T0 - 2 * DAY), miss(T0 - DAY)], T0).bannedUntil).toBeUndefined()
  })
  it('3 misses within 7 days: banned 24 h from the 3rd', () => {
    const third = T0 - HOUR
    const r = deriveMissBan([miss(T0 - 5 * DAY), miss(T0 - 2 * DAY), miss(third)], T0)
    expect(r.missedAt).toHaveLength(3)
    expect(r.bannedUntil).toBe(third + DAY)
  })
  it('3 misses spread over more than 7 days: no ban', () => {
    expect(deriveMissBan([miss(T0 - 8 * DAY), miss(T0 - 2 * DAY), miss(T0 - HOUR)], T0).bannedUntil).toBeUndefined()
  })
  it('ban expires, and the count restarts after it', () => {
    const b = [miss(T0 - 3 * DAY), miss(T0 - 2.9 * DAY), miss(T0 - 2.8 * DAY), miss(T0 - HOUR)]
    expect(deriveMissBan(b, T0).bannedUntil).toBeUndefined() // ban ended ~1.8 days ago; 1 miss since
  })
})

describe('slots', () => {
  const s = slot('a', '17:30')
  const now = T0 - 2 * HOUR
  it('seats left and full', () => {
    const full = Array.from({ length: 40 }, () => bk('a'))
    expect(seatsLeft(s, [...full.slice(1), bk('a', 'cancelled')])).toBe(1)
    expect(bookBlock(s, now, full, [], undefined)).toBe('full')
  })
  it('booking window: opens 24 h before, closes 30 min before', () => {
    expect(bookBlock(s, T0 - DAY - MIN, [], [])).toBe('closed')
    expect(bookBlock(s, T0 - 29 * MIN, [], [])).toBe('closed')
    expect(bookBlock(s, T0 - 31 * MIN, [], [])).toBeNull()
  })
  it('one current booking per student, banned blocks', () => {
    expect(bookBlock(s, now, [], [bk('x', 'active', 'u', T0)])).toBe('hasBooking')
    expect(bookBlock(s, now, [], [bk('x', 'active', 'u', now - HOUR)])).toBeNull() // past (missed) booking doesn't block
    expect(bookBlock(s, now, [], [], now + HOUR)).toBe('banned')
  })
  it('alternatives: nearest earlier and later with seats', () => {
    const slots = [slot('e1', '17:00'), slot('e2', '17:15'), s, slot('l1', '18:00'), slot('l2', '18:30')]
    const fullE2 = Array.from({ length: 40 }, () => bk('e2'))
    expect(alternatives(s, slots, fullE2, now).map((x) => x.id)).toEqual(['e1', 'l1'])
  })
})

describe('walkUpAllowed', () => {
  const base = { departAt: T0, seatsPlanned: 40, vehicleSeats: 40 }
  it('before the last 2 min, only seats no booking holds', () => {
    expect(walkUpAllowed({ ...base, now: T0 - 5 * MIN, boardedInSlot: 30, unscannedBookings: 10, vehicleBoarded: 30 })).toBe(false)
    expect(walkUpAllowed({ ...base, now: T0 - 5 * MIN, boardedInSlot: 30, unscannedBookings: 9, vehicleBoarded: 30 })).toBe(true)
  })
  it('last 2 min: any free seat', () => {
    expect(walkUpAllowed({ ...base, now: T0 - MIN, boardedInSlot: 30, unscannedBookings: 10, vehicleBoarded: 30 })).toBe(true)
    expect(walkUpAllowed({ ...base, now: T0 - MIN, boardedInSlot: 40, unscannedBookings: 0, vehicleBoarded: 40 })).toBe(false)
  })
})

describe('vehicles', () => {
  const s = slot('a', '17:30')
  it('waits, drives, arrives', () => {
    expect(tripState(s, 'B2', T0 - MIN, null).status).toBe('waiting')
    const mid = tripState(s, 'B2', T0 + 3 * MIN, null)
    expect(mid.status).toBe('enroute')
    expect(mid.km).toBeCloseTo(1.25, 1) // 25 km/h × 3 min
    expect(tripState(s, 'B2', T0 + 30 * MIN, null).status).toBe('arrived')
  })
  it('slow-down makes the ETA go up', () => {
    const slow = { from: T0, to: T0 + HOUR }
    const t = T0 + 7 * MIN
    expect(tripState(s, 'B2', t, slow).etaMin).toBeGreaterThan(tripState(s, 'B2', t, null).etaMin + 2)
  })
})

describe('forecast + advice (SPEC 7 examples)', () => {
  it('add a van / van instead of bus / no change', () => {
    expect(vehicleAdvice(46, { bus: 1, van: 0 }).text).toBe('Add 1 van')
    expect(vehicleAdvice(9, { bus: 1, van: 0 }).text).toBe('Use 1 van instead of the bus')
    expect(vehicleAdvice(31, { bus: 1, van: 0 }).text).toBe('No change')
    expect(vehicleAdvice(80, { bus: 1, van: 0 }).text).toBe('Add 1 bus, Add 1 van') // need 88 = 2 buses + van
  })
  it('forecast: history lookup + adjustments, 0 on weekends', () => {
    const i = { dayOfWeek: 0, slotTime: '17:30', stopId: 'LRT', routeId: 'R2', bookingsSoFar: 0, hoursUntilSlot: 20, fullSlotTapsSoFar: 0 }
    const base = forecastRiders(i)
    expect(base).toBeGreaterThan(40)
    expect(forecastRiders({ ...i, fullSlotTapsSoFar: 10 })).toBe(base + 5)
    expect(forecastRiders({ ...i, dayOfWeek: 5 })).toBe(0)
  })
})
