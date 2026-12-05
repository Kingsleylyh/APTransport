import { doc, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../../firebase'
import { routeById, vehicleById, vehicles } from '../../data'
import { forecastRiders, typicalRiders, vehicleAdvice, type Plan } from '../../ai/forecast'
import { useLive } from '../../live'
import { bookingCloses, bookingOpens, seatsPlanned, seatsTaken, slotDeparture, slotLabel, type Slot } from '../../logic/slots'
import { HOUR, mytDow, mytHHmm } from '../../logic/time'

const countPlan = (ids: string[]): Plan => ({
  bus: ids.filter((id) => vehicleById(id).type === 'bus').length,
  van: ids.filter((id) => vehicleById(id).type === 'van').length,
})
const planText = (p: Plan) => [p.bus && `${p.bus} bus${p.bus > 1 ? 'es' : ''}`, p.van && `${p.van} van${p.van > 1 ? 's' : ''}`].filter(Boolean).join(' + ') || 'none'

/** Keep the slot's own vehicles first, then take spares of each type. */
// shortcut: a spare may already run an overlapping slot; fine for the demo, needs a duty roster for real use
function vehiclesFor(slot: Slot, plan: Plan) {
  const pick = (type: 'bus' | 'van', n: number) => {
    const own = slot.vehicleIds.filter((id) => vehicleById(id).type === type)
    const spare = vehicles.filter((v) => v.type === type && !own.includes(v.id)).map((v) => v.id)
    return [...own, ...spare].slice(0, n)
  }
  return [...pick('bus', plan.bus), ...pick('van', plan.van)]
}

export default function ForecastScreen() {
  const { now, slots, bookings, taps, approvals } = useLive()
  const list = slots.filter((s) => slotDeparture(s) > now)

  return (
    <div className="stack">
      <p className="muted small">Forecasts are <b>simulated</b> (dummy model). They update with every booking, cancel and full-slot tap, and are final 30 min before the slot.</p>
      {list.length === 0 && <p className="muted">No more slots today.</p>}
      {list.map((s) => {
        const hhmm = mytHHmm(s.start), dow = mytDow(s.start)
        const scheduled = countPlan(s.vehicleIds)
        const taken = seatsTaken(s.id, bookings)
        const forecast = forecastRiders({
          dayOfWeek: dow, slotTime: hhmm, stopId: s.stopId, routeId: s.routeId, bookingsSoFar: taken,
          hoursUntilSlot: (s.start - now) / HOUR, fullSlotTapsSoFar: taps.filter((t) => t.slotId === s.id).length,
        })
        const usuallyPeak = typicalRiders(s.routeId, hhmm, dow) * 1.1 > seatsPlanned(s)
        const isFinal = now > bookingCloses(s)
        const advice = vehicleAdvice(forecast, scheduled)
        const approval = approvals.find((a) => a.id === s.id)
        const canAct = advice.text !== 'No change' && !isFinal

        async function prepare() {
          await setDoc(doc(db, 'adviceApprovals', s.id), { status: 'prepared', plan: advice.plan, at: now })
        }
        async function approve() {
          const ids = vehiclesFor(s, advice.plan)
          const seats = ids.reduce((n, id) => n + vehicleById(id).seats, 0)
          if (seats < taken) return alert(`Can't shrink to ${seats} seats: ${taken} students already booked.`)
          await updateDoc(doc(db, 'slots', s.id), { vehicleIds: ids })
          await setDoc(doc(db, 'adviceApprovals', s.id), { status: 'approved', plan: advice.plan, at: now })
        }

        return (
          <section key={s.id} className="card stack tight">
            <div className="row">
              <b className="big">{slotLabel(s)} · {routeById(s.routeId).name}</b>
              <span className={`badge ${isFinal ? 'final' : ''}`}>{isFinal ? 'Final' : now < bookingOpens(s) ? 'Not open' : 'Changing'}</span>
            </div>
            <div className="small">
              {usuallyPeak && <span className="badge peak">usually peak</span>}{' '}
              Forecast <b>{forecast}</b> <span className="muted">(simulated)</span> · booked {taken} · scheduled {planText(scheduled)} ({seatsPlanned(s)} seats)
            </div>
            <div className="row">
              <span className={advice.text === 'No change' ? 'muted' : 'adv'}>→ {advice.text}</span>
              {approval && <span className={`badge ${approval.status}`}>{approval.status}</span>}
            </div>
            {canAct && (
              <div className="grid2">
                <button onClick={prepare}>Prepare</button>
                <button className="primary" onClick={approve}>Approve</button>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
