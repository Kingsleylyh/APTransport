import { useEffect, useRef, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { Html5Qrcode } from 'html5-qrcode'
import { db } from '../../firebase'
import { routeById, vehicleById } from '../../data'
import { useLive } from '../../live'
import { boardBooked, boardWalkUp, type ScanResult } from '../../logic/boarding'
import { inBoardingWindow, slotDeparture, slotLabel } from '../../logic/slots'
import { MIN, fmtTime } from '../../logic/time'

const RESULT: Record<ScanResult['kind'], [string, 'good' | 'bad' | 'warn']> = {
  boarded: ['Boarded', 'good'], wrongSlot: ['Wrong slot', 'bad'], alreadyBoarded: ['Already boarded', 'warn'],
  busFull: ['Bus full', 'bad'], notBooked: ['Not booked', 'bad'], notBoardingNow: ['Not boarding now', 'warn'],
}

export default function ScannerScreen() {
  const { now, slots, bookings } = useLive()
  const [pick, setPick] = useState<{ slotId: string; vehicleId: string } | null>(null)
  const [mode, setMode] = useState<'ticket' | 'walkUp'>('ticket')
  const [camera, setCamera] = useState(false)
  const [last, setLast] = useState<ScanResult | null>(null)
  const [typed, setTyped] = useState('')
  const [boarded, setBoarded] = useState(0)
  const busy = useRef(false)
  const lastCode = useRef({ text: '', at: 0 })

  const slot = pick && slots.find((s) => s.id === pick.slotId)
  const open = slots.filter((s) => inBoardingWindow(s, now))
  const soon = slots.find((s) => slotDeparture(s) - 10 * MIN > now)

  useEffect(() => {
    if (!pick) return
    return onSnapshot(doc(db, 'trips', `${pick.slotId}_${pick.vehicleId}`), (s) => setBoarded(s.exists() ? s.data().boardedCount : 0))
  }, [pick])

  async function scan(text: string, as = mode) {
    if (!slot || !pick || busy.current) return
    if (text === lastCode.current.text && Date.now() - lastCode.current.at < 3000) return // camera reads each code many times
    lastCode.current = { text, at: Date.now() }
    busy.current = true
    try {
      setLast(as === 'ticket' ? await boardBooked(text.trim(), slot, pick.vehicleId, now) : await boardWalkUp(text, slot, pick.vehicleId, now))
    } catch (e) {
      console.error(e)
      setLast({ kind: 'notBooked' })
    } finally {
      busy.current = false
    }
  }

  function simulate() {
    const next = slot && bookings.find((b) => b.slotId === slot.id && b.status === 'active')
    if (next) scan(next.id, 'ticket')
    else setLast({ kind: 'notBooked' })
  }

  if (!pick || !slot || !inBoardingWindow(slot, now)) return (
    <div className="stack">
      {pick && <div className="banner warn">That vehicle has departed. Pick the next one.</div>}
      <h2>Which vehicle is this?</h2>
      {open.length === 0 && <p className="muted">No vehicle is boarding now.{soon && ` Next boarding opens at ${fmtTime(slotDeparture(soon) - 10 * MIN)} (${slotLabel(soon)}).`}</p>}
      {open.flatMap((s) => s.vehicleIds.map((v) => (
        <button key={s.id + v} className="card row" onClick={() => { setPick({ slotId: s.id, vehicleId: v }); setLast(null) }}>
          <span><b>{vehicleById(v).name}</b> · {routeById(s.routeId).name}</span><span>{slotLabel(s)}</span>
        </button>
      )))}
    </div>
  )

  const seats = vehicleById(pick.vehicleId).seats
  const res = last && RESULT[last.kind]
  return (
    <div className="stack">
      <div className="row">
        <span><b>{vehicleById(pick.vehicleId).name}</b> · {routeById(slot.routeId).name} · {slotLabel(slot)}</span>
        <button className="link" onClick={() => { setPick(null); setCamera(false) }}>Change</button>
      </div>
      <div className="card row">
        <span>Seats left</span><b className="huge">{seats - boarded}<span className="muted small">/{seats}</span></b>
      </div>
      <p className="muted small">Departs automatically at {fmtTime(slotDeparture(slot))}.</p>

      <div className="seg">
        <button className={mode === 'ticket' ? 'on' : ''} onClick={() => setMode('ticket')}>Booked lane</button>
        <button className={mode === 'walkUp' ? 'on' : ''} onClick={() => setMode('walkUp')}>Walk-up lane</button>
      </div>

      {res && (
        <div className={`result ${res[1]}`} role="status">
          <b>{res[0]}</b>
          {last.kind === 'boarded' && <div>{last.studentId || 'Student'}{last.walkUp ? ' · walk-up' : ''}</div>}
          {last.kind === 'wrongSlot' && <div>Ticket is for {(() => { const s = slots.find((x) => x.id === last.slotId); return s ? `${slotLabel(s)} · ${routeById(s.routeId).name}` : last.slotId })()}</div>}
          {last.kind === 'busFull' && <div>{mode === 'walkUp' ? 'No spare seat for walk-ups.' : 'Send the student to the next vehicle of this slot.'}</div>}
        </div>
      )}

      {camera ? <Camera onScan={(t) => scan(t)} /> : <button className="primary" onClick={() => setCamera(true)}>Start camera</button>}
      {mode === 'ticket'
        ? <button onClick={simulate}>Simulate scan (next booked student)</button>
        : (
          <form className="row" onSubmit={(e) => { e.preventDefault(); scan(typed, 'walkUp'); setTyped('') }}>
            <input placeholder="Student ID, e.g. TP123456" value={typed} onChange={(e) => setTyped(e.target.value)} />
            <button className="primary" type="submit">Board</button>
          </form>
        )}
    </div>
  )
}

/** Camera QR reader. Needs HTTPS (or localhost). */
function Camera({ onScan }: { onScan: (text: string) => void }) {
  const cb = useRef(onScan)
  cb.current = onScan
  const [err, setErr] = useState('')
  useEffect(() => {
    const qr = new Html5Qrcode('qr-reader')
    const started = qr.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, (t) => cb.current(t), () => {})
    started.catch((e) => setErr(String(e)))
    return () => { started.then(() => qr.stop()).catch(() => {}) }
  }, [])
  return <div>{err && <p className="bad small">Camera: {err}</p>}<div id="qr-reader" className="reader" /></div>
}
