import { useEffect, useRef, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { Html5Qrcode } from 'html5-qrcode'
import { db } from '../../firebase'
import { routeById, vehicleById } from '../../data'
import { useLive } from '../../live'
import { boardBooked, type ScanResult } from '../../logic/boarding'
import { inBoardingWindow, slotDeparture, slotLabel } from '../../logic/slots'
import { MIN, fmtTime } from '../../logic/time'
import { EmptyState, Icon, type IconName } from '../../ui'

const RESULT: Record<ScanResult['kind'], [string, 'good' | 'bad' | 'warn', IconName]> = {
  boarded: ['Boarded', 'good', 'check'], wrongSlot: ['Wrong slot', 'bad', 'x'], alreadyBoarded: ['Already boarded', 'warn', 'alert'],
  busFull: ['Bus full', 'bad', 'x'], notBooked: ['Not booked', 'bad', 'x'], notBoardingNow: ['Not boarding now', 'warn', 'clock'],
}

export default function ScannerScreen() {
  const { now, slots, bookings } = useLive()
  const [pick, setPick] = useState<{ slotId: string; vehicleId: string } | null>(null)
  const [camera, setCamera] = useState(false)
  const [last, setLast] = useState<ScanResult | null>(null)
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

  async function scan(text: string) {
    if (!slot || !pick || busy.current) return
    if (text === lastCode.current.text && Date.now() - lastCode.current.at < 3000) return // camera reads each code many times
    lastCode.current = { text, at: Date.now() }
    busy.current = true
    try {
      setLast(await boardBooked(text.trim(), slot, pick.vehicleId, now))
      navigator.vibrate?.(60)
    } catch (e) {
      console.error(e)
      setLast({ kind: 'notBooked' })
    } finally {
      busy.current = false
    }
  }

  function simulate() {
    const next = slot && bookings.find((b) => b.slotId === slot.id && b.status === 'active')
    if (next) scan(next.id)
    else setLast({ kind: 'notBooked' })
  }

  if (!pick || !slot || !inBoardingWindow(slot, now)) return (
    <div className="stack">
      {pick && <div className="note warn"><Icon name="bus" />That vehicle has departed. Pick the next one.</div>}
      <p className="muted">Choose the vehicle this device is on.</p>
      {open.length === 0 && (
        <EmptyState icon="clock" title="No vehicle is boarding now">
          {soon && <span className="muted small">Next boarding opens at {fmtTime(slotDeparture(soon) - 10 * MIN)} ({slotLabel(soon)} · {routeById(soon.routeId).name}).</span>}
        </EmptyState>
      )}
      {open.flatMap((s) => s.vehicleIds.map((v) => (
        <button key={s.id + v} className="card list-row pick" onClick={() => { setPick({ slotId: s.id, vehicleId: v }); setLast(null) }}>
          <span className="avatar" style={{ background: routeById(s.routeId).color }}><Icon name="bus" size={18} /></span>
          <span className="grow left"><b>{vehicleById(v).name}</b><span className="muted small block">{routeById(s.routeId).name} · {slotLabel(s)}</span></span>
          <Icon name="arrow" />
        </button>
      )))}
    </div>
  )

  const seats = vehicleById(pick.vehicleId).seats
  const left = Math.max(0, seats - boarded)
  const res = last && RESULT[last.kind]
  return (
    <div className="stack">
      <div className="card list-row">
        <span className="avatar" style={{ background: routeById(slot.routeId).color }}><Icon name="bus" size={18} /></span>
        <span className="grow"><b>{vehicleById(pick.vehicleId).name}</b><span className="muted small block">{routeById(slot.routeId).name} · {slotLabel(slot)} · departs {fmtTime(slotDeparture(slot))}</span></span>
        <button className="link" onClick={() => { setPick(null); setCamera(false) }}>Change</button>
      </div>

      <div className="card counter">
        <span className="counter-num">{left}</span>
        <span className="grow"><b>seats left</b><span className="muted small block">{boarded} of {seats} booked riders scanned</span></span>
      </div>
      <div className={`meter big ${left === 0 ? 'none' : left / seats < 0.25 ? 'low' : 'ok'}`} aria-hidden="true"><div style={{ width: `${(boarded / seats) * 100}%` }} /></div>

      <div className={`result ${res ? res[1] : 'idle'}`} role="status" aria-live="assertive">
        {res ? <>
          <Icon name={res[2]} size={36} />
          <b>{res[0]}</b>
          {last.kind === 'boarded' && <span>{last.studentId || 'Student'}</span>}
          {last.kind === 'wrongSlot' && <span>Ticket is for {(() => { const s = slots.find((x) => x.id === last.slotId); return s ? `${slotLabel(s)} · ${routeById(s.routeId).name}` : 'another slot' })()}</span>}
          {last.kind === 'busFull' && <span>Send the student to the next vehicle of this slot.</span>}
        </> : <><Icon name="scan" size={36} /><span>Ready to scan booked tickets</span></>}
      </div>

      {camera
        ? <><Camera onScan={(t) => scan(t)} /><button onClick={() => setCamera(false)}>Stop camera</button></>
        : <button className="primary block" onClick={() => setCamera(true)}><Icon name="camera" />Start camera</button>}
      <button className="block" onClick={simulate}><Icon name="scan" />Simulate scan (next booked student)</button>
      <p className="muted small center">Walk-ins board after the booked lane, into leftover seats, without scanning.</p>
    </div>
  )
}

/** Camera QR reader. Needs HTTPS (or localhost). */
function Camera({ onScan }: { onScan: (text: string) => void }) {
  const cb = useRef(onScan)
  useEffect(() => { cb.current = onScan })
  const [err, setErr] = useState('')
  useEffect(() => {
    const qr = new Html5Qrcode('qr-reader')
    const started = qr.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, (t) => cb.current(t), () => {})
    started.catch((e) => setErr(String(e)))
    return () => { started.then(() => qr.stop()).catch(() => {}) }
  }, [])
  return <div>{err && <p className="note bad small"><Icon name="alert" />Camera unavailable: {err}</p>}<div id="qr-reader" className="reader" /></div>
}
