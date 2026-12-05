# APTransport — Web App Spec

> **For AI assistants:** this file is the single source of truth for the web app. Read all of it before writing code. Every decision in "Decisions" is final unless this file changes. Use the words in "Glossary" exactly. Detailed requirements live in `.kiro/specs/aptransport-webapp/`.

- **Scope:** web app development only (frontend + Firebase backend).
- **Theme:** Smart Mobility & Campus Life (APU shuttle).
- **One-line summary:** live bus positions and ETAs on a map, seat booking that guarantees a ride, automatic boarding by QR scan, a simulated demand forecast with vehicle advice, and a stats panel showing where the campus needs more capacity.

## 1. Problems the app addresses

| # | Problem | Evidence |
|---|---|---|
| P1 | APU shuttles have live GPS, but students see a **fixed timetable**, so ETAs are wrong. | APU says buses may not follow the schedule at peak times, and there is no timetable from 7.30–8.45 am ([APU notice, Apr 2025](https://publicwebsite-media.apu.edu.my/assets/2025-03/APU-SHUTTLE-SERVICES-WEF-20250403.pdf)). |
| P2 | **No queue system.** Boarding is first come, first served and seats aren't guaranteed ([APU shuttle page](https://apu.edu.my/life-apu/student-services/guide-new-apu-students/transport)). | Same notice. |
| P3 | **The fleet doesn't match demand.** The same vehicles run whether a slot has 80 students or 8, and the campus has no data on unmet demand. | Same notice: a full bus simply departs. |

## 2. Glossary

| Term | Meaning |
|---|---|
| **Stop** | A shuttle pickup point (e.g. APU campus, LRT Bukit Jalil, accommodation). |
| **Route** | The fixed road path a vehicle drives between stops, drawn as a line on the map. APU has 2; a vehicle stays on its assigned route. **R1 APU → LRT** (2.6 km): Jalan Teknologi 6 › Jalan Teknologi 2 › Lebuhraya KL–Seremban › Lebuhraya Shah Alam › Jalan Merah Caga. **R2 LRT → APU** (4.0 km): Jalan Merah Caga › Jalan Barat › Lebuhraya Bukit Jalil › Lebuhraya KL–Seremban › Jalan Teknologi 8 › Jalan Teknologi 6. Paths from OSM/OSRM in `routes.json`. |
| **Vehicle** | A **bus** (40 seats, *confirm with APU*) or a **van** (12 seats, *confirm with APU*). |
| **Slot** | What a student books. Off-peak: one timetable departure (e.g. 2:30 pm). Peak (7.30–8.45 am, no timetable): a 15-minute window (e.g. 7:30–7:45). |
| **Slot departure** | When the last vehicle of the slot leaves the stop: `start` for an off-peak slot, `end` of the window for a peak slot. Vehicles depart automatically, driven by the sim clock. |
| **Booking** | A seat reserved for one slot. Shown to the student as a QR code that encodes the booking ID. |
| **Full slot** | A slot where bookings = all seats of its planned vehicles. No seats are held back for walk-ins. |
| **Full-slot tap** | A student tapping a full slot. Recorded with the student's **slot reason** and whether an alternative slot was booked. |
| **Slot reason** | Why the student wanted that slot, picked from a short list (section 5). Optional. |
| **Unmet demand** | Full-slot taps where the student did **not** book an alternative slot. |
| **Walk-in** | A student without a booking who boards into seats left over. Walk-ins are **not scanned and not recorded**. |
| **Booked lane / Walk-in lane** | The two lines at a stop. The booked lane boards first (scanned); walk-ins board after, without scanning. |
| **Scanner** | A device at the vehicle door, logged in with a `scanner` account, that reads QR codes with its camera. |
| **Boarding scan** | The Scanner reading a ticket QR and validating it in one Firestore transaction. |
| **Seat counter** | Seats left on a vehicle = seats − boardings so far. Shown on the Scanner screen. |
| **Boarding window** | The time during which scans are accepted: from `slotDeparture − 10 min` until the vehicle departs. |
| **Missed** | A booking with no boarding after the slot departure. **Derived**, never stored. |
| **Ban** | No booking for 24 h after 3 misses within 7 days, starting at the third miss. Walking in is still allowed. **Derived**, never stored. |
| **Forecast** | The simulated prediction of riders per slot (section 7). Labelled "simulated" in the UI. |
| **Peak slot** | A slot the forecast expects to need more seats than are scheduled. |
| **Vehicle advice** | The suggestion made from the forecast, e.g. "add 1 van". |
| **Stats panel** | The Office screen with analytics for campus decisions (section 8.2). |
| **Sim clock** | The one shared simulated time all devices follow (section 8.3). |
| **ETA** | Minutes until a vehicle reaches a stop (section 6). |

## 3. Decisions (final)

1. **Scope:** live map + ETA, booking, automatic QR boarding, simulated forecast, stats panel. Road congestion and route switching are dropped.
2. **All data is simulated:** timetable, routes, vehicles, students, history, and the passing of time. The live APU GPS feed is future work.
3. **Booking only, no ASAP queue.** Booking opens **24 h before** the slot and closes **30 min before**. Students can cancel for free until booking closes. One active booking per student.
4. **No seat cap for the slot.** A slot can be fully booked. Seats left by misses, or a vehicle that isn't full, go to walk-ins.
5. **Two lanes at each stop.** The booked lane boards first and is scanned. Walk-ins are not scanned (decision 15).
6. **Fully automated boarding and misses.** Vehicles depart at slot time, with no driver action. There are no Depart or Call walk-ins buttons. A booking with no boarding after the slot departure is a miss.
7. **Misses and bans are derived.** One pure function computes `missedAt` and `bannedUntil` from a student's bookings and boardings and the sim clock. Every screen uses it. No user document is written for a miss or ban.
8. **Full slot → suggest alternatives + ask why.** Every full-slot tap is recorded for the stats panel.
9. **AI is a dummy prototype.** The forecast is a small hardcoded TypeScript function (a lookup table plus adjustments). It has the same inputs and outputs a real model would have, so a model can replace it later. No ML training, no Python, no `model.json`.
10. **Forecast timing:** the forecast and advice can change until **30 min before** the slot, then they are **Final**.
11. **Three roles:** **student**, **scanner**, **office**. The role decides which screens a user sees.
12. **Backend = Firebase only:** Auth (email + password), Firestore, Hosting, security rules. No server code, no Cloud Functions, no Blaze plan. All logic runs in the browser.
13. **Stack:** React + Vite (TypeScript), phone-sized layout, Leaflet + OpenStreetMap, `qrcode.react` for ticket QR, `html5-qrcode` (or similar) for camera scanning.
14. **Real camera scanning is in scope.** It needs HTTPS (Firebase Hosting provides it). A **Simulate scan** button boards the next unscanned booking of the slot, for reliable demos.
15. **Walk-ins are not tracked.** Only booked students are scanned. Walk-ins board into leftover seats at the door's discretion and leave no record, so the seat counter counts scanned (booked) riders only.
16. **Time zone:** all times are Malaysia time (UTC+8, no DST). The "day" of a slot is its date in UTC+8. Store times as epoch ms.
17. **Slot IDs:** `{yyyy-mm-dd}_{routeId}_{stopId}_{HHmm}` (e.g. `2026-12-07_R1_LRT_1730`). A slot is one departure (or peak window) from one stop on one route. `start`/`end` are epoch ms.
18. **Multiple vehicles per slot:** a booking is for the slot, not a vehicle. It may board any vehicle in `slots.vehicleIds`. **Bus full** means that vehicle's `trips.boardedCount = seats`; the Scanner then points the student to the next vehicle of the slot.
19. *(removed: walk-up ID scanning)*
20. **Known demo shortcuts:** the seat cap is checked in the client before `addDoc`, so two students taking the last seat at the same instant can overbook by one. Rules cannot stop a student from booking outside the window or while banned. Acceptable for the prototype.

## 4. Roles and screens

| Role | Screens | Priority |
|---|---|---|
| **All** | Login (email + password). The role picks the home screen. | Must |
| **Student** | **Map:** OSM map, both routes with direction arrows, stops, moving vehicles; tap a stop → ETA of the next vehicles. **Book:** slot list with seats left, "Book" (greyed out when closed or banned), "Full" opens the full-slot sheet. **My ticket:** booking QR, Cancel, ban notice. | Must |
| **Office** | **Forecast:** today's slots with forecast riders (marked simulated), "usually peak" badge, `Changing` / `Final`, scheduled vehicles, advice, Prepare / Approve. **Stats:** see 8.2. **Demo controls:** jump sim clock, play/pause, speed, slow-down scenario, reset demo data. | Must |
| **Scanner** | **Bus Scanner:** pick the vehicle, camera view, **Simulate scan**, last result and seat counter (booked riders). Booked tickets only. | Must |

**Design:** clean, phone-sized (about 390 px wide; centred on desktop), one main action per screen, large readable ETA and seat numbers. Colours follow APSpace's light theme (taken from its live stylesheet): primary `#2a83ff` (`#1f6fe0` for text and buttons, for 4.5:1 contrast), background `#f8f8f8`, white cards with a 15 px radius, white tab bar, system font. Tokens live in `src/index.css`. Logo: `public/logo-wide.png` (cropped from `public/Logo.png`); icons are inline Lucide SVGs in `src/ui.tsx`, never emoji. Map attribution "© OpenStreetMap contributors" must be visible.

## 5. Booking and boarding rules (exact)

Let `seatsPlanned` = total seats of the vehicles planned for a slot (after any approved advice).

**Booking**
- Can book when: `slotTime − 24 h ≤ simNow ≤ slotTime − 30 min`, bookings < `seatsPlanned`, the student has no other active booking, and the student isn't banned.
- Can cancel free while booking is open. After that, cancel is not possible; not boarding counts as a miss.
- If the office approves an extra vehicle before booking closes, `seatsPlanned` goes up and a full slot can reopen.
- The seat cap is enforced in the client; Firestore rules cannot count documents.

**Full-slot tap** (bookings = `seatsPlanned`)
1. Show: "5:30 pm is full." plus up to 2 alternatives: the nearest **earlier** and **later** slot on the same route with free seats and booking still open, e.g. "5:15 pm · 8 seats".
2. Ask "Why this slot?" (optional, one tap): `Class ends just before` · `Running late` · `Only time that fits my day` · `Other` (free text) · `Skip`.
3. Save a `fullSlotTaps` document with the reason and which alternative was booked (none = unmet demand).

**Boarding** (Scanner screen)
1. The Scanner reads a ticket QR (booking ID). One Firestore transaction checks: the booking exists, is `active`, belongs to the slot of this Scanner's vehicle, is not already boarded, `simNow` is inside the boarding window, and seats are left.
2. Results: **Boarded**, **Wrong slot** (shows the student's slot), **Already boarded**, **Bus full**, **Not booked**, **Not boarding now** (outside the boarding window).
3. On success the transaction sets the booking to `boarded`, creates the `boardings` document and increments the trip's `boardedCount`.
4. **Walk-ins** are not scanned or recorded (decision 15).
5. Vehicles depart automatically at their departure time. No human action.

**Derived miss and ban** (one pure function, `deriveMissBan(bookings, boardings, simNow)`)
- A booking is **missed** if its status is still `active` and `simNow` is past its `departAt` (the slot departure, copied onto the booking at creation). Boarding sets `boarded` in the same transaction that writes the boarding, so status alone is enough. Miss time = slot departure.
- 3 misses within any 7 days → ban from the third miss time until +24 h. The miss count restarts after the ban ends.
- Signature as built: `deriveMissBan(bookings, simNow)` in `src/logic/missBan.ts`. Output: `{ missedAt: number[], bannedUntil?: number }` (`bannedUntil` only while the ban is still running). Used by the ticket, Book button, stats and the Office.

## 6. ETA (exact)

```
avgSpeedKmh = average speed of the vehicle over the last 5 sim-minutes   // use 20 km/h if it just started
etaMin      = (remainingKmAlongRouteToStop / avgSpeedKmh) × 60 + 1 × stopsBeforeIt   // 1 min dwell per stop on the way
```

- The ETA uses the vehicle's own recent speed, so the slow-down scenario shows up in it.
- Show ETA rounded to whole minutes; show "Arriving" when under 1 min.

## 7. Demand forecast (simulated)

**What it does:** estimates riders per slot so the app can show which slots are usually peak and advise vehicles. It is a **hardcoded function**, not a trained model. The UI labels it "simulated".

**Function:** `forecastRiders(input) → number` in `src/ai/forecast.ts`.
- **Inputs:** day of week, slot time, stop, route (→ lookup table of typical riders, e.g. Mon–Thu 5–6 pm high, Friday afternoon low); bookings so far, hours until the slot, full-slot taps so far for this slot (→ adjustment).
- **Output:** forecast riders, an integer ≥ 0.
- Same inputs and outputs as a real model, so a model can replace it later.

**Vehicle advice** (plain rule)

```
need = ceil(forecastRiders × 1.1)        // 10% safety margin
plan the fewest vehicles whose seats ≥ need, preferring buses, then one van for a remainder ≤ 12
compare with the scheduled vehicles for the slot → advice
```

Examples:
- `5:30 pm · LRT → APU · usually peak · forecast 46 (simulated) · scheduled 1 bus → Add 1 van` (need 51 = 40 + 11)
- `3:00 pm · APU → LRT · forecast 9 · scheduled 1 bus → Use 1 van instead of the bus`
- `4:00 pm · forecast 31 · scheduled 1 bus → No change`

**Timing:** recomputed on every booking, cancel and full-slot tap from 24 h before the slot. Labelled `Changing` until `slotTime − 30 min`, then `Final`. The office can **Prepare** any time and **Approve** at or before final. Approved vehicles update `slots.vehicleIds`.

## 8. Web app

### 8.1 Project layout

```
src/
  firebase.ts        # init app, auth, db from VITE_FIREBASE_* env vars
  data/              # routes.json, stops.json, timetable.json, vehicles.json, history.json, index.ts (typed access)
  ai/forecast.ts     # dummy forecast + vehicle advice
  logic/             # time.ts (UTC+8), simClock.ts, slots.ts (booking rules), missBan.ts, vehicles.ts (position + ETA), boarding.ts (scan transactions)
scripts/gen-history.mjs  # regenerates history.json
  screens/           # student, scanner, office
firestore.rules  firestore.indexes.json  firebase.json  .firebaserc
.env.example  .env.local (not committed)
```

### 8.2 Stats panel (Office)

1. **Peak heatmap:** day of week × slot time, coloured by average riders (from `history.json`). A CSS grid is enough.
2. **Unmet demand per slot:** full-slot taps and how many found no alternative, last 4 weeks.
3. **Slot reasons:** share of each reason per busy slot.
4. **Missed bookings per slot:** missed bookings and boarded count, for today's slots (misses are derived).
5. **Recommendations:** if a slot was full on ≥ 3 of the last 5 same weekdays **and** had ≥ 10 unmet demand, show e.g. "Add a permanent bus at 5:30 pm Mon (LRT → APU): full 4 of last 5 Mondays, 37 students found no seat, 60% said their class ends just before."

Charts can be plain bars; no chart library needed.

### 8.3 Simulation

- **Sim clock** (Firestore `simClock/current`): `{ realStartMs, simStartMs, speed, paused, slowdown? }`. Every device computes `simNow = simStartMs + (Date.now() − realStartMs) × speed`. Default speed 30. The Office demo controls update this document. When paused, `simNow` stays at the paused value.
- **Vehicle positions are computed, not stored:** from the sim clock, the timetable and the route line. Vehicles depart automatically at their departure time.
- **Slow-down scenario:** `simClock.slowdown = { from, to }` (sim ms). In that range, vehicles on R2's `slowStretchKm` (km 1.0–2.5, Lebuhraya Bukit Jalil) move at 30% of the 25 km/h cruise speed, so the ETA visibly updates.
- **Static data files** (in the app, not Firestore): `routes.json`, `stops.json`, `timetable.json`, `vehicles.json`, `history.json` (hand-written or script-generated dummy history).
- **Reset demo data** (Office button, no admin key): writes demo students, today's slots, bookings (5:30 pm already full) and one student with 2 derived misses.

### 8.4 Firestore collections

| Collection | Document | Written by |
|---|---|---|
| `users/{uid}` | `{ name, studentId?, role: 'student' \| 'scanner' \| 'office' }` | Office (reset); manual for the 3 demo accounts |
| `slots/{id}` | `{ stopId, routeId, start, end?, vehicleIds: string[] }` (omit `end` off-peak; never `null`) | Office (reset, approve) |
| `bookings/{id}` | `{ uid, slotId, status: 'active' \| 'cancelled' \| 'boarded', createdAt, departAt }` (rules check `departAt` = slot departure) | Student (create, cancel), Scanner (set `boarded`) |
| `boardings/{id}` | `{ vehicleId, slotId, uid?, studentId, at }` | Scanner |
| `trips/{slotId_vehicleId}` | `{ boardedCount }` | Scanner (in the boarding transaction) |
| `fullSlotTaps/{id}` | `{ uid, slotId, at, reason?, otherText?, bookedSlotId? }` | Student |
| `adviceApprovals/{slotId}` | `{ status: 'prepared' \| 'approved', plan: { bus, van }, at }` | Office |
| `simClock/current` | `{ realStartMs, simStartMs, speed, paused, slowdown?: { from, to } \| null }` | Office |

`missedAt` and `bannedUntil` are not stored anywhere.

**Security rules (basic):** must be signed in to read. Students may only create/cancel their own bookings and create their own full-slot taps. Only scanners write `boardings` and `trips`, and may only change a booking from `active` to `boarded`. Only office writes `slots`, `adviceApprovals`, `simClock`, user docs, and seed data. Role is read from `users/{request.auth.uid}.role`.

### 8.5 Setup

The Firebase project already exists in the cloud with Authentication (Email/Password), Firestore and Hosting enabled.

1. Create the Vite + React + TypeScript app in this repo and install `firebase`, `leaflet`, `react-leaflet`, `qrcode.react`, `html5-qrcode`.
2. Register a **Web app** in the Firebase console and copy the config into `.env.local` (`VITE_FIREBASE_API_KEY`, `..._AUTH_DOMAIN`, `..._PROJECT_ID`, `..._STORAGE_BUCKET`, `..._MESSAGING_SENDER_ID`, `..._APP_ID`). Commit `.env.example` with empty values.
3. In **Authentication**, add 3 demo users (student, scanner, office). Passwords are shared outside git.
4. Create the 3 `users/{uid}` documents with roles **by hand in the Firestore console** (rules only let an office user write `users`, so the first office doc must be made manually). The student doc also needs `studentId`. Firestore region should be `asia-southeast1` if not yet chosen.
5. `npm install -g firebase-tools` → `firebase login` → `firebase use <project-id>` (writes `.firebaserc`) → configure `firebase.json` (public dir `dist`, SPA rewrite to `/index.html`, rules and indexes paths) → `firebase deploy --only firestore:rules,firestore:indexes` → `npm run build` → `firebase deploy --only hosting`.

No map API key is needed (OpenStreetMap).

## 9. Out of scope

- Real APU GPS feed, real APSpace login (future).
- Server code, Cloud Functions, nightly retraining, Blaze plan.
- ML model training or any Python tooling.
- Sign-up screen, password reset.
- Road congestion monitoring, route switching.
- ASAP / virtual queue for walk-ins.
- Waitlist alerts when a full slot reopens.
- Push notifications (show in-app banners instead).
- Payments (the shuttle is free).

## 10. Task plan

Status: `[x]` done, `[ ]` to do. Each task ends with `npm run build` passing; logic tasks also add a small Vitest test (`npm test`).

### Phase 0 — Firebase and project setup
- [x] **B0.1** Vite + React + TS app at repo root; deps installed (`firebase`, `leaflet`, `react-leaflet`, `qrcode.react`, `html5-qrcode`, `vitest`).
- [x] **B0.2** `src/firebase.ts`, `.env.example`, `firebase.json` (hosting `dist`, SPA rewrite), `firestore.rules`, `firestore.indexes.json`.
- [x] **B0.3** Login screen that shows the signed-in user's role (smoke test for Auth + Firestore).
- [x] **B0.4** *(manual)* `firebase login --reauth` → `firebase use --add <project-id>` (writes `.firebaserc`).
- [x] **B0.5** *(manual)* Register the Web app, fill `.env.local`, create 3 Auth users + `users/{uid}` docs (setup step 3–4).
- [x] **B0.6** `firebase deploy --only firestore:rules,firestore:indexes`; log in with each demo account and see the right role.
- [x] **B0.7** `npm run build && firebase deploy --only hosting`; open the HTTPS URL on a phone.

### Phase 1 — Static data and pure logic (`src/data`, `src/logic`, `src/ai`)
- [x] **L1** Static data: `stops.json`, `routes.json` (2 routes, real OSM road paths), `vehicles.json`, `timetable.json` (off-peak departures + peak windows), `history.json` (script-generated 4+ weeks of riders per slot).
- [x] **L2** `simClock.ts`: `simNow(clock)` + `useSimNow()` hook subscribing to `simClock/current`.
- [x] **L3** `slots.ts`: slot departure, booking window open/closed, `seatsPlanned`, seats left, nearest earlier/later alternatives. *(test)*
- [x] **L4** `missBan.ts`: `deriveMissBan(bookings, boardings, simNow)`. *(test: 2 misses, 3 misses → ban, reset after ban)*
- [x] **L5** `vehicles.ts`: vehicle position along route at `simNow` (incl. slow-down stretch at 30%), `etaMin` per section 6. *(test)*
- [x] **L6** `ai/forecast.ts`: `forecastRiders(input)` + `vehicleAdvice(forecast, scheduled)`. *(test: the 3 examples in section 7)*
- [x] **L7** `boarding.ts`: one boarding transaction for ticket scans, returning one of the 6 results.

### Phase 2 — Shell and Student screens
- [x] **F1** App shell: role router, bottom tab bar per role, sign-out, in-app banner area.
- [x] **F2** Student **Map**: Leaflet + OSM (visible attribution), routes with arrows, stops, moving vehicles; tap stop → next ETAs.
- [x] **F3** Student **Book**: slot list with seats left, Book (disabled when closed / banned / has booking), Full → full-slot sheet (alternatives + reason, writes `fullSlotTaps`).
- [x] **F4** Student **My ticket**: QR of booking ID, Cancel while open, ban / miss notice.

### Phase 3 — Scanner
- [x] **F5** Bus Scanner: pick vehicle (from current slots), camera scan via `html5-qrcode`, **Simulate scan**, last result, seat counter.

### Phase 4 — Office
- [x] **F6** Demo controls: jump clock, play/pause, speed, slow-down scenario toggle, **Reset demo data** (seed per 8.3).
- [x] **F7** Forecast: today's slots, forecast (simulated), usually-peak badge, Changing/Final, scheduled vehicles, advice, Prepare/Approve (writes `adviceApprovals`, updates `slots.vehicleIds`).
- [x] **F8** Stats: heatmap, unmet demand, slot reasons, missed bookings, recommendations (section 8.2).

### Phase 5 — Finish
- [x] **D1** Run the full demo script on 3 devices (student phone, scanner phone, office laptop) against the deployed site; fix what breaks.
- [x] **D2** Composite indexes: none needed (the app only listens to whole collections).

