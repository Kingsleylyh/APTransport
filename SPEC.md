# APTransport — Project Spec

> **For AI assistants:** this file is the single source of truth for the project. Read all of it before writing code, slides or scripts. Every decision in "Decisions" is final unless the team changes this file. Use the words in "Glossary" exactly.

- **Hackathon theme:** Smart Mobility & Campus Life
- **Deadline:** 12:00 pm, 6 Dec 2026
- **Must submit:** pitch deck, demo video, working prototype (Hi3D 3D model encouraged)
- **Team:** 4 people

## 1. One-line pitch

APTransport makes the APU shuttle predictable: live ETAs from the bus GPS, seat booking plus an ASAP queue so nobody stands in line, and route choice that reacts to traffic before it jams.

## 2. Problems (with evidence)

| # | Problem | Evidence |
|---|---|---|
| P1 | APU shuttles have live GPS, but students see a **fixed timetable**, so ETAs are wrong. | APU's own shuttle notice says buses may not follow the schedule at peak times, and there is no timetable from 7.30–8.45 am ([APU notice, Apr 2025](https://publicwebsite-media.apu.edu.my/assets/2025-03/APU-SHUTTLE-SERVICES-WEF-20250403.pdf)). Real-time arrival info cut perceived wait by about 13% and actual wait by almost 2 min ([Watkins et al. 2011](https://ideas.repec.org/a/eee/transa/v45y2011i8p839-848.html)), and raised satisfaction ([Ferris et al., CHI 2010](https://homes.cs.washington.edu/%7Eborning/papers/ferris-chi2010-onebusaway.pdf)). |
| P2 | **No queue system.** Boarding is first come, first served, and seats aren't guaranteed ([APU shuttle page](https://apu.edu.my/life-apu/student-services/guide-new-apu-students/transport)). Students can't tell when to join the line, the line gets long, and people skip it. | APU notice above, plus our own survey (section 11). Queue theory: wait time rises **sharply** (not "exponentially") as the line nears bus capacity. |
| P3 | **Bukit Jalil congestion.** Navigation apps react to old data and send everyone to the same detour, which then jams while the first road clears. | Routing apps cause traffic to swing between roads ([Bianchin & Pasqualetti](https://arxiv.org/abs/2003.10018v2)). Delayed traffic info causes self-made jams ([Krall et al.](https://arxiv.org/pdf/2105.11790)). KL drivers lost about 84 h to rush hour in 2025 ([TomTom](https://www.tomtom.com/traffic-index/kuala-lumpur-traffic)). |

Pitch note: do **not** say "Waze only uses user reports". Waze and Google mainly use phone GPS speeds ([explainer](https://motor1.com/features/810030/how-does-google-maps-know-there-is-traffic/)). The real gap is that they **give everyone the same advice and ignore how many cars they already sent**.

## 3. Glossary

| Term | Meaning |
|---|---|
| **Stop** | A shuttle pickup point (e.g. APU campus, LRT Bukit Jalil, accommodation). |
| **Route** | One of APU's **2** road paths between campus and LRT Bukit Jalil. Called Route A and Route B in code. Real road names: *TODO team fills in*. |
| **Segment** | One piece of road inside a route. It has a length and a current speed. |
| **Departure** | One bus trip from a stop. Off-peak departures follow the timetable. |
| **Window** | A 15-minute time slot used for booking at peak (e.g. 7:30–7:45), when there is no timetable. |
| **Booking** | A seat reserved for a specific departure (off-peak) or window (peak). |
| **ASAP queue** | A rolling queue for students who just tap "ASAP". It fills every seat that isn't booked. |
| **Hold time** | The 2 minutes after a bus arrives during which a booked student must scan in. |
| **No-show** | A booked student who doesn't scan within the hold time. |
| **Standby** | The next few students in the ASAP queue, told to be at the stop in case seats are released. |
| **Boarding scan** | Scanning the student's QR ticket (or ID card at the kiosk) at the bus door. Required for everyone. |
| **Kiosk** | A screen at the stop where a student without a phone taps their student ID to join the ASAP queue. |
| **Predicted time** | The rule's estimate of how long a route takes: now + trend + load (section 6). |
| **Congestion level** | Current travel time ÷ free-flow travel time. 1.0 = clear, 2.0 = twice as slow. Shown on the Ops screen. |

## 4. Decisions (final)

1. **The shuttle is the core product; congestion is supporting.** Why: fits "campus life", and one clear story.
2. **Demo uses simulated data.** The live APU GPS feed exists (a known fact), but we can't access it tonight. The pitch says the real version reads it.
3. **Fully digital queue, no physical line.** Two lines would conflict. **Everyone scans to board.**
4. **Booking + ASAP queue.**
   - Off-peak: book a specific departure. Peak (no timetable): book a 15-minute window.
   - One active booking per student.
   - Bookings may take **at most 70% of each bus**. The ASAP queue always gets the rest, otherwise ASAP students never board at peak.
5. **No-show rule:** if a booked student hasn't scanned within **2 minutes** of the bus arriving, the seat goes to the next ASAP / standby student. **3 no-shows in 7 days → booking turned off for 24 h** (ASAP still works).
6. **Join ASAP from anywhere.** The app sends a "leave now" alert based on the student's walking time. No location check.
7. **Kiosk** at the stop for students without a phone.
8. **Congestion does two jobs:** (a) more accurate ETA, (b) tells the driver Route A or Route B.
9. **No cameras in the build.** Data comes from the **shuttle GPS** (every bus measures the roads it drives) plus a **traffic data service** (e.g. Google Routes API / TomTom Traffic Flow) for gaps. Road cameras and routing for city drivers are a **"future scale-up" slide only**.
10. **APSpace integration is a pitch story.** The prototype is a standalone app styled as an APSpace "Shuttle" module.
11. **Stack: Expo (React Native), no backend.** All data is simulated in the app.
12. **Hi3D:** the team models a **smart bus stop** (QR/ID scanner gate, ETA + queue screen, kiosk, a road camera on a pole for the future slide).

## 5. Queue rules (exact)

Let `C` = seats per bus (**default 40, confirm with APU**), `B = floor(0.7 × C)` = max booked seats per bus.

**Booking**
- Off-peak: a departure can take up to `B` bookings.
- Peak: window capacity = `expectedBusesInWindow × B`. A booked student boards the **first bus in their window** that still has booked seats for that window.
- A student can't book if they already hold a booking or booking is turned off for them (Decision 5).

**ASAP queue**
- Ordered by join time. Each student is assigned to a bus in order: bus seats left = `C − bookedOnThatBus`.
- The app shows: "You're on bus #N, arriving in X min."
- **Leave-now alert** at `busEta − walkMinutes − 2 min buffer`.
- **Standby:** the next 5 students after the last assigned one get "Be at the stop — seats may open."

**When a bus arrives at the stop**
1. Hold time starts (2 min). Booked students and assigned ASAP students scan in.
2. At 2 min: unscanned booked seats → no-show recorded → seats go to standby students in queue order.
3. Bus departs when full or when the departure time is reached (peak: when full or after 4 min).
4. ASAP students who missed the bus stay at the front of the queue for the next bus once, then drop to the back.

**Boarding scan result** (scanner screen shows one of these):
- ✅ `Boarded` — valid booking or ASAP ticket for this bus.
- ⏳ `Not your bus — you're on bus #N`
- ❌ `No ticket — join ASAP at the kiosk`

## 6. ETA and route choice (exact)

For each route, every 30 s (simulated):

```
nowTime   = Σ over segments (segment.lengthKm / segment.currentSpeedKmh) × 60     // minutes
trend     = clamp(slopeOf(nowTime over last 10 min) × 10, -5, +5)                 // minutes; negative = clearing up
load      = 0.5 × busesSentOnRouteInLast10Min                                     // minutes
predicted = nowTime + trend + load
```

- **Route choice:** pick the route with the lower `predicted`. If the difference is **< 1 min**, keep the usual route (stops the advice flip-flopping).
- **ETA to a stop** = predicted time of the remaining segments on the chosen route + 1 min dwell per stop on the way.
- **Congestion level** per route = `nowTime / freeFlowTime`.
- Why `trend`: fixes "road A is clearing up but everyone still avoids it". Why `load`: stops "everyone gets sent to road B". This matches the fix suggested by Krall et al. (don't react to raw instant data).
- Real version: `currentSpeedKmh` comes from shuttle GPS speeds on that segment, and from the traffic data service when no bus has passed recently.

## 7. Prototype (Expo app)

Tabs in **one app**:

| Tab | What it shows | Priority |
|---|---|---|
| **Student** | Schematic map of both routes with moving bus dots (use `react-native-svg`, no map API key), ETA to my stop, "Book a seat" (departure/window picker), "ASAP" button, my ticket QR code, queue position, leave-now alert banner. | Must |
| **Scanner** | Camera scans QR (`expo-camera`), shows ✅ / ⏳ / ❌. Also tap-a-ticket buttons as a backup for video recording. | Must |
| **Kiosk** | "Tap student ID" (type or pick a demo ID), gets an ASAP queue number. | Must |
| **Ops** | Route A vs B: congestion level, predicted time, which route the next bus takes and why; queue length per stop. | Cut first if late |

**Simulation (inside the app, no server)**
- `simulator.ts` ticks every 1 s = 30 s of simulated time (speed-up for the video).
- Buses move along route segments at each segment's current speed.
- A **demo scenario** script changes segment speeds over time (see section 9).
- Seeded demo students with names, IDs and walk times (e.g. Library 6 min, Hostel 10 min).

**Data shapes (TypeScript)**

```ts
type RouteId = 'A' | 'B';
type Segment = { id: string; lengthKm: number; freeFlowKmh: number; currentKmh: number };
type Route = { id: RouteId; segments: Segment[]; history: { t: number; nowTime: number }[] };
type Bus = { id: string; seats: number; routeId: RouteId; progressKm: number; nextStopId: string };
type Departure = { id: string; stopId: string; time: number | null; windowStart?: number; busId?: string };
type Booking = { id: string; studentId: string; departureId: string; status: 'active' | 'boarded' | 'noShow' };
type QueueTicket = { id: string; studentId: string; joinedAt: number; assignedBusId?: string; standby: boolean; status: 'waiting' | 'boarded' | 'missed' };
type Student = { id: string; name: string; walkMinutes: number; noShowsLast7d: number; bookingBlockedUntil?: number };
```

State: React `useReducer` + Context. No extra state library.

## 8. Out of scope (say "future" in the pitch)

- Real APU GPS feed and real APSpace login.
- Backend / database / multi-device sync.
- Road cameras, number-plate recognition, city-wide driver routing.
- Push notifications (show in-app banners instead).
- Payments (the shuttle is free).

## 9. Demo video script (about 2.5 min)

1. **0:00 Problem (20 s):** long queue at LRT Bukit Jalil (survey numbers), fixed timetable vs real bus position.
2. **0:20 Student books (30 s):** opens APTransport in APSpace, sees live ETA, books the 7:30–7:45 window.
3. **0:50 ASAP (30 s):** second student taps ASAP in the library → "You're on bus #2" → leave-now alert → walks over.
4. **1:20 Boarding (30 s):** scanner shows ✅ for the booked student, ⏳ for someone on the next bus; a no-show seat goes to a standby student after 2 min; kiosk student joins without a phone.
5. **1:50 Traffic (30 s):** Ops tab: Route A jams, so the bus takes B. A minute later A starts clearing (trend goes negative), and the next bus goes back to A instead of everyone piling onto B.
6. **2:20 Close (10 s):** Hi3D smart bus stop render + "future: cameras + city routing".

## 10. Pitch deck outline (10 slides)

1. Title — APTransport
2. Problem — P1, P2, P3 with the evidence in section 2
3. Survey results
4. Solution overview — the 3 parts in one picture
5. How the queue works — booking + ASAP + 2-min rule
6. Smart route choice — now + trend + load, vs "everyone to road B"
7. Demo screenshots / Hi3D smart bus stop
8. Why it's feasible — uses APU's existing GPS + APSpace + the ID check they already do
9. Future scale-up — road cameras, city driver routing
10. Team + ask

## 11. Survey (Google Form, post tonight, close ~8 am)

1. How often do you take the APU shuttle? (daily / few times a week / rarely)
2. Which stop do you usually board at?
3. At peak time, how long do you usually wait in line? (<5 / 5–10 / 10–20 / 20+ min)
4. How accurate is the current shuttle schedule? (1–5)
5. Have you seen people skip the queue? (often / sometimes / never)
6. Have you missed a class or been late because of the shuttle? (yes / no)
7. Would you use seat booking + an ASAP queue in APSpace? (1–5)
8. Would you prefer booking a time, or an ASAP queue that tells you when to leave?

## 12. Suggested work split (4 people)

| Person | Owns |
|---|---|
| 1 | Expo app: Student tab + simulator + queue rules (section 5) |
| 2 | Expo app: Scanner, Kiosk and Ops tabs + route rule (section 6) |
| 3 | Pitch deck + survey analysis + sources |
| 4 | Hi3D smart bus stop model + demo video recording and editing |

## 13. Timeline (to 12:00 pm)

| By | Done |
|---|---|
| Tonight +1 h | Survey posted; Expo project created; this spec read by everyone |
| ~3 am | Student + Scanner + Kiosk tabs working with simulator |
| ~6 am | Demo scenario works end to end; Ops tab if time allows |
| ~9 am | Survey charts; deck done; Hi3D model done |
| ~11 am | Video recorded and edited |
| 12:00 pm | Submit |

## Sources

- [Watkins et al. 2011, "Where Is My Bus?"](https://ideas.repec.org/a/eee/transa/v45y2011i8p839-848.html)
- [Ferris, Watkins & Borning, OneBusAway, CHI 2010](https://homes.cs.washington.edu/%7Eborning/papers/ferris-chi2010-onebusaway.pdf)
- [TRB News: OneBusAway Tampa](https://onlinepubs.trb.org/onlinepubs/trnews/trnews303rpo.pdf)
- [Bianchin & Pasqualetti, Navigation Systems May Deteriorate Stability in Traffic Networks](https://arxiv.org/abs/2003.10018v2)
- [Krall et al., Obscuring digital route choice information prevents delay-induced congestion](https://arxiv.org/pdf/2105.11790)
- [Navigation apps and selfish routing (Springer)](https://link.springer.com/10.1007/s42421-024-00099-w)
- [TomTom Traffic Index: Kuala Lumpur](https://www.tomtom.com/traffic-index/kuala-lumpur-traffic)
- [Greater KL congestion cost (Carlist)](https://www.carlist.my/news/greater-kl-s-congestion-causes-a-rm20-billion-loss-to-the-country-59118/59118/)
- [APU shuttle services notice (Apr 2025)](https://publicwebsite-media.apu.edu.my/assets/2025-03/APU-SHUTTLE-SERVICES-WEF-20250403.pdf)
- [APU Shuttle Bus Services page](https://apu.edu.my/life-apu/student-services/guide-new-apu-students/transport)
- [How Google Maps knows traffic (Motor1)](https://motor1.com/features/810030/how-does-google-maps-know-there-is-traffic/)
- [FHWA Travel Time Handbook ch. 4 (for the future camera slide)](https://www.fhwa.dot.gov/ohim/handbook/chap4.pdf)
