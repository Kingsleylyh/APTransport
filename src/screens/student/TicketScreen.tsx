import { doc, updateDoc } from 'firebase/firestore'
import { QRCodeSVG } from 'qrcode.react'
import { db } from '../../firebase'
import { routeById } from '../../data'
import { useLive } from '../../live'
import { deriveMissBan } from '../../logic/missBan'
import { currentBooking, inBoardingWindow, isBookingOpen, slotDeparture, slotLabel } from '../../logic/slots'
import { DAY, HOUR, MIN, fmtTime } from '../../logic/time'

export default function TicketScreen() {
  const { me, now, slots, bookings } = useLive()
  const mine = bookings.filter((b) => b.uid === me.uid)
  const { missedAt, bannedUntil } = deriveMissBan(mine, now)
  const recentMisses = missedAt.filter((t) => t > now - 7 * DAY).length
  const b = currentBooking(mine, now)
  const slot = b && slots.find((s) => s.id === b.slotId)
  const justBoarded = mine.filter((x) => x.status === 'boarded' && x.departAt > now - HOUR).at(-1)

  return (
    <div className="stack">
      {bannedUntil && <div className="banner bad">You missed 3 bookings in 7 days. Booking is blocked until {fmtTime(bannedUntil)}. Walk-up is still allowed.</div>}
      {!bannedUntil && recentMisses > 0 && (
        <div className="banner warn">{recentMisses} missed booking{recentMisses > 1 ? 's' : ''} in the last 7 days. 3 misses block booking for 24 h.</div>
      )}
      {justBoarded && !b && <div className="banner good">Boarded ✓ Have a good trip.</div>}

      {b && slot ? (
        <section className="card ticket">
          <h2>{slotLabel(slot)} · {routeById(slot.routeId).name}</h2>
          <div className="qr"><QRCodeSVG value={b.id} size={220} marginSize={2} /></div>
          <p className="center">
            {inBoardingWindow(slot, now)
              ? <b className="good">Boarding now. Show this at the door, booked lane.</b>
              : <>Boarding opens at {fmtTime(slotDeparture(slot) - 10 * MIN)}</>}
          </p>
          <p className="muted small center">Not boarded by {fmtTime(slotDeparture(slot))} counts as a miss.</p>
          {isBookingOpen(slot, now)
            ? <button onClick={() => updateDoc(doc(db, 'bookings', b.id), { status: 'cancelled' })}>Cancel booking (free until {fmtTime(slot.start - 30 * MIN)})</button>
            : <p className="muted small center">Booking closed: it can't be cancelled now.</p>}
        </section>
      ) : (
        <section className="card"><p>No booking. Pick a slot in <b>Book</b>.</p><p className="muted small">Your student ID: {me.studentId ?? '—'} (for walk-up)</p></section>
      )}
    </div>
  )
}
