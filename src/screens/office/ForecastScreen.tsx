import { useState } from 'react'
import { doc, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../../firebase'
import { routeById, routes, vehicleById, vehicles } from '../../data'
import { forecastRiders, typicalRiders, vehicleAdvice, type Plan } from '../../ai/forecast'
import { useLive } from '../../live'
import { bookingCloses, bookingOpens, seatsPlanned, seatsTaken, slotDeparture, slotLabel, type Slot } from '../../logic/slots'
import { HOUR, mytDow, mytHHmm } from '../../logic/time'
import { AsyncButton, EmptyState, Icon, toast } from '../../ui'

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
  const [filter, setFilter] = useState<'action' | 'all'>('action')
  const [routeId, setRouteId] = useState<string>('all')

  const rows = slots.filter((s) => slotDeparture(s) > now && (routeId === 'all' || s.routeId === routeId)).map((s) => {
    const hhmm = mytHHmm(s.start), dow = mytDow(s.start)
    const scheduled = countPlan(s.vehicleIds)
    const taken = seatsTaken(s.id, bookings)
    const forecast = forecastRiders({
      dayOfWeek: dow, slotTime: hhmm, stopId: s.stopId, routeId: s.routeId, bookingsSoFar: taken,
      hoursUntilSlot: (s.start - now) / HOUR, fullSlotTapsSoFar: taps.filter((t) => t.slotId === s.id).length,
    })
    const advice = vehicleAdvice(forecast, scheduled)
    const isFinal = now > bookingCloses(s)
    return {
      s, scheduled, taken, forecast, advice, isFinal,
      usuallyPeak: typicalRiders(s.routeId, hhmm, dow) * 1.1 > seatsPlanned(s),
      approval: approvals.find((a) => a.id === s.id),
      canAct: advice.text !== 'No change' && !isFinal,
    }
  })
  const list = filter === 'action' ? rows.filter((r) => r.canAct) : rows

  return (
    <div className="stack">
      <p className="note info small"><Icon name="info" /><span>Forecasts are <b>simulated</b> by a placeholder model. They update with every booking, cancel and full-slot tap, and become final 30 min before the shuttle.</span></p>
      <div className="seg" role="group" aria-label="Filter">
        <button className={filter === 'action' ? 'on' : ''} aria-pressed={filter === 'action'} onClick={() => setFilter('action')}>Needs action ({rows.filter((r) => r.canAct).length})</button>
        <button className={filter === 'all' ? 'on' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All slots ({rows.length})</button>
      </div>
      <div className="chips" role="group" aria-label="Route">
        {[{ id: 'all', name: 'Both routes' }, ...routes].map((r) => (
          <button key={r.id} className={routeId === r.id ? 'chip on' : 'chip'} aria-pressed={routeId === r.id} onClick={() => setRouteId(r.id)}>{r.name}</button>
        ))}
      </div>

      {list.length === 0 && <EmptyState icon="check" title={filter === 'action' ? 'Nothing needs action' : 'No more slots today'}>{filter === 'action' && <span className="muted small">Every upcoming slot has the right vehicles.</span>}</EmptyState>}
      {list.map(({ s, scheduled, taken, forecast, advice, isFinal, usuallyPeak, approval, canAct }) => {
        async function prepare() {
          await setDoc(doc(db, 'adviceApprovals', s.id), { status: 'prepared', plan: advice.plan, at: now })
          toast(`Prepared: ${advice.text} at ${slotLabel(s)}`, 'info')
        }
        async function approve() {
          const ids = vehiclesFor(s, advice.plan)
          const seats = ids.reduce((n, id) => n + vehicleById(id).seats, 0)
          if (seats < taken) return toast(`Can't shrink to ${seats} seats: ${taken} students already booked.`, 'bad')
          await updateDoc(doc(db, 'slots', s.id), { vehicleIds: ids })
          await setDoc(doc(db, 'adviceApprovals', s.id), { status: 'approved', plan: advice.plan, at: now })
          toast(`Approved: ${slotLabel(s)} now runs ${planText(advice.plan)}.`)
        }
        return (
          <section key={s.id} className="card stack tight">
            <div className="row">
              <span><b className="big">{slotLabel(s)}</b><span className="muted small block">{routeById(s.routeId).name}</span></span>
              <span className="row gap-s">
                {usuallyPeak && <span className="badge peak">Usually peak</span>}
                <span className={`badge ${isFinal ? 'final' : ''}`}>{isFinal ? 'Final' : now < bookingOpens(s) ? 'Not open' : 'Changing'}</span>
              </span>
            </div>
            <dl className="metrics">
              <div><dt>Forecast</dt><dd>{forecast}</dd><span className="muted xsmall">simulated</span></div>
              <div><dt>Booked</dt><dd>{taken}</dd><span className="muted xsmall">of {seatsPlanned(s)}</span></div>
              <div><dt>Scheduled</dt><dd className="small-dd">{planText(scheduled)}</dd></div>
            </dl>
            <div className="row">
              <span className={advice.text === 'No change' ? 'muted' : 'advice'}>{advice.text !== 'No change' && <Icon name="arrow" size={16} />}{advice.text}</span>
              {approval && <span className={`badge ${approval.status}`}>{approval.status === 'approved' ? 'Approved' : 'Prepared'}</span>}
            </div>
            {canAct && (
              <div className="grid2">
                <AsyncButton onClick={prepare}>Prepare</AsyncButton>
                <AsyncButton className="primary" onClick={approve}>Approve</AsyncButton>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
