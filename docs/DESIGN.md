# BD Traffic Control — Game Design

*Living document. It describes the intended game and the reasoning behind the current prototype; see [STATUS.md](STATUS.md) for what is implemented today.*

## Premise

You are the shift controller at **BD Station**, a two-port orbital station in an equatorial orbit. Traffic arrives from two directions:

- **Surface lift traffic** has climbed out of the planet's gravity well into the low staging lane and needs a final raise to the station.
- **Insertion traffic** has arrived from a transfer burn in the high staging lane and needs to drop down to the station.

Every ship is already moving prograde. Nothing can stop and wait in place, reverse, or hover. The job is to use the different orbital speeds of the two phasing lanes to put each ship at the station's door at the right moment, while fuel and two docking ports are finite.

The tone is not a combat cockpit or a glossy orbital simulator. It is a quiet, slightly worn institutional console: a form to fill in, a board to watch, a radio tape ticking over, and a station that trusts you to keep the paperwork moving.

## Design pillars

1. **Orbital mechanics you can feel, not calculate.**  
   Lower lanes run faster, higher lanes run slower, and every ship stays prograde. The map shows the consequence directly: low traffic catches the station from behind, high traffic is overtaken by it. The player builds an intuition for phasing rather than solving transfer equations.

2. **Calm pressure, few verbs.**  
   The interface has a small vocabulary: select a ship, raise it, lower it, dock it, undock it, or scrub it. Difficulty should come from overlapping arrivals, port contention, fuel reserves, and timing — not from a large action set or reaction-speed demands.

3. **Teach through the board, not through paragraphs.**  
   The game should not explain itself with tooltip sentences or tutorial copy. Motion, color, the event tape, button costs, and the consequences of the player's own burns are the teaching tools. A short instruction can label a control; it should not attempt to explain the system.

4. **Old-school institutional science fiction.**  
   The look borrows the charm of a 1970s/80s mission-control form rendered as pixel art: flat panels, sharp corners, a restricted phosphor-and-paper palette, monospaced uppercase labels, terse abbreviations, and a schematic map drawn like an instrument rather than a window into 3D space.

## The core loop

1. **Read the board.** Two streams of contacts appear: `LIFT` ships on the low lane and `BURN` ships on the high lane.
2. **Select a contact.** Click its marker on the orbital section or its row in the traffic strips.
3. **Choose a phasing burn.** Raise a low ship toward the station, lower a high ship toward it, or move a station-orbit ship into low/high to adjust its phase.
4. **Time the arrival.** A ship entering the station orbit keeps its relative phase. The amber capture gate travels with the station. The player either times the final burn or uses a phasing lane to bring the arrival into the gate.
5. **Dock.** A ship inside the capture window, on the station orbit, with a free port and enough fuel for the burn plus an undock reserve can dock.
6. **Release the port.** Docked ships can be undocked; they climb back out through high orbit, clear the sector, and free the port.
7. **Repeat under increasing traffic.** New contacts keep arriving until the board is full. Scrub is the last resort for a ship that cannot complete its trip.

The intended tension is not "can I click fast enough?" It is "which ship needs the next phasing slot, which port do I free, and who can afford another burn?"

## Orbital model

The simulation is a deliberate abstraction of equatorial, coplanar, circular-orbit rendezvous, not a numerical trajectory solver.

| Lane | Radius (map units) | Relative drift in station frame | Relative velocity | Absolute map rate | Fuel cost to move one lane |
|---|---:|---:|---:|---:|---:|
| LOW | 150 | +0.26 rad/s | +160 m/s | 0.56 rad/s | 12 |
| STATION | 235 | 0 | 0 m/s | 0.30 rad/s | — |
| HIGH | 320 | -0.15 rad/s | -180 m/s | 0.15 rad/s | 10 |

- **All traffic is prograde.** The station orbits at 0.30 rad/s in the map frame. Low orbit is faster than the station and high orbit is slower. A high-orbit ship is not flying backward; the station has the faster orbit and overtakes it.
- **The simulation tracks relative phase.** Low ships drift ahead of the station, high ships fall behind, and station-orbit ships keep a fixed phase relative to the station. This makes the phasing problem independent of where the station happens to be on its orbit.
- **The map shows the inertial prograde frame.** The station, capture gate, and port markers rotate around the ring. Ship markers are drawn at station angle plus relative phase, so every marker moves counterclockwise.
- **Transfers take 2.4 seconds and read as burn–coast–circularize.** A raise kicks the ship prograde at departure, so it briefly drifts ahead of the origin lane; a lower kicks it retrograde, so it briefly falls further behind. During the coast the relative drift eases toward the opposite offset at arrival, then circularizes to the destination lane's rate. The net phase change matches a straight average of the two lane rates. The burn consumes fuel immediately, and the map trail follows the curved transfer arc rather than a radial spoke.
- **Docking is a fuel-and-reserve decision.** Docking costs 1 fuel and requires another 1 fuel held back for undocking, so the ship must have at least 2 fuel aboard. The capture window is ±0.24 rad (about ±14°) around the station.
- **Undocking is a departure burn.** Undocking frees the port immediately, spends 1 fuel, and sends the ship to the high lane. When its transfer finishes, it leaves the sector.

### Why these rules

The useful fiction is a simplified Hohmann-style phasing problem: to move inward from high orbit a ship slows down to lower its perigee and then brakes again to circularize; to move outward from low orbit it speeds up and circularizes again at the top. Each transfer shows that impulse–coast–impulse shape as a drift kick at departure, a relaxing coast and a final circularization onto the lane. The prototype keeps the direction, fuel, and timing consequences of that idea while removing inclination changes, plane changes, eccentricity, and real thrust profiles.

The low lane is the natural "catch up" lane. The high lane is the natural "let the station catch up" lane. A ship on the station orbit with the wrong phase cannot fix it by waiting; it has to leave the station orbit, phase, and come back. That is the central tactical decision.

## Rules and economy

### Ships

- Two kinds:
  - `LIFT-xx` — surface lift traffic; enters on LOW.
  - `BURN-xx` — insertion traffic; enters on HIGH.
- Spawn fuel is 48–70 out of a 70-unit tank, with entry phase spread around the orbit.
- New contacts arrive every 7–13 seconds until seven ships are active. When the board is full, the next arrival waits until a slot opens.
- Every ship is identified by callsign, kind, orbit, phase, fuel, and mode (`HOLDING`, `TRANSFER`, `BERTHED`, `DEPARTING`).

### Commands and costs

| Command | Availability | Cost | Effect |
|---|---|---:|---|
| `RAISE` | Holding on LOW or STATION, enough fuel | 12 from LOW, 10 from STATION | Adjacent outward transfer |
| `LOWER` | Holding on HIGH or STATION, enough fuel | 10 from HIGH, 12 from STATION | Adjacent inward transfer |
| `DOCK` | Holding on STATION, inside capture window, free port, at least 2 fuel | 1 (plus 1 reserved) | Occupies a port; +100 score |
| `UNDOCK` | Berthed, at least 1 fuel | 1 | Frees the port; sends ship to HIGH as `DEPARTING` |
| `SCRUB` | Any holding ship | — | Removes ship; −40 score |
| `PAUSE / RESUME` | Any time after shift open | — | Stops/resumes simulation; planning commands still work |

When a departing ship finishes its climb, it leaves the sector and scores +120. There is no partial credit for a scrub, and no direct penalty for leaving a ship waiting, though the traffic cap and port occupancy create indirect pressure.

### Ports

There are two ports, A and B. They are the hard bottleneck. A port is occupied only while a ship is in `BERTHED` mode; undocking frees it immediately, before the departing ship clears the ring. This is the main scheduling pressure: arrivals consume a port, departures reclaim it, and a pilot who only thinks about arrival timing will clog the station.

### Failure and recovery

The prototype is open-ended. A ship with too little fuel to reach the station can be scrubbed. A ship berthed with fuel left cannot become permanently stuck because docking reserves the undock fuel. If all contacts are cleared or the board empties, the shift continues. A formal failure state, shift end, and debrief are future design work.

## Information architecture

The 1200×780 board is divided into four zones:

1. **Orbital section** — the prograde map: planet, low/station/high rings, rotating station and capture gate, port sockets, transfer trails, and ship markers. Clicking a marker selects that ship.
2. **Header** — station/control identity, live/paused state, shift clock, pause or resume.
3. **Traffic strips** — one row per ship: callsign, orbit or destination, fuel, relative ΔV. Selected row is amber. Clicking a row selects that ship.
4. **Contact strip and event tape** — detailed state for the selected ship, command buttons with costs, and the last few operational messages.

### Teaching without tutorial copy

The UI deliberately avoids sentences such as "raise to station to dock." Instead:

- **Costs live on the buttons** (`RAISE -12`, `DOCK -1`), so the player sees the price of a decision at the moment of acting.
- **The map teaches the orbital logic** through motion: low contacts visibly gain on the station, high contacts visibly lose ground, and the amber gate rides with the station.
- **The event tape confirms outcomes** in terse operational language: burn, arrival, docked, undock, outbound, scrub.
- **The contact strip exposes state, not advice**: orbit, mode, fuel, relative velocity, phase or transit progress, and the available commands.
- **Negative space is part of the lesson**: if a burn is unaffordable, the button is simply absent; if the port is full, no `DOCK` button appears when the ship is in the window.

Future teaching should be scenario-driven — a first shift with only low traffic, then high traffic, then port contention — rather than explanatory text added back into panels.

## Art direction

**Reference register:** Lucas Pope's institutional pixel-art interfaces — old equipment doing serious work, flat color, low-resolution detail, dry wit in form labels. The goal is inspiration, not imitation of specific assets.

### Palette

| Role | Approximate color |
|---|---|
| Background | `#080c0b` |
| Panel | `#0f1714` |
| Raised panel | `#17241f` |
| Border / grid | `#375447`, `#213630` |
| Primary text | `#e8dcb8` (warm cream) |
| Dim text | `#898c72` |
| Accent / low lane / warning | `#e8b254` (amber) |
| Station / insertion / good state | `#6fc9aa` (mint) |
| Danger / pause / scrub | `#d16247` (rust) |

### Visual rules

- Sharp corners, one-pixel borders, no gradients or glass effects.
- Monospaced uppercase text for controls and readouts; lowercase only in prose docs.
- A rasterised planet drawn as horizontal color bands with dithered land strips, not a smooth vector globe.
- Orbit rings as instrument graduations: dashed low/high lanes, solid mint station ring, ticks at 30° intervals.
- The station is a tiny pixel satellite with rotating solar arrays, an amber hub, and two port sockets; capture gate is a thick amber arc.
- The canvas budget is intentionally small: roughly 83 strokes and a handful of triangles fit within `ui.canvas`'s 256-stroke / 128-triangle limit. Art is built from primitives, not image assets, apart from the generated PWA icons.
- Web presentation should feel like a physical console: fixed logical 1200×780 board letterboxed into the viewport, dark surround, fullscreen in landscape, rotate card in portrait.

### Sound

No audio is implemented. If added, it should stay diegetic and sparse: relay clicks, a soft teletype tick on the event tape, muted two-tone confirmation for dock/undock, and a low alert for a full board.

## Product shape: now and next

The prototype is a **single open-ended shift**: spawn traffic, route it, dock, release ports, keep score. It proves the interaction between orbital phasing and port capacity, but it does not yet have a session arc.

### Near-term design priorities

1. **Shift arc and debrief.** A finite shift with a target, a summary of docked/departed/scrubbed/fuel used, and a reason to replay.
2. **Traffic identity with light asymmetry.** Cargo/crew/priority classes that make some arrivals more valuable or less forgiving without adding many rules.
3. **Port and service rhythm.** Optional service duration or port-specific constraints so docked occupancy creates a planning horizon, not just a binary full/free state.
4. **Scenario-driven onboarding.** First shift with only low-lane traffic; second adds high-lane; third adds port contention. No tutorial paragraphs.
5. **Failure texture.** What happens when the board is overwhelmed: reputation, missed traffic, emergency scrub, or station trust, rather than a hard instant loss.
6. **Keyboard and touch polish.** Shortcut keys for raise/lower/dock/pause and a more deliberate touch selection model for small screens.

### Explicit non-goals for the prototype

- Full n-body or Keplerian orbit propagation, plane changes, or inclination management.
- 3D visuals; an optional side-elevation view may come later without changing the lane model.
- Real-time communications latency, plume impingement, thermal/power budgets, or life-support simulation.
- Multiplayer or persistent economy.

## Open questions

- Should ships be able to abort a transfer, or should a burn remain committed once started? (Current: committed.)
- Should the station itself ever need to maneuver, changing the capture gate's location or lane rates? (Current: fixed circular orbit.)
- Is a two-port station the right capacity, or should ports have types and some ships be unable to use one of them?
- How much randomness should spawn timing and fuel have before the puzzle feels unfair?
- Should score reward fuel efficiency and punctuality as well as throughput?
