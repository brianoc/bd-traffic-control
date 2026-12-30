# bd-traffic-control agent notes

This is a Blood workspace (`workspace.blood`, members `.` and `web`). Read `README.md` first, then `docs/STATUS.md` for the current implementation and `docs/DESIGN.md` before changing game rules or product direction. The root package `bd_traffic_control` holds the game model, canvas art, desktop UI and tests. `web/` builds `bd_traffic_web` as a Wasm cdylib for the browser host.

## Working agreement

- Use Blood 0.0.25 from `$HOME/.blood/bin` (add it to `PATH` in a fresh shell).
- Follow the Blood skill: no `let mut`, no trailing semicolons, brace closures, `.Some(x)` / `.None`, `pub` on exported items, `provide` for host effects.
- Inner loop: edit, then `blood test`. Finish with `blood check`, `blood lint`, and `blood build bd_traffic.main -o bd-traffic-control`.
- After any game or UI change, also run `web/build_web.sh`; the tailnet build at <https://osprey.gibbon-skink.ts.net:8446/> serves `web/dist` and is not rebuilt by `blood build`.
- Keep `README.md`, `docs/STATUS.md`, and `docs/DESIGN.md` current when controls, scoring, lane constants, build steps, web hosting, or product direction change. Do not turn docs into a changelog; describe current state and intent.
- Art is original procedural pixel art. Keep the flat palette, sharp panels, monospaced uppercase labels, and raster planet. The only raster assets are the generated PWA icons under `web/`.
- Keep `ui.canvas` limits in mind (256 strokes, 128 triangles per canvas). `paint_map` currently uses about 94 strokes on the seeded board, about 110 on a full 12-contact board with a selected holding route, and about 135 with a selected transfer ellipse; check the headless renderer output if adding many more.

## Current shape

- `main.blood`: orbit model, simulation, messages, UI, canvas painting, `main()`.
- `main_tests.blood`: domain tests plus a headless draw smoke test.
- State starts on the title card (`running = false`); the **OPEN SHIFT** button starts the tick loop. `Tick` reschedules itself every 33 ms while running and not paused.
- Wall-clock time goes through `now_ns(s)`: native uses `std.perf.now_ns()`, while `web/main.blood` sets `state.host_now_ns` from the JS `performance.now()` clock. Do not call `std.perf.now_ns()` directly in the tick path.
- The simulation stores station-relative phase; the map renders the inertial prograde frame using `station_angle(s)` and rotates the station icon and capture gate around the ring. All lanes have positive absolute rate (`STATION_RATE + orbit_rate`). Lane circular rates and transfer coast times derive from one `MU` (`STATION_RATE^2 * STATION_R^3`); keep them physically consistent if radii or `STATION_RATE` change.
- Transfers are analytic Keplerian conics with a `fast: bool`: standard burns sweep 180° (Hohmann half-ellipse), fast burns sweep `FAST_SWEEP` (about 125°) with a higher-energy conic and higher fuel cost. `advance` evaluates the ship's inertial angle from the transfer eccentric anomaly and converts back to station-relative phase. Trails, route previews, and `paint_orbit_outline` call the same transfer geometry helpers (`transfer_local_xy`, `transfer_map_point`) with the active `transfer_fast`/`fast_burn`/`approach_fast` flag; do not reintroduce a separate blended-radius or morphing-outline approximation.
- `paint_map` and `ship_screen_point` share `map_geom`; if map dimensions or lane radii change, map clicks and marker painting stay aligned automatically.
- UI copy is intentionally sparse: no action-hint sentence or tutorial blurbs. Fuel costs live on the command buttons, and mechanics are meant to be learned from the moving board and event tape.
- `draw_selected`, `draw_traffic_panel`, and `draw_log` use fixed panel heights sized for twelve active (non-docked) ships on a 1200×780 window. Docked ships are hidden from traffic strips but stay in `ships` for port occupancy and map selection. The map panel has header 20 + gap 6 + canvas (`MAP_H` 648) and no bottom legend row. Recheck the screenshot after changing row counts, map height, or font sizes.
- Commands are queued per ship (`Ship.queue`, max 6). `order_*` goes through `enqueue_command`/`run_queue`; `can_plan_*`/`planned_*` reflect the full queued sequence in the contact strip. `Ship.fast_burn` toggles the mode for subsequent `order_raise`/`order_lower`/`order_approach` calls; queued fast burns are stored as `RaiseFast`/`LowerFast`, and active approaches/transfers capture `approach_fast`/`transfer_fast`. A queued dock waits if the ports are full and is validated on arrival. `BEGIN APPROACH` is a direct mode change (`Mode.Approaching` + `Ship.approach_wait`): it waits for alignment, burns automatically, then drains the queue. `planned_orbit`/`planned_fuel` treat an armed approach as a paid transfer to STATION so DOCK can be queued behind it.

## Web

- `web/index.html` keeps `#surface` at a logical 1200×780; `web/app.js` scales it with a CSS transform to fit the viewport. Host pointer mapping uses `getBoundingClientRect`, so do not change `#surface` to a fluid width without rechecking map clicks.
- `web/app.js` handles viewport fitting, fullscreen + landscape lock, the `FULLSCREEN` fallback button and the portrait rotate card.
- `web/host.js` and `web/patch_ui_wgsl.py` are copied from the working `blood-racer` web host with its local performance patches: short-deadline timers wait on `requestAnimationFrame`, pointer moves coalesce per frame, canvas DPR is capped at 1.5, and straight shader strokes use an analytic projection. Keep those patches when updating Blood's host.
- `web/build_web.sh` stages `web/dist`; `web/dist/` is generated and ignored by Git. Do not hand-edit it.
- On osprey, `bd-traffic-control-web.service` runs `web/serve.py` on `127.0.0.1:8096` with no-cache headers; `tailscale serve --bg --https=8446 http://127.0.0.1:8096` exposes it tailnet-only. The unit is installed at `/etc/systemd/system/bd-traffic-control-web.service`. Never bind the server to `0.0.0.0`.
- The build host has no browser installed, so web verification is `web/build_web.sh` plus HTTP/MIME checks and the native headless screenshot. A real browser smoke test must be done on a phone or desktop client.

## Headless screenshot

The native window is not available without a display, but the built binary can render a frame:

```sh
./bd-traffic-control --headless-render /tmp/opencode/bd-main.png --frames 2
```

The headless runner activates the first button, so this lands on the live board. To inspect the title card, temporarily use a no-op message handler or a preview entry that ignores `.Start`.
