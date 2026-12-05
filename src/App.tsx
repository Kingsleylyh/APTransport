import { useEffect, useState } from 'react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db } from './firebase'
import { LiveProvider, useLive, type Me } from './live'
import { currentBooking, inBoardingWindow } from './logic/slots'
import { fmtTime } from './logic/time'
import MapScreen from './screens/student/MapScreen'
import BookScreen from './screens/student/BookScreen'
import TicketScreen from './screens/student/TicketScreen'
import ScannerScreen from './screens/scanner/ScannerScreen'
import ForecastScreen from './screens/office/ForecastScreen'
import StatsScreen from './screens/office/StatsScreen'
import DemoScreen from './screens/office/DemoScreen'

const TABS = {
  student: { Map: MapScreen, Book: BookScreen, 'My ticket': TicketScreen },
  scanner: { Scanner: ScannerScreen },
  office: { Forecast: ForecastScreen, Stats: StatsScreen, Demo: DemoScreen },
} as const

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState('')

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setUser(u)
    setMe(null)
    if (!u) return
    const snap = await getDoc(doc(db, 'users', u.uid))
    if (snap.exists()) setMe({ uid: u.uid, ...snap.data() } as Me)
    else setError('No users/{uid} document for this account')
  }), [])

  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setError('')
    try {
      await signInWithEmailAndPassword(auth, String(f.get('email')), String(f.get('password')))
    } catch {
      setError('Wrong email or password')
    }
  }

  if (user === undefined) return <main className="app center">Loading…</main>
  if (!user) return (
    <main className="app center">
      <h1 className="brand">APTransport</h1>
      <p className="muted">APU shuttle · live ETAs · guaranteed seats</p>
      <form onSubmit={login} className="stack">
        <label>Email <input name="email" type="email" autoComplete="username" required /></label>
        <label>Password <input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="primary" type="submit">Log in</button>
      </form>
      {error && <p role="alert" className="bad">{error}</p>}
    </main>
  )
  if (!me) return <main className="app center">{error ? <p role="alert" className="bad">{error}</p> : 'Loading…'}</main>
  return <LiveProvider me={me}><Shell /></LiveProvider>
}

function Shell() {
  const { me, clock, now, slots, bookings } = useLive()
  const tabs = TABS[me.role]
  const names = Object.keys(tabs) as (keyof typeof tabs)[]
  const [tab, setTab] = useState(names[0])
  const Screen = tabs[tab] as () => React.ReactNode

  const mine = me.role === 'student' ? currentBooking(bookings.filter((b) => b.uid === me.uid), now) : undefined
  const mySlot = mine && slots.find((s) => s.id === mine.slotId)
  const boarding = mySlot && inBoardingWindow(mySlot, now)

  return (
    <div className="app shell">
      <header className="top">
        <b>APTransport</b>
        <span className="clock" title="Simulated time">
          {clock ? <>{new Date(now).toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kuala_Lumpur' })} · {fmtTime(now)}{clock.paused ? ' ⏸' : ` ×${clock.speed}`}</> : 'No sim clock'}
        </span>
        <button className="link" onClick={() => signOut(auth)} aria-label="Log out">Log out</button>
      </header>
      {!clock && <div className="banner warn">No demo data yet. {me.role === 'office' ? 'Open Demo → Reset demo data.' : 'Ask the office to reset demo data.'}</div>}
      {boarding && <div className="banner good" onClick={() => setTab('My ticket' as never)}>Your {fmtTime(mySlot.start)} shuttle is boarding now. Show your ticket.</div>}
      <main className="content" key={tab}><Screen /></main>
      {names.length > 1 && (
        <nav className="tabs">
          {names.map((n) => <button key={n} className={n === tab ? 'on' : ''} onClick={() => setTab(n)}>{n}</button>)}
        </nav>
      )}
    </div>
  )
}
