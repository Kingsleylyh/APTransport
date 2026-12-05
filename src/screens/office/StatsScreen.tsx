import { useState } from 'react'
import { history, routeById, routes, timetable } from '../../data'
import { useLive, type Tap } from '../../live'
import { SLOT_REASONS, slotLabel, type SlotReason } from '../../logic/slots'
import { DAY, fmtTime, mytAt, mytDow } from '../../logic/time'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
const BUS = 40

/** slotId = yyyy-mm-dd_routeId_stopId_HHmm → parts */
function parse(slotId: string) {
  const [date, routeId, , t] = slotId.split('_')
  return { date, routeId, hhmm: `${t.slice(0, 2)}:${t.slice(2)}`, key: `${routeId}_${t}`, dow: mytDow(mytAt(date, '12:00')) }
}
const keyLabel = (key: string) => {
  const [r, t] = key.split('_')
  return `${fmtTime(mytAt('2026-01-05', `${t.slice(0, 2)}:${t.slice(2)}`))} · ${routeById(r).name}`
}
const avg = (key: string, dow: number) => {
  const w = history.slots[key]
  return w ? w.reduce((n, x) => n + x[dow], 0) / w.length : 0
}

function Bars({ rows }: { rows: { label: string; value: number; sub?: number; note?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className="bars">
      {rows.map((r) => (
        <div key={r.label} className="bar-row">
          <span className="small">{r.label}</span>
          <div className="bar"><div style={{ width: `${(r.value / max) * 100}%` }} />{r.sub !== undefined && <div className="sub" style={{ width: `${(r.sub / max) * 100}%` }} />}</div>
          <b className="small">{r.note ?? r.value}</b>
        </div>
      ))}
    </div>
  )
}

export default function StatsScreen() {
  const { now, slots, bookings, boardings, taps } = useLive()
  const [routeId, setRouteId] = useState('R2')
  const recent = taps.filter((t) => t.at > now - 28 * DAY).map((t) => ({ ...t, ...parse(t.slotId) }))

  // 1. heatmap: avg demand per weekday × slot time
  const keys = Object.keys(history.slots).filter((k) => k.startsWith(routeId + '_')).sort()

  // 2. unmet demand per slot
  const bySlot = new Map<string, (Tap & ReturnType<typeof parse>)[]>()
  for (const t of recent) bySlot.set(t.key, [...(bySlot.get(t.key) ?? []), t])
  const unmet = [...bySlot.entries()]
    .map(([key, ts]) => ({ key, taps: ts.length, unmet: ts.filter((t) => !t.bookedSlotId).length, ts }))
    .sort((a, b) => b.unmet - a.unmet)

  // 4. today's misses (derived)
  const today = slots.filter((s) => bookings.some((b) => b.slotId === s.id) || boardings.some((b) => b.slotId === s.id))
  const mw = today.map((s) => ({
    s, missed: bookings.filter((b) => b.slotId === s.id && b.status === 'active' && b.departAt < now).length,
    boarded: boardings.filter((b) => b.slotId === s.id).length,
  })).filter((x) => x.missed)

  // 5. recommendations: full on ≥3 of last 5 same weekdays AND ≥10 unmet demand
  const recs = Object.entries(history.slots).flatMap(([key, weeks]) => DAYS.map((_, dow) => {
    const fullDays = weeks.filter((w) => w[dow] > BUS).length
    const ts = recent.filter((t) => t.key === key && t.dow === dow)
    const noSeat = ts.filter((t) => !t.bookedSlotId).length
    if (fullDays < 3 || noSeat < 10) return null
    const top = topReason(ts)
    return { key, dow, fullDays, noSeat, top }
  })).filter((x) => !!x).sort((a, b) => b.noSeat - a.noSeat)

  return (
    <div className="stack">
      <section className="card stack">
        <h2 className="section-title">Recommendations</h2>
        {recs.length === 0 && <p className="muted">No slot meets the rule yet (full on ≥ 3 of last 5 same weekdays and ≥ 10 students with no seat).</p>}
        {recs.map((r) => {
          const [rt, t] = r.key.split('_')
          return (
            <p key={r.key + r.dow} className="rec">
              Add a permanent bus at <b>{fmtTime(mytAt('2026-01-05', `${t.slice(0, 2)}:${t.slice(2)}`))} {DAYS[r.dow]}</b> ({routeById(rt).name}): full {r.fullDays} of last 5 {DAY_NAMES[r.dow]}s, {r.noSeat} students found no seat
              {r.top && <>, {r.top.pct}% said “{r.top.label.toLowerCase()}”</>}.
            </p>
          )
        })}
      </section>

      <section className="card stack">
        <div className="row"><h2 className="section-title">Peak heatmap</h2><span className="muted small">avg riders, 5 weeks</span></div>
        <div className="seg">{routes.map((r) => <button key={r.id} className={r.id === routeId ? 'on' : ''} onClick={() => setRouteId(r.id)}>{r.name}</button>)}</div>
        <div className="heat" style={{ gridTemplateColumns: `4.5em repeat(5, 1fr)` }}>
          <span />{DAYS.map((d) => <b key={d} className="small center">{d}</b>)}
          {keys.map((k) => [
            <span key={k} className="small">{keyLabel(k).split(' · ')[0]}</span>,
            ...DAYS.map((_, dow) => {
              const v = avg(k, dow)
              return <span key={k + dow} className="cell" title={`${Math.round(v)} riders`}
                style={{ background: `hsl(${Math.max(0, 140 - (v / BUS) * 140)} 75% ${92 - Math.min(v / BUS, 1.4) * 35}%)` }}>{Math.round(v)}</span>
            }),
          ])}
        </div>
        <p className="muted small">Red = more students than one bus ({BUS} seats). Peak windows run {timetable.peakWindows.from}–{timetable.peakWindows.to}.</p>
      </section>

      <section className="card stack">
        <div className="row"><h2 className="section-title">Unmet demand</h2><span className="muted small">last 4 weeks</span></div>
        <p className="muted small">Full-slot taps (light) and how many found no alternative (dark).</p>
        <Bars rows={unmet.slice(0, 8).map((u) => ({ label: keyLabel(u.key), value: u.taps, sub: u.unmet, note: `${u.unmet}/${u.taps}` }))} />
      </section>

      <section className="card stack">
        <h2 className="section-title">Why students wanted the slot</h2>
        {unmet.slice(0, 3).map((u) => (
          <div key={u.key} className="stack tight">
            <b className="small">{keyLabel(u.key)}</b>
            <Bars rows={reasonShares(u.ts).map((r) => ({ label: r.label, value: r.pct, note: `${r.pct}%` }))} />
          </div>
        ))}
        {unmet.length === 0 && <p className="muted">No full-slot taps yet.</p>}
      </section>

      <section className="card stack">
        <div className="row"><h2 className="section-title">Missed bookings</h2><span className="muted small">today</span></div>
        {mw.length === 0 && <p className="muted">None yet today.</p>}
        {mw.map(({ s, missed, boarded }) => (
          <div key={s.id} className="row small"><span>{slotLabel(s)} · {routeById(s.routeId).name}</span><span>{missed} missed · {boarded} boarded</span></div>
        ))}
      </section>
    </div>
  )
}

function reasonShares(ts: Tap[]) {
  const counts = new Map<string, number>()
  for (const t of ts) counts.set(t.reason ?? 'skip', (counts.get(t.reason ?? 'skip') ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({
    key: k, label: k === 'skip' ? 'No reason given' : SLOT_REASONS[k as SlotReason] ?? k, pct: Math.round((n / ts.length) * 100),
  }))
}
const topReason = (ts: Tap[]) => reasonShares(ts).find((r) => r.key !== 'skip')
