<p align="center"><img src="public/logo-wide.png" alt="APTransport logo" width="200" /></p>

<p align="center">
  <a href="https://aptransport-e0ecf.web.app/APTransport-user-story-v3.mp4">
    <img src="public/video-poster.jpg" alt="Watch the APTransport demo video (30 s)" width="720" />
  </a>
  <br />
  <b>▶ <a href="https://aptransport-e0ecf.web.app/APTransport-user-story-v3.mp4">Watch the showcase video (30 s)</a></b>
  · <a> Video made with Claude, Hi3D and Blender</a>
</p>

# APTransport

**Smart Mobility & Campus Life:** a smarter APU shuttle.

APTransport makes the APU campus shuttle predictable. Students see where every bus is and when it arrives, book a seat that's guaranteed, and board by scanning a QR code. The campus office gets a demand forecast that says when to add a van or a bus, plus data on where students are left without a seat.

**Live app:** https://aptransport-e0ecf.web.app

---

## Demo accounts

| Role | Email | Password | What you see |
|---|---|---|---|
| Student | `student@apt.com` | `12345678` | Live map, booking, QR ticket |
| Scanner (bus door) | `scanner@apt.com` | `12345678` | Bus scanner |
| Office | `office@apt.com` | `12345678` | Forecast, stats, demo controls |

> Start with the **office** account: open **Demo → Reset demo data** to load a fresh demo day.

---

## The problem

| No. | Problem |
|---|---|
| P1 | **Timetables is inaccurate.** APU shuttles already carry GPS, but students only see a fixed timetable, so they can't tell when the bus will really come. APU's own notice says buses may not follow the schedule at peak times, and there is **no timetable at all from 7:30 to 8:45 am**. Real-time arrival info cuts perceived waiting by about 13% and actual waiting by almost 2 minutes ([Watkins et al. 2011](https://ideas.repec.org/a/eee/transa/v45y2011i8p839-848.html)), and raises rider satisfaction ([Ferris et al., CHI 2010](https://homes.cs.washington.edu/%7Eborning/papers/ferris-chi2010-onebusaway.pdf)). |
| P2 | **No queue system.** Boarding is first come, first served and seats aren't guaranteed. Students can't tell when to join the line, lines get long, and people skip them. Waiting time rises sharply as a line nears bus capacity. |
| P3 | **The fleet doesn't match demand.** The same buses run whether a slot has 80 students or 8: long lines at peak, near-empty buses off-peak. Nobody records how many students were left behind. |

## The solution

| For | Feature | Solves |
|---|---|---|
| Students | **Live map + ETA.** Both shuttle routes on an OpenStreetMap map with direction arrows and moving buses. Tap a stop to see when the next shuttle arrives, worked out from the bus's own recent speed, so traffic shows up in the ETA. | P1 |
| Students | **Seat booking.** Book a slot from 24 h before until 30 min before departure; cancel free until then. A booked seat is guaranteed. | P2 |
| Students | **Smart "full" handling.** Tap a full slot and the app offers the nearest earlier and later slots that still have seats, and asks (optionally) why you wanted that time. Every tap is recorded as demand data. | P2, P3 |
| Students | **QR ticket.** Your booking is a QR code. The booked lane boards first. | P2 |
| Bus door | **Automatic boarding scan.** A phone at the door scans the ticket with its camera. One database transaction checks the ticket, the slot, the boarding window and free seats, then marks you on board. | P2 |
| Everyone | **No human step for no-shows.** The bus leaves at its time. Empty seats will be automatically filled up by students queuing without a booking. Bookings not scanned by then count as missed automatically. 3 misses in 7 days pause booking for 24 h. Students without a booking can still walk in for leftover seats. | P2 |
| Office | **AI demand forecast + vehicle advice.** Predicts riders per slot, flags "usually peak" slots, and advises e.g. *"Add 1 van"* or *"Use 1 van instead of the bus"*. The forecast keeps updating with bookings and full-slot taps until 30 min before departure, then it's **Final**. One tap approves the advice and the extra seats open for booking. | P3 |
| Office | **Campus stats.** Peak heatmap, unmet demand per slot, why students wanted a slot, missed bookings, and plain-language recommendations such as *"Add a permanent bus at 5:30 pm Mon (LRT → APU): full 4 of last 5 Mondays, 37 students found no seat, 60% said their class ends just before."* | P3 |

### About the AI

The forecast (`src/ai/forecast.ts`) is a **simulated prototype model**. It looks up typical demand for that weekday and time from 5 weeks of history, then adjusts for live signals: bookings so far, hours left, and full-slot taps. It has exactly the inputs and output a trained model would have, so a real model trained on APU ridership can replace it without touching the rest of the app. The UI labels every forecast "simulated". From the forecast, a plain rule picks the fewest vehicles that fit the expected riders plus a 10% margin.

### Limitations

All data is **simulated**: timetable, routes, buses, students, history, and the passing of time (a shared demo clock). The routes themselves are real Bukit Jalil roads taken from OpenStreetMap. In a real rollout the map would read APU's existing shuttle GPS feed and the forecast would be trained on real boarding data.

---

## Try it in 3 minutes

Use three browser windows (or three phones), one per account.

1. **Office → Demo → Reset demo data.** This loads Monday's slots, 60 demo students, a fully booked **5:30 pm LRT → APU**, 4 weeks of history, and 2 past misses on the student account. The clock starts at 7:00 am, 30× faster than real time.
2. **Office → Demo → Jump to 16:30.**
3. **Student → Book → LRT → APU.** Tap **Full** on 5:30 pm. The app offers 5:15 pm and 6:00 pm. Pick a reason, then book an alternative. **My ticket** now shows the QR code.
4. **Office → Forecast.** 5:30 pm is marked *Usually peak*, with advice to add a vehicle. Press **Approve**: the slot gets more seats and reopens for booking.
5. **Student → Map.** Buses move along both routes. **Office → Demo → Start slow-down** and watch the ETA on LRT → APU go up.
6. **Office → Demo:** jump to about 17:06 and set speed **×1**. Boarding opens 10 minutes before departure.
7. **Scanner:** pick the 5:15 pm bus, then **Start camera** and scan the student's QR, or press **Simulate scan**. The seat counter goes down.
8. Let the clock pass the departure time. Unscanned bookings become **missed** with no human action. The student account already has 2 misses, so one more shows the 24 h booking pause.
9. **Office → Stats:** heatmap, unmet demand, reasons, and the permanent-bus recommendation.

---

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | **React 19 + TypeScript**, built with **Vite**. Phone-sized single-page app. |
| Map | **Leaflet** + **OpenStreetMap** tiles (no API key). Routes from OSM via the OSRM router. |
| QR | `qrcode.react` (ticket), `html5-qrcode` (camera scanning) |
| Backend | **Firebase only**: Authentication (email + password), Cloud Firestore (live database), Hosting (HTTPS), security rules. No server code; all logic runs in the browser. |
| AI | `src/ai/forecast.ts`: simulated forecast + vehicle advice (see [About the AI](#about-the-ai)) |
| Tests | **Vitest**: booking rules, miss/ban logic, bus positions and ETA, forecast advice |

### How it works

- **One shared clock.** Firestore holds a single demo clock. Every device computes the same "now" from it, so all phones see the same bus in the same place.
- **Bus positions are computed, not stored.** Each device works out where each bus is from the clock, the timetable and the road line. ETA = remaining distance ÷ the bus's speed over the last 5 minutes.
- **Misses and bans are derived, never stored.** One pure function (`deriveMissBan`) reads a student's bookings and the clock. Nothing runs at departure time; the result is simply true once the time has passed.
- **Boarding is one transaction.** Ticket check, seat check, "boarded" mark and seat counter update all succeed or fail together.
- **Roles are enforced by Firestore rules.** Students can only create and cancel their own bookings. Only scanners can mark a booking boarded. Only the office can change slots, the clock or demo data.

### Firestore collections

| Collection | Holds |
|---|---|
| `users/{uid}` | name, role (`student` / `scanner` / `office`), student ID |
| `slots/{id}` | one departure (or 15-min peak window): route, stop, times, vehicles |
| `bookings/{id}` | student, slot, status (`active` / `cancelled` / `boarded`), departure time |
| `boardings/{id}` | who boarded which vehicle, when |
| `trips/{slot_vehicle}` | seat counter per vehicle |
| `fullSlotTaps/{id}` | full-slot taps, with reason and the alternative booked |
| `adviceApprovals/{slotId}` | prepared / approved vehicle plans |
| `simClock/current` | the shared demo clock and slow-down scenario |

---

## Run it locally

Needs **Node.js 20+** and a Firebase project with Email/Password Auth, Firestore and Hosting enabled.

```bash
npm install
cp .env.example .env.local      # fill in the Firebase web app config
npm run dev                     # http://localhost:5173
npm test                        # unit tests
npm run build                   # production build into dist/
```

`.env.local` needs the values from Firebase console

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

**First-time Firebase setup:**

1. In **Authentication**, add the three demo users.
2. In **Firestore**, create `users/{uid}` for each, using the UID from Authentication as the document ID: `{ name, role }`, plus `studentId` for the student. This step is manual because only an office user may write `users`.
3. Deploy:
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use <project-id>
   firebase deploy --only firestore:rules,firestore:indexes
   npm run build && firebase deploy --only hosting
   ```
4. Log in as office and press **Demo → Reset demo data**.

## Project structure

```
src/
  App.tsx              login, role-based tabs, header
  ui.tsx               icons, toasts, buttons shared by all screens
  live.tsx             live Firestore data shared by all screens
  firebase.ts          Firebase init from VITE_FIREBASE_* env vars
  ai/forecast.ts       demand forecast + vehicle advice
  logic/               clock, booking rules, miss/ban, bus position + ETA, boarding transaction, demo seeding
  screens/student/     Map, Book, My ticket
  screens/scanner/     Bus scanner
  screens/office/      Forecast, Stats, Demo controls
  data/                routes, stops, vehicles, timetable, 5-week history (simulated)
scripts/gen-history.mjs   regenerates the simulated history
firestore.rules           security rules
SPEC.md                   full specification: every rule, decision and formula
```

## Future work

- **Real data:** read APU's live shuttle GPS feed instead of simulated positions; train the forecast on real boarding and full-slot data, retrained nightly.
- **APSpace:** ship as a "Shuttle" module inside APSpace with APU single sign-on.
- **Not built:** waitlist alerts when a full slot reopens, push notifications, dark mode.

## Team

| Name | Role | Description
|---|---|---|
| Kingsley Leong | Tech Lead | Web app development |
| Chan Jie Wei | Business Analyst | Market Research |
| Wong Kai Jun | Illustration & Media | Blender & Hi3D Modelling |
| Chai Hong Zhi | Project Manager | Coordinate Projects |

## Acknowledgements

Our team would like to specially thank:
- The **ATOX × TAMAPUSC Malaysia AI Hackathon** organisers, **Hi3D** mentors and judges for providing meaningful sessions and support throughout the development
- All APU students who answered our survey
- The open-source projects this is built on: [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, [OSRM](https://project-osrm.org/), [Leaflet](https://leafletjs.com/), [React](https://react.dev/), [Vite](https://vite.dev/), [Firebase](https://firebase.google.com/) and [Lucide](https://lucide.dev/) icons.

## Sources

- [APU shuttle services notice (Apr 2025)](https://publicwebsite-media.apu.edu.my/assets/2025-03/APU-SHUTTLE-SERVICES-WEF-20250403.pdf)
- [Watkins et al. 2011, "Where Is My Bus?"](https://ideas.repec.org/a/eee/transa/v45y2011i8p839-848.html)
- [Ferris, Watkins & Borning, OneBusAway, CHI 2010](https://homes.cs.washington.edu/%7Eborning/papers/ferris-chi2010-onebusaway.pdf)
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
