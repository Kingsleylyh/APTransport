import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from './firebase'
import { useSimClock, type SimClock } from './logic/simClock'
import type { Booking, Slot } from './logic/slots'

export type Role = 'student' | 'scanner' | 'office'
export type Me = { uid: string; name: string; role: Role; studentId?: string }
export type Boarding = { id: string; vehicleId: string; slotId: string; uid?: string; studentId: string; kind: 'booked' | 'walkUp'; at: number }
export type Tap = { id: string; uid: string; slotId: string; at: number; reason?: string; otherText?: string; bookedSlotId?: string }
export type Approval = { id: string; status: 'prepared' | 'approved'; plan: { bus: number; van: number }; at: number }

/** Live rows of a whole collection. Demo-sized data, so whole collections are fine. */
export function useCol<T>(name: string) {
  const [rows, setRows] = useState<T[]>([])
  useEffect(() => onSnapshot(
    collection(db, name),
    (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }) as T)),
    (e) => console.error(`read ${name}:`, e),
  ), [name])
  return rows
}

type Live = {
  me: Me; clock: SimClock | null; now: number
  slots: Slot[]; bookings: Booking[]; boardings: Boarding[]; taps: Tap[]; approvals: Approval[]
}
const Ctx = createContext<Live | null>(null)
export const useLive = () => useContext(Ctx)!

export function LiveProvider({ me, children }: { me: Me; children: ReactNode }) {
  const { clock, simNow } = useSimClock()
  const slots = [...useCol<Slot>('slots')].sort((a, b) => a.start - b.start || a.routeId.localeCompare(b.routeId))
  const value: Live = {
    me, clock, now: simNow ?? Date.now(), slots,
    bookings: useCol<Booking>('bookings'), boardings: useCol<Boarding>('boardings'),
    taps: useCol<Tap>('fullSlotTaps'), approvals: useCol<Approval>('adviceApprovals'),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
