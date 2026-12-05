// Office "Reset demo data" (SPEC 8.3). Runs in the office's browser; rules let only office write these.
import { collection, doc, getDocs, query, where, writeBatch, type DocumentReference } from 'firebase/firestore'
import { db } from '../firebase'
import { history, routeById, timetable } from '../data'
import { typicalRiders } from '../ai/forecast'
import { slotDeparture, type SlotReason, type Slot } from './slots'
import { DAY, HOUR, MIN, mytAt, mytDate, mytDow } from './time'

type Op = [DocumentReference, object | null] // null = delete

async function commit(ops: Op[]) {
  for (let i = 0; i < ops.length; i += 450) {
    const b = writeBatch(db)
    for (const [ref, data] of ops.slice(i, i + 450)) {
      if (data) b.set(ref, data)
      else b.delete(ref)
    }
    await b.commit()
  }
}

const hhmmOf = (min: number) => `${String((min / 60) | 0).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const toMin = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3)
export const slotId = (date: string, routeId: string, hhmm: string) =>
  `${date}_${routeId}_${routeById(routeId).from}_${hhmm.replace(':', '')}`

/** Every slot of one day from the timetable: 15-min peak windows, then off-peak departures. */
export function buildSlots(date: string): Slot[] {
  const { from, to, minutes } = timetable.peakWindows
  return Object.entries(timetable.routes).flatMap(([routeId, r]) => {
    const base = { stopId: routeById(routeId).from, routeId, vehicleIds: r.vehicleIds }
    const peak = []
    for (let m = toMin(from); m < toMin(to); m += minutes) {
      const start = mytAt(date, hhmmOf(m))
      peak.push({ id: slotId(date, routeId, hhmmOf(m)), ...base, start, end: start + minutes * MIN })
    }
    return [...peak, ...r.departures.map((t) => ({ id: slotId(date, routeId, t), ...base, start: mytAt(date, t) }))]
  })
}

/** Next weekday (Malaysia time) on or after ms. Weekends have no service. */
export function demoDate(ms: number) {
  while (mytDow(ms) > 4) ms += DAY
  return mytDate(ms)
}

let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const pickReason = (): SlotReason | undefined => {
  const r = rand()
  return r < 0.6 ? 'classEnds' : r < 0.75 ? 'late' : r < 0.9 ? 'onlyTime' : r < 0.95 ? 'other' : undefined
}

export async function resetDemo(realNow = Date.now()) {
  seed = 7
  // 1. wipe demo data (keeps the real accounts' users docs)
  const wipe: Op[] = []
  for (const c of ['slots', 'bookings', 'boardings', 'trips', 'fullSlotTaps', 'adviceApprovals'])
    (await getDocs(collection(db, c))).forEach((d) => wipe.push([d.ref, null]))
  ;(await getDocs(collection(db, 'users'))).forEach((d) => d.id.startsWith('demo_') && wipe.push([d.ref, null]))
  await commit(wipe)

  const date = demoDate(realNow)
  const ops: Op[] = []
  const slots = buildSlots(date)
  for (const s of slots) ops.push([doc(db, 'slots', s.id), s])

  // 2. demo students
  const students = Array.from({ length: 60 }, (_, i) => `demo_s${String(i + 1).padStart(2, '0')}`)
  students.forEach((id, i) => ops.push([doc(db, 'users', id), { name: `Demo student ${i + 1}`, role: 'student', studentId: `TP9${String(i + 1).padStart(5, '0')}` }]))

  // 3. today's bookings: afternoon slots about half booked, 5:30 pm LRT → APU full
  let next = 0
  const book = (s: Slot, n: number) => {
    for (let i = 0; i < n; i++)
      ops.push([doc(collection(db, 'bookings')), {
        uid: students[next++ % students.length], slotId: s.id, status: 'active',
        createdAt: s.start - (2 + rand() * 20) * HOUR, departAt: slotDeparture(s),
      }])
  }
  const dow = mytDow(mytAt(date, '12:00'))
  for (const s of slots) {
    const hhmm = new Date(s.start + 8 * HOUR).toISOString().slice(11, 16)
    if (s.id === slotId(date, 'R2', '17:30')) book(s, 40)
    else if (hhmm >= '15:00') book(s, Math.min(35, Math.round(typicalRiders(s.routeId, hhmm, dow) * 0.5)))
  }

  // 4. real student accounts: 2 misses in the last days → one more miss today means a 24 h ban
  const real = await getDocs(query(collection(db, 'users'), where('role', '==', 'student')))
  const prevWeekdays = [1, 2, 3, 4, 5, 6].map((k) => mytAt(date, '12:00') - k * DAY).filter((t) => mytDow(t) <= 4).slice(0, 2)
  real.forEach((u) => {
    if (u.id.startsWith('demo_')) return
    for (const d of prevWeekdays) {
      const s = buildSlots(mytDate(d)).find((x) => x.id.endsWith('_0900'))!
      ops.push([doc(collection(db, 'bookings')), { uid: u.id, slotId: s.id, status: 'active', createdAt: s.start - DAY / 2, departAt: slotDeparture(s) }])
    }
  })

  // 5. full-slot taps for the last 4 weeks, from history: demand above 1 bus = students who found the slot full
  const monday = mytAt(date, '12:00') - dow * DAY
  for (const [key, weeks] of Object.entries(history.slots)) {
    const [routeId, t] = key.split('_')
    const hhmm = `${t.slice(0, 2)}:${t.slice(2)}`
    weeks.slice(1).forEach((days, w) => days.forEach((demand, d) => {
      const unmet = demand - 40
      if (unmet <= 0) return
      const day = mytDate(monday - (4 - w) * 7 * DAY + d * DAY)
      const id = slotId(day, routeId, hhmm)
      const at = mytAt(day, hhmm) - (1 + rand() * 5) * HOUR
      const alt = slotId(day, routeId, hhmmOf(toMin(hhmm) - 15))
      const n = unmet + Math.round(unmet * 0.4) // 40% of tappers found an alternative
      for (let i = 0; i < n; i++) {
        const reason = pickReason()
        ops.push([doc(collection(db, 'fullSlotTaps')), {
          uid: students[i % students.length], slotId: id, at,
          ...(reason && { reason }), ...(reason === 'other' && { otherText: 'Club activity' }),
          ...(i >= unmet && { bookedSlotId: alt }),
        }])
      }
    }))
  }

  // 6. sim clock: 7:00 am on the demo day, ×30
  ops.push([doc(db, 'simClock', 'current'), { realStartMs: Date.now(), simStartMs: mytAt(date, '07:00'), speed: 30, paused: false, slowdown: null }])
  await commit(ops)
  return { date, slots: slots.length, docs: ops.length }
}
