// Generates src/data/history.json: simulated demand (students who wanted the slot) per slot,
// for the last 5 weeks, Mon..Fri. Deterministic (seeded) so reruns give the same file.
import { readFileSync, writeFileSync } from 'node:fs'

const tt = JSON.parse(readFileSync('src/data/timetable.json', 'utf8'))
let seed = 42
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

function peakTimes() {
  const out = []
  const toMin = (s) => +s.slice(0, 2) * 60 + +s.slice(3)
  for (let m = toMin(tt.peakWindows.from); m < toMin(tt.peakWindows.to); m += tt.peakWindows.minutes)
    out.push(`${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  return out
}

// typical demand by route and time of day; dow 0=Mon..4=Fri
function typical(route, hhmm, dow) {
  const h = +hhmm.slice(0, 2) + +hhmm.slice(3) / 60
  let d
  if (h < 9) d = route === 'R2' ? 38 : 6 // morning: everyone heads to campus
  else if (h < 15) d = 14
  else if (h < 17) d = route === 'R1' ? 26 : 12
  else if (h < 19) d = route === 'R1' ? 44 : 30
  else d = 9
  if (route === 'R2' && hhmm === '17:30') d = 54 // the famous full slot
  if (dow === 4 && h >= 13) d *= 0.45 // Friday afternoon is quiet
  return d
}

const keys = []
for (const [routeId, r] of Object.entries(tt.routes))
  for (const hhmm of [...peakTimes(), ...r.departures]) keys.push([routeId, hhmm])

const slots = {}
for (const [routeId, hhmm] of keys)
  slots[`${routeId}_${hhmm.replace(':', '')}`] = Array.from({ length: 5 }, () =>
    Array.from({ length: 5 }, (_, dow) => Math.max(0, Math.round(typical(routeId, hhmm, dow) * (0.85 + rand() * 0.3)))))

writeFileSync('src/data/history.json', JSON.stringify({
  note: 'Simulated demand. slots[routeId_HHmm][week 0=oldest..4=last week][dow 0=Mon..4=Fri]',
  slots,
}, null, 0))
console.log(`wrote ${keys.length} slots`)
