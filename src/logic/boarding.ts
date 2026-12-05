import { collection, doc, runTransaction, type Transaction } from 'firebase/firestore'
import { db } from '../firebase'
import { vehicleById } from '../data'
import { inBoardingWindow, type Booking, type Slot } from './slots'

export type ScanResult =
  | { kind: 'boarded'; studentId: string }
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
    tx.set(doc(collection(db, 'boardings')), { vehicleId, slotId: slot.id, uid: b.uid, studentId, at: now })
    tx.set(tripRef(slot.id, vehicleId), { boardedCount: count + 1 })
    return { kind: 'boarded', studentId }
  })
}
