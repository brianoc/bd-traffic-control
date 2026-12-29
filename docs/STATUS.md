# BD Traffic Control — Current Status

*What exists in the repository today, how it is put together, and how to build and run it. For design intent see [DESIGN.md](DESIGN.md).*

## Summary

BD Traffic Control is a working Blood prototype of an orbital traffic-control game. It has:

- a **native desktop build** using `pkg/ui`;
- a **Wasm/browser build** using `pkg/ui.web`, served tailnet-only on osprey;
- a playable single open-ended shift with two traffic streams, three staging lanes, two docking ports, fuel costs, timing-based capture, departures, scrubbing, scoring, and pause/resume;
- an original procedural pixel-art interface drawn with `ui.canvas` and styled `ui` panels;
- 15 passing tests, including domain rules and a headless UI build smoke test.

## What works

### Gameplay

- **Title card** with `OPEN SHIFT`.
- **Traffic stream**:
  - `LIFT-xx` contacts enter LOW.
  - `BURN-xx` contacts enter HIGH.
  - New contacts spawn every 7–13 s until 7 active ships.
- **Three staging lanes**: LOW, STATION, HIGH with circular-orbit abstraction:
  - station-relative drift: `+0.26`, `0`, `-0.15` rad/s;
  - station absolute map rate: `0.30` rad/s; every lane is prograde;
  - relative velocities: `+160`, `0`, `-180` m/s;
  - fuel cost: 12 for LOW↔STATION, 10 for STATION↔HIGH.
- **Transfers**: `RAISE`/`LOWER` on adjacent lanes; 2.4 s burn–coast–circularize transfer (departure kick, easing coast, arrival circularization) with the same net phase change as a linear blend; fuel spent immediately.
- **Docking**:
  - requires holding on STATION, an angular error within ±0.24 rad of the station, a free port, and at least 2 fuel (1 spent + 1 undock reserve);
  - consumes 1 fuel, occupies port A or B, scores +100;
  - docking availability is reflected by the absence/presence of the `DOCK` button; no explanatory sentence is shown.
- **Departures**: `UNDOCK` spends 1 fuel, frees the port immediately, and sends the ship to HIGH as a departing transfer. On completion the ship is removed and scores +120.
- **Scrub**: removes a holding ship, scores −40, and keeps the selection valid.
- **Selection**: click a traffic row or a ship marker. The selected ship gets a cream ring on the map and an amber row in the list.
- **Event tape**: last five log lines; newest is highlighted.
- **Pause/Resume**: simulation time stops, pending timer ticks drain harmlessly, planned commands still work while paused.
- **Clock**: `T+ mm:ss` shift time shown in the header.

The board is intentionally open-ended; there is no shift end, win/lose condition, debrief, or persistence yet.

### Presentation

- Fixed 1200×780 logical layout with:
  - orbital section map (750×648 canvas);
  - three stat cells: contacts, ports, score;
  - traffic strip list (7-row capacity);
  - contact strip with orbit, mode, fuel bar, relative ΔV, phase/transit state, and command buttons with costs;
  - event tape.
- Map draws in the inertial prograde frame:
  - station icon and capture gate rotate with `STATION_RATE`;
  - port sockets and docked ships rotate with the station;
  - all ships orbit counterclockwise;
  - transfer trails are six-segment curved arcs following the ship's burn–coast–circularize path from the origin lane.
- Canvas usage is about 83 strokes and up to 14 ship triangles on the map, within the 256/128 limits.
- No tutorial paragraphs, action-hint line, map-instruction line, or orbit key row; only controls, readings, and event feedback.
- Palette and typographic details are in [DESIGN.md](DESIGN.md).

### Web shell

- Landscape fixed-board layout scaled with CSS transform to fit the viewport.
- Portrait phones show a `ROTATE DEVICE` card.
- First pointer/key press requests fullscreen and landscape lock.
- A top-right `FULLSCREEN` button remains available if the automatic request is rejected; it hides when fullscreen is active.
- Manifest declares `display: fullscreen`, `display_override: ["fullscreen", "standalone"]`, and `orientation: landscape`.
- PWA icons `192` and `512` are generated pixel-art rings/planet/station icons.

## Source layout

```text
bd-traffic-control/
  main.blood                  # model, simulation, UI, canvas map, desktop main()
  main_tests.blood            # 15 tests
  package.blood               # bd_traffic_control, depends on ui
  workspace.blood             # members: ".", "web"
  package.lock                # pinned Blood first-party packages
  README.md                   # overview + commands
  AGENTS.md                   # agent working notes
  docs/
    DESIGN.md                 # design intent and roadmap
    STATUS.md                 # this file
  web/
    package.blood             # bd_traffic_web Wasm cdylib, depends on root + ui.web
    main.blood                # open/step/edit/read surface exports
    host.js                   # Blood Web host + local perf patches from blood-racer
    patch_ui_wgsl.py          # straight-stroke shader patch
    build_web.sh              # builds/stages web/dist
    index.html, app.js        # landscape shell, fitting, fullscreen, rotate prompt
    manifest.webmanifest      # PWA metadata
    serve.py                  # loopback static server on 127.0.0.1:8096
    bd-traffic-control-web.service
    icon-192.png, icon-512.png
    dist/                     # generated, git-ignored
```

## Model and message flow

### State

`State` in `main.blood` holds:

- `ships: Vec<Ship>`, `selected`, `next_id`;
- shift/runtime state: `running`, `paused`, `tick_pending`, `shift_time`, `spawn_timer`, `last_ns`, `host_now_ns`, `rng_seed`;
- score counters: `score`, `docked_total`, `departed_total`, `scrubbed_total`;
- `log: Vec<str>`.

`Ship` holds:

- identity: `id`, `callsign`, `kind`;
- position/motion: `orbit`, `phase`, `mode`, transfer fields, duration, `port`;
- resources: `fuel`.

`phase` is always the station-relative angle. The map adds `station_angle(s) = shift_time * STATION_RATE` to display the inertial prograde frame; docking logic uses relative phase only.

### Messages

`Msg` variants: `Start`, `Tick`, `Pause`, `Select { id }`, `Raise`, `Lower`, `Dock`, `Undock`, `Scrub`.

`apply` handles all messages and schedules the next `.Tick` through `ui.Cmds.after(std.time.millis(33), ...)`.

### Time

- Native: `now_ns(s)` falls back to `std.perf.now_ns()` when `host_now_ns == 0`.
- Web: `web/main.blood` sets `state.host_now_ns` from the JS `performance.now()` timestamp passed into `step_surface` before every step.
- `dt` is clamped to 0.05 s.
- `tick_pending` prevents double-scheduling around pause/resume.

### Key functions

| Area | Functions |
|---|---|
| Orbit model | `orbit_radius`, `orbit_rate`, `orbit_rel_dv`, `station_angle`, `raise_target`, `lower_target`, `transfer_cost`, `ship_orbit_radius`, `ship_rel_dv` |
| Simulation | `add_ship`, `spawn_ship`, `advance`, `order_raise`, `order_lower`, `order_dock`, `order_undock`, `order_scrub`, `can_*`, `free_port`, `port_occupied` |
| Map painting | `map_geom`, `map_xy`, `orbit_pt`, `port_point`, `ship_screen_point`, `pick_ship`, `paint_planet`, `paint_ship_marker`, `paint_map` |
| UI | `draw_start`, `draw_header`, `draw_map_panel`, `draw_traffic_panel`, `draw_selected`, `draw_log`, `draw`, `draw_side` |
| Entry | `main()` calls `ui.run("BD Traffic Control", 1200, 780, new_state(), draw, on)` |

## Tests

`main_tests.blood` covers 15 cases:

1. Seeded shift starts quiet with three strips.
2. Lane relative drift and relative velocity signs.
3. Adjacent-only lane graph.
4. Holding drift in the station frame.
5. Timing a LOW→STATION raise into the capture window.
6. HIGH→STATION lowering timing.
7. Transfer burn kicks and preserved net phase.
8. Insufficient-fuel refusal and log message.
9. Docking requirements (station orbit, window, port, reserve).
10. Two-port fill, port release, undock departure and scoring.
11. Scrubbing and selection cleanup.
12. Spawn cap and mixed-direction traffic.
13. Clock and fuel-bar formatting.
14. Prograde inertial rates and station angle.
15. Headless build of title card and live board.

## Build and run

```sh
cd /home/ubuntu/bd-traffic-control
blood test
blood check
blood lint
blood run
blood build bd_traffic.main -o bd-traffic-control
```

Native build requirements are described in `blood guide ui` (Vulkan/wgpu-native, Wayland or X11, Clang, FreeType/HarfBuzz/Fontconfig). On this headless host, render a PNG with:

```sh
./bd-traffic-control --headless-render /tmp/opencode/bd-main.png --frames 2
```

## Web build and hosting

```sh
web/build_web.sh
```

This builds `bd_traffic_web` to `web/dist/surface.wasm` and copies the browser host, shader, HTML shell, JS, manifest, and icons into `web/dist`.

On osprey:

- `bd-traffic-control-web.service` runs `python3 web/serve.py` on `127.0.0.1:8096` with `Cache-Control: no-store` and correct `.wasm` / `.webmanifest` / `.js` MIME types.
- `tailscale serve --bg --https=8446 http://127.0.0.1:8096` exposes it tailnet-only.
- URL: <https://osprey.gibbon-skink.ts.net:8446/>
- Unit file: `/etc/systemd/system/bd-traffic-control-web.service`; source copy in `web/bd-traffic-control-web.service`.

`web/host.js` and `web/patch_ui_wgsl.py` are copies of the working `blood-racer` web host patches: short-deadline timers wait on `requestAnimationFrame`, pointer moves coalesce per frame, DPR is capped at 1.5, and straight shader strokes use analytic projection.

The build host has no browser installed. Web verification here is therefore limited to:

- successful Wasm compile via `web/build_web.sh`;
- service active and loopback/tailnet HTTP 200;
- correct content types and no-cache headers;
- native headless screenshot for the shared UI code.

Real-browser smoke testing must be done on a phone or desktop client.

## Known limitations and rough edges

- No shift end, debrief, win/lose condition, difficulty curve, or persistence.
- No cargo/crew types, priorities, or asymmetric ship stats; all ships differ only by kind, initial phase, and fuel.
- No audio.
- No keyboard shortcuts yet; controls are pointer/touch only.
- No abort-command for a transfer once started.
- Open-ended traffic can eventually fill the board; there is no explicit "station overwhelmed" feedback beyond a full contact list and full ports.
- Map selection uses small pointer hit radii (17 px for ships, 12 px for docked ships at logical scale), which is fine on desktop and questionable on a phone.
- Fixed 1200×780 logical layout: on a phone in landscape, text is small even though it fits.
- `web/host.js` has one pointer track; simultaneous multi-touch gestures are not supported by this host version.
- No save/replay, scenario selection, or deterministic seed UI. RNG state is internal.
- Headless screenshot runner auto-activates the first button, so it lands on the live board rather than the title card. Inspect the title card with a temporary no-op message handler or preview entry.

## Verification checklist for changes

After game/UI changes:

```sh
blood test
blood check
blood lint
blood build bd_traffic.main -o bd-traffic-control
web/build_web.sh
```

If layout, row counts, fonts, or map limits changed, render and inspect a fresh headless screenshot. If map geometry changed, check that clicking markers still selects ships (shared `map_geom` + MAP_W/MAP_H constants). After web changes, refresh <https://osprey.gibbon-skink.ts.net:8446/> on a tailnet browser.
