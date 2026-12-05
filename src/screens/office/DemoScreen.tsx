import { useState } from 'react'
import { useLive } from '../../live'
import { resetDemo } from '../../logic/seed'
import { setClock } from '../../logic/simClock'
import { HOUR, MIN, fmtTime, mytAt, mytDate } from '../../logic/time'
import { AsyncButton, Icon, toast } from '../../ui'

export default function DemoScreen() {
  const { clock, now } = useLive()
  const [jumpTo, setJumpTo] = useState('17:00')
  const slowOn = !!clock?.slowdown && now >= clock.slowdown.from && now < clock.slowdown.to

  return (
    <div className="stack">
      <section className="card stack">
        <h2 className="section-title">Sim clock</h2>
        <p className="big-clock">{clock ? fmtTime(now) : '—'}<span className="muted small block">{clock ? (clock.paused ? 'Paused' : `Running ×${clock.speed}`) : 'Reset demo data to start the clock'}</span></p>
        <div className="grid3">
          <AsyncButton className="primary" disabled={!clock} onClick={() => setClock(clock, { paused: !clock!.paused })}>
            <Icon name={clock?.paused ? 'play' : 'pause'} size={18} />{clock?.paused ? 'Play' : 'Pause'}
          </AsyncButton>
          <AsyncButton disabled={!clock} onClick={() => setClock(clock, { simAt: now + 15 * MIN })}><Icon name="forward" size={18} />15 min</AsyncButton>
          <AsyncButton disabled={!clock} onClick={() => setClock(clock, { simAt: now + HOUR })}><Icon name="forward" size={18} />1 h</AsyncButton>
        </div>
        <label>Speed
          <select value={clock?.speed ?? 30} disabled={!clock} onChange={(e) => setClock(clock, { speed: +e.target.value })}>
            {[1, 5, 10, 30, 60, 120].map((s) => <option key={s} value={s}>×{s}{s === 1 ? ' (real time)' : ''}</option>)}
          </select>
        </label>
        <form className="row end" onSubmit={async (e) => { e.preventDefault(); await setClock(clock, { simAt: mytAt(mytDate(now), jumpTo) }); toast(`Jumped to ${jumpTo}`, 'info') }}>
          <label className="grow">Jump to time<input type="time" value={jumpTo} onChange={(e) => setJumpTo(e.target.value)} required /></label>
          <button type="submit" disabled={!clock}>Go</button>
        </form>
        <p className="note info small"><Icon name="info" />Boarding opens 10 sim-min before departure. Use ×1 or pause while scanning.</p>
      </section>

      <section className="card stack">
        <h2 className="section-title">Slow-down scenario</h2>
        <p className="muted small">Shuttles on LRT → APU crawl at 30% speed on Lebuhraya Bukit Jalil for 45 sim-minutes. Watch the ETA change on the student map.</p>
        <AsyncButton className={slowOn ? 'outline warn' : ''} disabled={!clock}
          onClick={() => setClock(clock, { slowdown: slowOn ? null : { from: now, to: now + 45 * MIN } })}>
          {slowOn ? `Running until ${fmtTime(clock!.slowdown!.to)} · Stop` : 'Start slow-down'}
        </AsyncButton>
      </section>

      <section className="card stack">
        <h2 className="section-title">Reset demo data</h2>
        <p className="muted small">Deletes all slots, bookings, boardings, taps and approvals. Then writes the next weekday's slots, 60 demo students, bookings (5:30 pm LRT → APU full), 2 past misses for each real student account and 4 weeks of full-slot taps. The clock restarts at 7:00 am, ×30.</p>
        <AsyncButton className="outline danger" onClick={async () => {
          if (!confirm('Reset all demo data? This deletes every booking.')) return
          const r = await resetDemo()
          toast(`Demo day ${r.date} ready: ${r.slots} slots.`)
        }}><Icon name="reset" size={18} />Reset demo data</AsyncButton>
      </section>
    </div>
  )
}
