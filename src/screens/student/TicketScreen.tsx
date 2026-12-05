import { doc, updateDoc } from 'firebase/firestore'
import { QRCodeSVG } from 'qrcode.react'
import { db } from '../../firebase'
import { routeById, stopById } from '../../data'
import { useLive } from '../../live'
import { deriveMissBan } from '../../logic/missBan'
import { bookingCloses, currentBooking, inBoardingWindow, isBookingOpen, slotDeparture, slotLabel } from '../../logic/slots'
import { DAY, HOUR, MIN, fmtTime } from '../../logic/time'
import { AsyncButton, EmptyState, Icon, toast, useNav } from '../../ui'

const inMin = (ms: number) => {
  const m = Math.max(0, Math.round(ms / MIN))
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`
}

export default function TicketScreen() {
  const { me, now, slots, bookings } = useLive()
  const nav = useNav()
  const mine = bookings.filter((b) => b.uid === me.uid)
  const { missedAt, bannedUntil } = deriveMissBan(mine, now)
  const recentMisses = missedAt.filter((t) => t > now - 7 * DAY).length
  const b = currentBooking(mine, now)
  const slot = b && slots.find((s) => s.id === b.slotId)
  const justBoarded = !b && mine.some((x) => x.status === 'boarded' && x.departAt > now - HOUR)

  return (
    <div className="stack">
      {bannedUntil && (
        <div className="note bad"><Icon name="alert" /><span>You missed 3 bookings in 7 days. Booking is paused until <b>{fmtTime(bannedUntil)}</b>. You can still walk in.</span></div>
      )}
      {justBoarded && <div className="note good"><Icon name="check" /><span><b>Boarded.</b> Have a good trip!</span></div>}

      {b && slot ? (() => {
        const dep = slotDeparture(slot)
        const boarding = inBoardingWindow(slot, now)
        const route = routeById(slot.routeId)
        return (
          <section className="ticket">
            <div className="ticket-head" style={{ background: route.color }}>
              <span className="small">{stopById(route.from).name} <Icon name="arrow" size={14} /> {stopById(route.to).name}</span>
              <b className="ticket-time">{slotLabel(slot)}</b>
            </div>
            <div className="ticket-body">
              <div className={`status ${boarding ? 'good' : 'info'}`} role="status">
                <Icon name={boarding ? 'bus' : 'clock'} />
                {boarding ? <span><b>Boarding now.</b> Use the booked lane and show this code.</span>
                  : <span>Boarding opens in <b>{inMin(dep - 10 * MIN - now)}</b> at {fmtTime(dep - 10 * MIN)}</span>}
              </div>
              <div className="qr"><QRCodeSVG value={b.id} size={208} marginSize={2} title="Ticket QR code" /></div>
              <dl className="facts">
                <div><dt>Departs</dt><dd>{fmtTime(dep)}</dd></div>
                <div><dt>Boarding</dt><dd>{fmtTime(dep - 10 * MIN).replace(/ [ap]m$/, '')}–{fmtTime(dep)}</dd></div>
                <div><dt>Ticket</dt><dd className="mono">{b.id.slice(0, 6).toUpperCase()}</dd></div>
              </dl>
              <p className="muted small center">Not scanned by {fmtTime(dep)} counts as a missed booking.</p>
            </div>
            <div className="ticket-foot">
              {isBookingOpen(slot, now)
                ? <AsyncButton className="outline danger block" onClick={async () => {
                  if (!confirm(`Cancel your ${slotLabel(slot)} booking?`)) return
                  await updateDoc(doc(db, 'bookings', b.id), { status: 'cancelled' })
                  toast('Booking cancelled.', 'info')
                }}>Cancel booking · free until {fmtTime(bookingCloses(slot))}</AsyncButton>
                : <p className="muted small center">Booking closed, so this can't be cancelled now.</p>}
            </div>
          </section>
        )
      })() : (
        <section className="card">
          <EmptyState icon="ticket" title="No upcoming booking">
            <span className="muted small">Book a seat and your QR ticket shows up here.</span>
            <button className="primary" onClick={() => nav('book')}>Book a seat</button>
          </EmptyState>
        </section>
      )}

      {!bannedUntil && (
        <section className="card row">
          <span><b>Missed bookings</b><span className="muted small block">Last 7 days · 3 pauses booking for 24 h</span></span>
          <span className="dots" aria-label={`${Math.min(recentMisses, 3)} of 3`}>
            {[0, 1, 2].map((i) => <i key={i} className={i < recentMisses ? 'on' : ''} />)}
          </span>
        </section>
      )}
    </div>
  )
}
