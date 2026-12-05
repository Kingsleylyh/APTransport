import { useEffect, useRef, useState } from 'react'
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore'
import { db } from '../../firebase'
import { routeById, routes } from '../../data'
import { useLive } from '../../live'
import { deriveMissBan } from '../../logic/missBan'
import {
  SLOT_REASONS, alternatives, bookBlock, bookingOpens, currentBooking, seatsLeft, seatsPlanned, slotDeparture, slotLabel,
  type BookBlock, type Slot, type SlotReason,
} from '../../logic/slots'
import { fmtTime } from '../../logic/time'
import { AsyncButton, EmptyState, Icon, toast, useNav } from '../../ui'

const createBooking = (uid: string, s: Slot, now: number) =>
  addDoc(collection(db, 'bookings'), { uid, slotId: s.id, status: 'active', createdAt: now, departAt: slotDeparture(s) })

function blockText(block: BookBlock, s: Slot, now: number) {
  if (block === 'closed') return now < bookingOpens(s) ? `Opens ${fmtTime(bookingOpens(s))}` : 'Booking closed'
  if (block === 'banned') return 'Booking paused'
  if (block === 'hasBooking') return 'You already have a booking'
  return ''
}

export default function BookScreen() {
  const { me, now, slots, bookings } = useLive()
  const nav = useNav()
  const [routeId, setRouteId] = useState('R2')
  const [full, setFull] = useState<{ slot: Slot; tapId: string } | null>(null)
  const mine = bookings.filter((b) => b.uid === me.uid)
  const { bannedUntil } = deriveMissBan(mine, now)
  const current = currentBooking(mine, now)
  const currentSlot = current && slots.find((s) => s.id === current.slotId)

  async function book(s: Slot) {
    const block = bookBlock(s, now, bookings, mine, bannedUntil)
    if (block) return toast(`Can't book: ${blockText(block, s, now) || 'slot is full'}`, 'bad')
    await createBooking(me.uid, s, now)
    toast(`Booked ${slotLabel(s)}. Your ticket is ready.`)
  }
  async function tapFull(s: Slot) {
    const ref = await addDoc(collection(db, 'fullSlotTaps'), { uid: me.uid, slotId: s.id, at: now })
    setFull({ slot: s, tapId: ref.id })
  }

  const list = slots.filter((s) => s.routeId === routeId && slotDeparture(s) > now)
  return (
    <div className="stack">
      {bannedUntil && (
        <div className="note bad"><Icon name="alert" /><span>You missed 3 bookings in 7 days, so booking is paused until <b>{fmtTime(bannedUntil)}</b>. You can still walk in.</span></div>
      )}
      {currentSlot && (
        <button className="note info action" onClick={() => nav('ticket')}>
          <Icon name="ticket" /><span>You're booked on <b>{slotLabel(currentSlot)}</b> · {routeById(currentSlot.routeId).name}</span><b>View</b>
        </button>
      )}

      <div className="seg" role="group" aria-label="Choose route">
        {routes.map((r) => <button key={r.id} className={r.id === routeId ? 'on' : ''} aria-pressed={r.id === routeId} onClick={() => setRouteId(r.id)}>{r.name}</button>)}
      </div>
      <p className="muted small">Booking opens 24 h before and closes 30 min before each shuttle. Cancel free until it closes.</p>

      {list.length === 0 && <EmptyState icon="bus" title="No more shuttles today">Check again tomorrow morning.</EmptyState>}
      <ul className="slot-list">
        {list.map((s) => {
          const block = bookBlock(s, now, bookings, mine, bannedUntil)
          const total = seatsPlanned(s), left = seatsLeft(s, bookings)
          const pct = total ? left / total : 0
          const level = left === 0 ? 'none' : pct < 0.25 ? 'low' : 'ok'
          const isMine = current?.slotId === s.id
          return (
            <li key={s.id} className={`slot ${isMine ? 'mine' : ''}`}>
              <div className="slot-time">
                <b>{slotLabel(s)}</b>
                {s.end && <span className="tag">Peak window</span>}
              </div>
              <div className="slot-seats">
                <div className={`meter ${level}`} aria-hidden="true"><div style={{ width: `${(1 - pct) * 100}%` }} /></div>
                <span className="small">{left === 0 ? 'Full' : `${left} of ${total} seats left`}</span>
              </div>
              <div className="slot-action">
                {isMine ? <span className="pill good"><Icon name="check" size={14} />Booked</span>
                  : block === 'full' ? <AsyncButton className="outline warn" onClick={() => tapFull(s)}>Full</AsyncButton>
                    : block === 'hasBooking' ? null // the note at the top already says so
                    : block ? <span className="muted small right">{blockText(block, s, now)}</span>
                      : <AsyncButton className="primary" onClick={() => book(s)}>Book</AsyncButton>}
              </div>
            </li>
          )
        })}
      </ul>
      {full && <FullSheet slot={full.slot} tapId={full.tapId} onDone={() => setFull(null)} />}
    </div>
  )
}

function FullSheet({ slot, tapId, onDone }: { slot: Slot; tapId: string; onDone: () => void }) {
  const { me, now, slots, bookings } = useLive()
  const [reason, setReason] = useState<SlotReason | null>(null)
  const [other, setOther] = useState('')
  const first = useRef<HTMLButtonElement>(null)
  const alts = alternatives(slot, slots, bookings, now)
  const tap = doc(db, 'fullSlotTaps', tapId)
  const reasonData = () => (reason ? { reason, ...(reason === 'other' && other && { otherText: other.slice(0, 200) }) } : {})

  useEffect(() => first.current?.focus(), [])

  async function bookAlt(s: Slot) {
    const mine = bookings.filter((b) => b.uid === me.uid)
    if (bookBlock(s, now, bookings, mine, deriveMissBan(mine, now).bannedUntil)) {
      toast(`${slotLabel(s)} can't be booked any more.`, 'bad')
      return onDone()
    }
    await createBooking(me.uid, s, now)
    await updateDoc(tap, { ...reasonData(), bookedSlotId: s.id })
    toast(`Booked ${slotLabel(s)} instead.`)
    onDone()
  }
  async function close() {
    if (reason) await updateDoc(tap, reasonData())
    if (reason) toast('Thanks, that helps us plan more shuttles.', 'info')
    onDone()
  }

  return (
    <div className="sheet-bg" onClick={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet stack" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="full-title">
        <span className="grabber" aria-hidden="true" />
        <div>
          <h2 id="full-title">{slotLabel(slot)} is full</h2>
          <p className="muted small">{routeById(slot.routeId).name}. These nearby shuttles still have seats:</p>
        </div>
        {alts.length ? alts.map((s, i) => (
          <AsyncButton key={s.id} ref={i === 0 ? first : undefined} className="alt" onClick={() => bookAlt(s)}>
            <span className="grow left"><b>{slotLabel(s)}</b><span className="muted small block">{seatsLeft(s, bookings)} seats left</span></span>
            <span className="alt-cta">Book <Icon name="arrow" size={16} /></span>
          </AsyncButton>
        )) : <p className="note warn"><Icon name="info" />No nearby shuttle on this route has seats. You can still walk in for leftover seats.</p>}

        <div className="stack tight">
          <h3>Why did you want {slotLabel(slot)}? <span className="muted small">Optional</span></h3>
          <div className="chips" role="group" aria-label="Reason">
            {(Object.keys(SLOT_REASONS) as SlotReason[]).map((k) => (
              <button key={k} className={reason === k ? 'chip on' : 'chip'} aria-pressed={reason === k} onClick={() => setReason(reason === k ? null : k)}>{SLOT_REASONS[k]}</button>
            ))}
          </div>
          {reason === 'other' && <label className="sr-label">Your reason<input placeholder="Tell us why" value={other} onChange={(e) => setOther(e.target.value)} maxLength={200} /></label>}
        </div>
        <AsyncButton ref={alts.length ? undefined : first} className={reason ? 'primary block' : 'block'} onClick={close}>{reason ? 'Done' : 'Skip'}</AsyncButton>
      </div>
    </div>
  )
}
