import { useState } from 'react'
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore'
import { db } from '../../firebase'
import { routes } from '../../data'
import { useLive } from '../../live'
import { deriveMissBan } from '../../logic/missBan'
import {
  SLOT_REASONS, alternatives, bookBlock, isBookingOpen, seatsLeft, slotDeparture, slotLabel, type Slot, type SlotReason,
} from '../../logic/slots'
import { fmtTime } from '../../logic/time'

export default function BookScreen() {
  const { me, now, slots, bookings } = useLive()
  const [routeId, setRouteId] = useState('R2')
  const [full, setFull] = useState<{ slot: Slot; tapId: string } | null>(null)
  const [msg, setMsg] = useState('')
  const mine = bookings.filter((b) => b.uid === me.uid)
  const { bannedUntil } = deriveMissBan(mine, now)

  async function book(s: Slot) {
    const block = bookBlock(s, now, bookings, mine, bannedUntil)
    if (block) return setMsg(`Can't book: ${block}`)
    await addDoc(collection(db, 'bookings'), { uid: me.uid, slotId: s.id, status: 'active', createdAt: now, departAt: slotDeparture(s) })
    setMsg(`Booked ${slotLabel(s)}. Your ticket is in My ticket.`)
  }

  async function tapFull(s: Slot) {
    const ref = await addDoc(collection(db, 'fullSlotTaps'), { uid: me.uid, slotId: s.id, at: now })
    setFull({ slot: s, tapId: ref.id })
  }

  const list = slots.filter((s) => s.routeId === routeId && slotDeparture(s) > now)
  return (
    <div className="stack">
      <div className="seg">
        {routes.map((r) => <button key={r.id} className={r.id === routeId ? 'on' : ''} onClick={() => setRouteId(r.id)}>{r.name}</button>)}
      </div>
      {bannedUntil && <div className="banner bad">3 missed bookings in 7 days: booking is blocked until {fmtTime(bannedUntil)}. You can still board as a walk-up.</div>}
      {msg && <div className="banner good" onClick={() => setMsg('')}>{msg}</div>}
      {list.length === 0 && <p className="muted">No more shuttles today.</p>}
      {list.map((s) => {
        const block = bookBlock(s, now, bookings, mine, bannedUntil)
        const left = seatsLeft(s, bookings)
        return (
          <div key={s.id} className="card row">
            <div>
              <b className="big">{slotLabel(s)}</b>
              <div className="muted small">{isBookingOpen(s, now) ? `${left} seats left` : now < s.start ? 'Booking closed' : 'Departing'}</div>
            </div>
            {block === 'full'
              ? <button className="warnbtn" onClick={() => tapFull(s)}>Full</button>
              : <button className="primary" disabled={!!block} onClick={() => book(s)}>Book</button>}
          </div>
        )
      })}
      {full && <FullSheet slot={full.slot} tapId={full.tapId} onDone={(m) => { setFull(null); if (m) setMsg(m) }} />}
    </div>
  )
}

function FullSheet({ slot, tapId, onDone }: { slot: Slot; tapId: string; onDone: (msg?: string) => void }) {
  const { me, now, slots, bookings } = useLive()
  const [reason, setReason] = useState<SlotReason | null>(null)
  const [other, setOther] = useState('')
  const alts = alternatives(slot, slots, bookings, now)
  const tap = doc(db, 'fullSlotTaps', tapId)
  const reasonData = () => (reason ? { reason, ...(reason === 'other' && other && { otherText: other.slice(0, 200) }) } : {})

  async function bookAlt(s: Slot) {
    const mine = bookings.filter((b) => b.uid === me.uid)
    if (bookBlock(s, now, bookings, mine, deriveMissBan(mine, now).bannedUntil)) return onDone(`Can't book ${slotLabel(s)} any more.`)
    await addDoc(collection(db, 'bookings'), { uid: me.uid, slotId: s.id, status: 'active', createdAt: now, departAt: slotDeparture(s) })
    await updateDoc(tap, { ...reasonData(), bookedSlotId: s.id })
    onDone(`Booked ${slotLabel(s)} instead.`)
  }
  async function close() {
    if (reason) await updateDoc(tap, reasonData())
    onDone()
  }

  return (
    <div className="sheet-bg" onClick={close}>
      <div className="sheet stack" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Slot full">
        <h2>{slotLabel(slot)} is full.</h2>
        {alts.length ? alts.map((s) => (
          <button key={s.id} className="primary" onClick={() => bookAlt(s)}>Book {slotLabel(s)} · {seatsLeft(s, bookings)} seats</button>
        )) : <p className="muted">No other slot on this route has seats right now. You can still try as a walk-up.</p>}
        <h3>Why this slot? <span className="muted small">(optional)</span></h3>
        <div className="chips">
          {(Object.keys(SLOT_REASONS) as SlotReason[]).map((k) => (
            <button key={k} className={reason === k ? 'chip on' : 'chip'} onClick={() => setReason(k)}>{SLOT_REASONS[k]}</button>
          ))}
        </div>
        {reason === 'other' && <input placeholder="Tell us why" value={other} onChange={(e) => setOther(e.target.value)} maxLength={200} />}
        <button onClick={close}>{reason ? 'Done' : 'Skip'}</button>
      </div>
    </div>
  )
}
