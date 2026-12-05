import { useState } from 'react'
import { useLive } from '../../live'
import { resetDemo } from '../../logic/seed'
import { setClock } from '../../logic/simClock'
import { MIN, HOUR, fmtTime, mytAt, mytDate } from '../../logic/time'

export default function DemoScreen() {
  const { clock, now } = useLive()
  const [busy, setBusy] = useState('')
  const [jumpTo, setJumpTo] = useState('17:00')
  const slowOn = !!clock?.slowdown && now >= clock.slowdown.from && now < clock.slowdown.to

  async function run(label: string, f: () => Promise<unknown>) {
    setBusy(label)
    try { await f() } catch (e) { alert(`${label} failed: ${(e as Error).message}`) } finally { setBusy('') }
  }

  return (
    <div className="stack">
      <section className="card stack">
        <h2>Sim clock</h2>
        <p className="huge center">{clock ? fmtTime(now) : '—'}</p>
        <div className="grid3">
          <button className="primary" disabled={!clock} onClick={() => run('Play', () => setClock(clock, { paused: !clock!.paused }))}>{clock?.paused ? '▶ Play' : '⏸ Pause'}</button>
          <button disabled={!clock} onClick={() => run('Jump', () => setClock(clock, { simAt: now + 15 * MIN }))}>+15 min</button>
          <button disabled={!clock} onClick={() => run('Jump', () => setClock(clock, { simAt: now + HOUR }))}>+1 h</button>
        </div>
        <label>Speed
          <select value={clock?.speed ?? 30} disabled={!clock} onChange={(e) => run('Speed', () => setClock(clock, { speed: +e.target.value }))}>
            {[1, 5, 10, 30, 60, 120].map((s) => <option key={s} value={s}>×{s}{s === 1 ? ' (real time)' : ''}</option>)}
          </select>
        </label>
        <form className="row" onSubmit={(e) => { e.preventDefault(); run('Jump', () => setClock(clock, { simAt: mytAt(mytDate(now), jumpTo) })) }}>
          <label className="grow">Jump to <input type="time" value={jumpTo} onChange={(e) => setJumpTo(e.target.value)} required /></label>
          <button type="submit" disabled={!clock}>Go</button>
        </form>
        <p className="muted small">Tip: boarding opens 10 sim-min before departure. Use ×1 or pause while scanning.</p>
      </section>

      <section className="card stack">
        <h2>Slow-down scenario</h2>
        <p className="muted small">Shuttles on LRT → APU crawl at 30% speed on Lebuhraya Bukit Jalil for the next 45 sim-minutes. Watch the ETA on the student map.</p>
        <button className={slowOn ? 'warnbtn' : ''} disabled={!clock}
          onClick={() => run('Slow-down', () => setClock(clock, { slowdown: slowOn ? null : { from: now, to: now + 45 * MIN } }))}>
          {slowOn ? `On until ${fmtTime(clock!.slowdown!.to)} · stop` : 'Start slow-down'}
        </button>
      </section>

      <section className="card stack">
        <h2>Reset demo data</h2>
        <p className="muted small">Deletes all slots, bookings, boardings, taps and approvals. Then writes the next weekday's slots, 60 demo students, bookings (5:30 pm LRT → APU full), 2 past misses for each real student account and 4 weeks of full-slot taps. Clock restarts at 7:00 am, ×30.</p>
        <button className="warnbtn" disabled={!!busy}
          onClick={() => confirm('Reset all demo data?') && run('Reset', async () => { const r = await resetDemo(); alert(`Demo day ${r.date}: ${r.slots} slots, ${r.docs} documents written.`) })}>
          {busy === 'Reset' ? 'Resetting…' : 'Reset demo data'}
        </button>
      </section>
    </div>
  )
}
