import { collection, doc, getDocs, query, runTransaction, where, type Transaction } from 'firebase/firestore'
import { db } from '../firebase'
import { vehicleById } from '../data'
import { inBoardingWindow, seatsPlanned, slotDeparture, walkUpAllowed, type Booking, type Slot } from './slots'

export type ScanResult =
  | { kind: 'boarded'; studentId: string; walkUp: boolean }
  | { kind: 'wrongSlot'; slotId: string }
  | { kind: 'alreadyBoarded' }
  | { kind: 'busFull' }
  | { kind: 'notBooked' }
  | { kind: 'notBoardingNow' }

const tripRef = (slotId: string, vehicleId: string) => doc(db, 'trips', `${slotId}_${vehicleId}`)

async function tripCount(tx: Transaction, slotId: string, vehicleId: string) {
  const t = await tx.get(tripRef(slotId, vehicleId))
  return t.exists() ? (t.data().boardedCount as number) : 0
}

/** Boarding scan of a ticket QR (booking ID), all checks and writes in one transaction (SPEC 5). */
export async function boardBooked(bookingId: string, slot: Slot, vehicleId: string, now: number): Promise<ScanResult> {
  if (!/^[A-Za-z0-9]{1,40}$/.test(bookingId)) return { kind: 'notBooked' } // not one of our QR codes
  if (!inBoardingWindow(slot, now)) return { kind: 'notBoardingNow' }
  return runTransaction(db, async (tx): Promise<ScanResult> => {
    const ref = doc(db, 'bookings', bookingId)
    const snap = await tx.get(ref)
    if (!snap.exists()) return { kind: 'notBooked' }
    const b = snap.data() as Booking
    if (b.status === 'boarded') return { kind: 'alreadyBoarded' }
    if (b.status !== 'active') return { kind: 'notBooked' }
    if (b.slotId !== slot.id) return { kind: 'wrongSlot', slotId: b.slotId }
    const count = await tripCount(tx, slot.id, vehicleId)
    if (count >= vehicleById(vehicleId).seats) return { kind: 'busFull' }
    const user = await tx.get(doc(db, 'users', b.uid))
    const studentId = (user.data()?.studentId as string) ?? ''
    tx.update(ref, { status: 'boarded' })
    tx.set(doc(collection(db, 'boardings')), { vehicleId, slotId: slot.id, uid: b.uid, studentId, kind: 'booked', at: now })
    tx.set(tripRef(slot.id, vehicleId), { boardedCount: count + 1 })
    return { kind: 'boarded', studentId, walkUp: false }
  })
}

/** Walk-up scan of a student ID (QR or typed), into spare seats only (SPEC decision 15). */
export async function boardWalkUp(rawStudentId: string, slot: Slot, vehicleId: string, now: number): Promise<ScanResult> {
  const studentId = rawStudentId.trim().toUpperCase()
  if (!studentId) return { kind: 'notBooked' }
  if (!inBoardingWindow(slot, now)) return { kind: 'notBoardingNow' }

  // Queries can't run inside a web transaction; slot totals may be a moment stale, the vehicle count is not.
  const [bookings, boardings, users] = await Promise.all([
    getDocs(query(collection(db, 'bookings'), where('slotId', '==', slot.id))),
    getDocs(query(collection(db, 'boardings'), where('slotId', '==', slot.id))),
    getDocs(query(collection(db, 'users'), where('studentId', '==', studentId))),
  ])
  if (boardings.docs.some((d) => d.data().studentId === studentId)) return { kind: 'alreadyBoarded' }
  const uid = users.docs[0]?.id
  // a student with a booking who scanned their ID card: board the booking instead
  const own = bookings.docs.find((d) => d.data().uid === uid && d.data().status === 'active')
  if (uid && own) return boardBooked(own.id, slot, vehicleId, now)

  const unscannedBookings = bookings.docs.filter((d) => d.data().status === 'active').length
  return runTransaction(db, async (tx): Promise<ScanResult> => {
    const count = await tripCount(tx, slot.id, vehicleId)
    const ok = walkUpAllowed({
      now, departAt: slotDeparture(slot), seatsPlanned: seatsPlanned(slot), boardedInSlot: boardings.size,
      unscannedBookings, vehicleSeats: vehicleById(vehicleId).seats, vehicleBoarded: count,
    })
    if (!ok) return { kind: 'busFull' }
    tx.set(doc(collection(db, 'boardings')), { vehicleId, slotId: slot.id, ...(uid && { uid }), studentId, kind: 'walkUp', at: now })
    tx.set(tripRef(slot.id, vehicleId), { boardedCount: count + 1 })
    return { kind: 'boarded', studentId, walkUp: true }
  })
}
