import { useEffect, useState } from 'react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db } from './firebase'
import { LiveProvider, useLive, type Me } from './live'
import { currentBooking, inBoardingWindow, slotLabel } from './logic/slots'
import { fmtTime } from './logic/time'
import { Icon, NavContext, Toaster, type IconName } from './ui'
import MapScreen from './screens/student/MapScreen'
import BookScreen from './screens/student/BookScreen'
import TicketScreen from './screens/student/TicketScreen'
import ScannerScreen from './screens/scanner/ScannerScreen'
import ForecastScreen from './screens/office/ForecastScreen'
import StatsScreen from './screens/office/StatsScreen'
import DemoScreen from './screens/office/DemoScreen'

type Tab = { id: string; label: string; title: string; icon: IconName; Screen: () => React.ReactNode }
const TABS: Record<Me['role'], Tab[]> = {
  student: [
    { id: 'map', label: 'Map', title: 'Live map', icon: 'map', Screen: MapScreen },
    { id: 'book', label: 'Book', title: 'Book a seat', icon: 'calendar', Screen: BookScreen },
    { id: 'ticket', label: 'Ticket', title: 'My ticket', icon: 'ticket', Screen: TicketScreen },
  ],
  scanner: [{ id: 'scan', label: 'Scanner', title: 'Bus scanner', icon: 'scan', Screen: ScannerScreen }],
  office: [
    { id: 'forecast', label: 'Forecast', title: 'Demand forecast', icon: 'trend', Screen: ForecastScreen },
    { id: 'stats', label: 'Stats', title: 'Campus stats', icon: 'chart', Screen: StatsScreen },
    { id: 'demo', label: 'Demo', title: 'Demo controls', icon: 'sliders', Screen: DemoScreen },
  ],
}

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setUser(u)
    setMe(null)
    if (!u) return
    const snap = await getDoc(doc(db, 'users', u.uid))
    if (snap.exists()) setMe({ uid: u.uid, ...snap.data() } as Me)
    else setError('This account has no role yet. Ask the office to add it.')
  }), [])

  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setError('')
    setBusy(true)
    try {
      await signInWithEmailAndPassword(auth, String(f.get('email')), String(f.get('password')))
    } catch {
      setError('Wrong email or password. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (user === undefined || (user && !me && !error)) return <main className="app splash"><img src="/logo-wide.png" alt="APTransport" className="splash-logo" /><span className="spinner dark" aria-label="Loading" /></main>
  if (!user || !me) return (
    <main className="app login">
      <div className="login-hero">
        <img src="/logo-wide.png" alt="APTransport logo" className="login-logo" />
        <h1>APTransport</h1>
        <p>Live shuttle times and guaranteed seats for APU students.</p>
      </div>
      <form onSubmit={login} className="card stack">
        <label>Email<input name="email" type="email" autoComplete="username" inputMode="email" placeholder="you@apt.com" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="field-error"><Icon name="alert" size={16} />{error}</p>}
        <button className="primary block" type="submit" disabled={busy}>{busy && <span className="spinner" aria-hidden="true" />}Log in</button>
        {user && <button type="button" className="link" onClick={() => signOut(auth)}>Use another account</button>}
      </form>
      <p className="muted small center">Demo accounts: student, scanner and office.</p>
    </main>
  )
  return <LiveProvider me={me}><Shell /><Toaster /></LiveProvider>
}

function Shell() {
  const { me, clock, now, slots, bookings } = useLive()
  const tabs = TABS[me.role]
  const [tabId, setTabId] = useState(tabs[0].id)
  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0]

  const mine = me.role === 'student' ? currentBooking(bookings.filter((b) => b.uid === me.uid), now) : undefined
  const mySlot = mine && slots.find((s) => s.id === mine.slotId)
  const boarding = mySlot && inBoardingWindow(mySlot, now)

  return (
    <NavContext.Provider value={setTabId}>
      <div className="app shell">
        <header className="appbar">
          <img src="/logo-wide.png" alt="APTransport" className="appbar-logo" />
          <span className="clock-chip" title="Simulated time (demo clock)">
            <Icon name="clock" size={14} />
            {clock ? <>{new Date(now).toLocaleDateString('en-MY', { weekday: 'short', timeZone: 'Asia/Kuala_Lumpur' })} {fmtTime(now)}<span className="speed">{clock.paused ? 'paused' : `×${clock.speed}`}</span></> : 'No clock'}
          </span>
          <button className="icon-btn" onClick={() => signOut(auth)} aria-label="Log out" title="Log out"><Icon name="logout" /></button>
        </header>
        <main className="content">
          <h1 className="page-title">{tab.title}</h1>
          {!clock && <div className="note warn"><Icon name="info" />{me.role === 'office' ? 'No demo data yet. Open Demo and press Reset demo data.' : 'No demo data yet. Ask the office to reset demo data.'}</div>}
          {boarding && tabId !== 'ticket' && (
            <button className="note good action" onClick={() => setTabId('ticket')}>
              <Icon name="bus" /><span>Your {slotLabel(mySlot)} shuttle is boarding now.</span><b>Show ticket</b>
            </button>
          )}
          <tab.Screen key={tab.id} />
        </main>
        {tabs.length > 1 && (
          <nav className="tabbar" aria-label="Main">
            {tabs.map((t) => (
              <button key={t.id} className={t.id === tab.id ? 'on' : ''} aria-current={t.id === tab.id ? 'page' : undefined} onClick={() => setTabId(t.id)}>
                <span className="tab-icon"><Icon name={t.icon} size={22} /></span>{t.label}
              </button>
            ))}
          </nav>
        )}
      </div>
    </NavContext.Provider>
  )
}
