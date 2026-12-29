# BD Traffic Control

A small orbital traffic-control game written in Blood with the native `ui` package, with a desktop build and a browser build over `ui.web`. It is a retro-futurist mission-control board: pixel-drawn planet, staging lanes and station, a live stack of traffic strips, and a sepia-and-phosphor palette inspired by old bureaucratic terminals.

## Docs

- [docs/DESIGN.md](docs/DESIGN.md) — design pillars, fantasy, core loop, orbital model, teaching approach, art direction, roadmap, and open questions.
- [docs/STATUS.md](docs/STATUS.md) — what is implemented right now, source map, test coverage, build/web deployment details, and known limitations.

The station sits in an equatorial orbit with two docking ports. Traffic arrives from two directions:

- **Surface lift traffic** enters the low staging orbit and must climb to the station.
- **Insertion traffic** enters the high staging orbit and must drop to the station.

Docking is tracked in the station-rotating frame: low orbit drifts ahead of the station, high orbit falls behind it, and the station orbit keeps its phase. Use those two phasing lanes to time an arrival into the amber capture gate, then dock. Docked ships can be undocked to free a port and sent outbound to high orbit.

The map is drawn in the inertial prograde frame instead: the station and every ship orbit counterclockwise, low lanes move fastest, high lanes slowest, and the station visibly overtakes high traffic while low traffic overtakes the station. The capture gate and port markers ride around the ring with the station. Nothing is flying retrograde; a high-orbit ship only appears to fall behind in the station-fixed view because the station has the faster orbit.

## Playing

The opening card has one button, **OPEN SHIFT**. The board then runs live until paused.

- Click a ship on the map or a row in **TRAFFIC STRIPS** to select it.
- **RAISE** moves a ship one lane outward; **LOWER** moves it one lane inward. Each burn costs fuel and takes 2.4 seconds.
- **DOCK** is available on the station orbit while the ship is inside the amber capture window riding with the station and a port is free.
- **UNDOCK** releases a berthed ship, frees its port, and sends it outbound through high orbit. It clears the sector when the departure burn completes.
- **SCRUB** returns a holding ship to parking for a small score penalty.
- **PAUSE / RESUME** stops or restarts the simulation. Planned commands still work while paused.

Scoring is deliberately simple for now: `+100` per docking, `+120` per outbound departure, `-40` per scrub. New contacts appear every 7–13 seconds until seven ships are active. Two ports is the only hard capacity limit.

The fuel and motion numbers are game abstractions, not a trajectory solver. Each lane has a radius, a drift rate, and a relative velocity:

| Lane | Radius units | Drift in station frame | Relative velocity |
|---|---:|---:|---:|
| LOW | 150 | +0.26 rad/s | +160 m/s |
| STATION | 235 | 0 | 0 m/s |
| HIGH | 320 | -0.15 rad/s | -180 m/s |

A transfer from LOW to STATION or STATION to LOW costs 12 fuel; STATION to HIGH or HIGH to STATION costs 10. Docking costs 1 fuel and undocking costs 1 fuel; docking requires 2 aboard so the first is spent on the burn and the second is held as the undock reserve. Ships spawn with 48–70 fuel out of a 70-unit tank.

Transfers keep the 2.4 second duration and the same net phase change as before, shaped as burn–coast–circularize: the ship leaves with a burn kick in the transfer direction, coasts while its drift eases toward the opposite arrival offset, then circularizes onto the destination lane. The map draws the transfer trail as a curved arc rather than a radial spoke.

## Files

- `main.blood` holds the ship and lane model, simulation, scorekeeping, formatting, canvas painting, and UI.
- `main_tests.blood` covers lane drift, prograde inertial rates, transfer timing, docking and port capacity, departures, scrubbing, spawning, formatting, and a headless draw of both the title card and live board.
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
- Add keyboard shortcuts and a more forgiving touch hit target on the map.
- Move from mostly open-ended traffic to scenario-driven onboarding without bringing back tutorial paragraphs.
- Separate simulation and rendering files if the UI grows.

See [docs/DESIGN.md](docs/DESIGN.md) for the fuller roadmap and open design questions.
