# BD Traffic Control

A small orbital traffic-control game written in Blood with the native `ui` package, with a desktop build and a browser build over `ui.web`. It is a retro-futurist mission-control board: pixel-drawn planet, staging lanes and station, a live stack of traffic strips, and a sepia-and-phosphor palette inspired by old bureaucratic terminals.

## Docs

- [docs/DESIGN.md](docs/DESIGN.md) — design pillars, fantasy, core loop, orbital model, teaching approach, art direction, roadmap, and open questions.
- [docs/STATUS.md](docs/STATUS.md) — what is implemented right now, source map, test coverage, build/web deployment details, and known limitations.

The station sits in an equatorial orbit with two docking ports. Traffic arrives from two directions:

- **Surface lift traffic** enters the low staging orbit and must climb to the station.
- **Insertion traffic** enters the high staging orbit and must drop to the station.

Docking is tracked in the station-rotating frame: low orbit drifts ahead of the station, high orbit falls behind it, and the station orbit keeps its phase. Arrivals must land inside the narrow amber capture gate. **BEGIN APPROACH** lets a ship wait in its neighbouring staging lane and burn automatically when the station reaches the right alignment; contacts can be stacked into an arrival corridor this way. Commands can also be queued, so a contact can be sent through one or more orbit changes and then dock automatically on arrival. Docked ships leave the traffic list and stay at their port on the map; undock one to free a port and send it outbound through high orbit.

The map is drawn in the inertial prograde frame instead: the station and every ship orbit counterclockwise, low lanes move fastest, high lanes slowest, and the station visibly overtakes high traffic while low traffic overtakes the station. The capture gate and port markers ride around the ring with the station. Nothing is flying retrograde; a high-orbit ship only appears to fall behind in the station-fixed view because the station has the faster orbit.

## Playing

The opening card has one button, **OPEN SHIFT**. The board then runs live until paused.

- Click a ship on the map or a row in **TRAFFIC STRIPS** to select it. The selected ship shows a faint outline of its current orbital path; during a transfer that outline is the actual transfer ellipse the ship is coasting on, and it returns to a circle when the ship circularizes onto the destination lane. A selected holding ship also previews its available inward/outward transfer routes and marks the arrival point for each. A berthed ship is still on the map at its port socket; click it there to select it for undocking.
- **RAISE** moves a ship one lane outward; **LOWER** moves it one lane inward. The standard burn coasts along a Keplerian half-ellipse: about 29.1 seconds between LOW and STATION, and 50.4 seconds between STATION and HIGH.
- **FAST** toggles a ship's next burns to a higher-energy transfer that sweeps about 125° instead of 180°, cutting coast time to roughly 18–23 seconds on the low corridor and 32–38 seconds on the high corridor. Fast burns cost more fuel: 24 instead of 12 on the low pair, 20 instead of 10 on the high pair. The button is highlighted amber while active, and the map preview shows the shorter, wider ellipse.
- **BEGIN APPROACH** arms a ship holding on LOW or HIGH. It waits in the staging lane until the station reaches the right alignment, then burns automatically so the arrival lands inside the capture gate using the ship's current standard or fast burn mode. Stack several ships this way to build an arrival corridor. **CANCEL APPROACH** returns an armed ship to manual control and clears its queued orders.
- Commands queue: pressing a burn or **DOCK** while a ship is transferring (or already has queued orders) appends it to the queue shown in the contact strip. Queued orders run in sequence when the ship is holding or after its approach arrives; a queued dock waits for a free port if needed. **CLEAR** empties the queue.
- **DOCK** requires the station orbit inside the narrow amber capture window riding with the station, plus enough fuel for the docking burn and the undock reserve. It can be queued while an approach is waiting, so an armed arrival docks automatically if a port is open when it reaches the station.
- **UNDOCK** releases a berthed ship, frees its port, and sends it outbound through high orbit. It clears the sector when the departure burn completes.
- **SCRUB** returns a holding or approaching ship to parking for a small score penalty.
- **PAUSE / RESUME** stops or restarts the simulation. Planned commands still work while paused.

Scoring is deliberately simple for now: `+100` per docking, `+120` per outbound departure, `-40` per scrub. New contacts appear every 8–14 seconds until 12 active contacts are in hand. Docked ships are removed from the traffic list and do not count against that active cap, though they still occupy one of the two ports. Two ports is the only hard capacity limit.

The fuel and motion numbers are game abstractions, not a trajectory solver. The pace is deliberately slow so arrivals can be stacked rather than clicked into place. Each lane has a radius, a drift rate, and a relative velocity:

| Lane | Radius units | Drift in station frame | Relative velocity | Absolute map rate |
|---|---:|---:|---:|---:|
| LOW | 150 | +0.077 rad/s | +85 m/s | 0.157 rad/s |
| STATION | 235 | 0 | 0 m/s | 0.080 rad/s |
| HIGH | 320 | -0.030 rad/s | -48 m/s | 0.050 rad/s |

The lanes and the station all follow the same gravitational parameter `MU` (`83058.4`), with `STATION_RATE` fixed at 0.08 rad/s. All three lanes remain prograde. A standard transfer from LOW to STATION or STATION to LOW costs 12 fuel; STATION to HIGH or HIGH to STATION costs 10. Fast transfers cost 24 and 20 respectively. Docking costs 1 fuel and undocking costs 1 fuel; docking requires 2 aboard so the first is spent on the burn and the second is held as the undock reserve. Ships spawn with 48–70 fuel out of a 70-unit tank.

Transfers are simulated analytic Keplerian conics under that same gravity. Standard transfers are Hohmann half-ellipses (180° sweep); fast transfers use a higher-energy ellipse that intersects the target lane after a 125° sweep and circularizes with a radial velocity component, hence the extra fuel. The ship's radius, inertial angle, trail, and selected outline are all generated from the same orbit it is flying.

## Files

- `main.blood` holds the ship and lane model, simulation, scorekeeping, formatting, canvas painting, and UI.
- `main_tests.blood` covers lane drift, prograde inertial rates, standard and fast Keplerian transfer geometry/timing, approach alignment and auto-docking, fast-mode toggling, command queueing, docking and port capacity, docked-list removal, departures, scrubbing, spawning, transfer-ellipse outline geometry, formatting, and a headless draw of both the title card and live board.
- `package.blood` declares the `bd_traffic_control` package and its `ui` dependency.
- `workspace.blood` groups the root desktop package with the `web` Wasm package.
- `docs/DESIGN.md`, `docs/STATUS.md` — design and implementation docs.
- `web/main.blood` binds the game to `ui.web.Surface` for the browser.
- `web/build_web.sh` builds `web/dist/surface.wasm` and stages Blood's browser host, patched `host.js`, `ui.wgsl`, icons and shell.
- `web/index.html`, `web/app.js`, `web/manifest.webmanifest` provide the landscape fullscreen shell; the 1200×780 board is CSS-scaled to fit the viewport and portrait phones get a rotate prompt.
- `web/serve.py` serves `web/dist` on loopback at `127.0.0.1:8096` with no-cache headers and correct Wasm/manifest MIME types.
- `web/bd-traffic-control-web.service` is the systemd unit; `tailscale serve --https=8446` publishes it tailnet-only at <https://osprey.gibbon-skink.ts.net:8446/>.
- `package.lock` pins Blood's first-party packages.

## Commands

Run from this directory:

```sh
blood test
blood run
blood build bd_traffic.main -o bd-traffic-control
./bd-traffic-control
```

The native window needs the Linux desktop stack described in `blood guide ui` (Vulkan/wgpu-native, Wayland or X11, and the UI development libraries). On headless hosts, the built app can still render a PNG:

```sh
./bd-traffic-control --headless-render /tmp/opencode/bd-main.png --frames 2
```

## Web build

The web build is served tailnet-only at <https://osprey.gibbon-skink.ts.net:8446/>. On osprey, `bd-traffic-control-web.service` runs `web/serve.py` on `127.0.0.1:8096`, and `tailscale serve --bg --https=8446 http://127.0.0.1:8096` fronts it with HTTPS. Rebuild after UI or game changes with:

```sh
web/build_web.sh
```

Add `?debug` to the URL for a renderer/FPS overlay. The web shell requests fullscreen and landscape on first interaction where supported, shows a `FULLSCREEN` button when it is not active, and displays a rotate card on portrait phones instead of a tiny board. A home-screen launch uses `display: fullscreen` and `orientation: landscape` from the manifest. `web/dist/` is generated and ignored by Git.

## Art direction

The look is original pixel-art UI in a Lucas Pope-ish register: flat dark panels, sharp one-pixel borders, a tight palette (near-black green, warm cream, amber, mint and rust), monospaced labels, terse form-style headings, a rasterised dithered planet, and a sparse schematic map instead of glossy 3D. The board is drawn procedurally with `ui.canvas` (within the 256-stroke / 128-triangle canvas budget). The only image assets are the generated PWA icons under `web/`.

## Likely next steps

- Add a real shift end and debrief.
- Give each ship a small purpose or cargo class and vary priority or fuel.
- Add keyboard shortcuts and a more forgiving touch hit target on the map, including easy access to berthed ships.
- Move from mostly open-ended traffic to scenario-driven onboarding without bringing back tutorial paragraphs.
- Separate simulation and rendering files if the UI grows.

See [docs/DESIGN.md](docs/DESIGN.md) for the fuller roadmap and open design questions.
