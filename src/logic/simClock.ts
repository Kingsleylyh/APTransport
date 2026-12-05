import { useEffect, useState } from 'react'
import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { db } from '../firebase'

export type SimClock = {
  realStartMs: number
  simStartMs: number
  speed: number
  paused: boolean
  /** slow-down scenario: sim-time range in which the route's slowStretchKm runs at 30% speed */
  slowdown?: { from: number; to: number } | null
}

/** Paused clocks keep simStartMs as the frozen time; office sets it when pausing. */
export const simNowOf = (c: SimClock, realNow = Date.now()) =>
  c.paused ? c.simStartMs : c.simStartMs + (realNow - c.realStartMs) * c.speed

/** Live sim clock + simNow, re-rendered every real second. clock is null until loaded. */
export function useSimClock() {
  const [clock, setClock] = useState<SimClock | null>(null)
  const [, tick] = useState(0)
  useEffect(() => onSnapshot(doc(db, 'simClock', 'current'), (s) => setClock(s.exists() ? (s.data() as SimClock) : null)), [])
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return { clock, simNow: clock ? simNowOf(clock) : null }
}

/** Office: change the clock while keeping the current sim time continuous. */
export async function setClock(c: SimClock | null, patch: Partial<SimClock> & { simAt?: number }) {
  const { simAt, ...rest } = patch
  const base = c ?? { realStartMs: Date.now(), simStartMs: Date.now(), speed: 30, paused: false, slowdown: null }
  const next: SimClock = { ...base, ...rest, realStartMs: Date.now(), simStartMs: simAt ?? simNowOf(base) }
  await setDoc(doc(db, 'simClock', 'current'), next)
}
