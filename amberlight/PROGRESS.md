# Amberlight — handoff

**Branch:** `prototype/amberlight-3d`, based on the approved Undertow map (`a441cfa`). See [OVERVIEW.md](OVERVIEW.md) for the creative and technical direction.

**Run:** From the repo root, `npm run dev:3d` → `/amberlight/`. For a production-size preview run `npm run build:3d` then `npm run preview:3d`. Add `?stats` for timing. WASD moves, mouse or arrows turn, Shift sprints, Space uses Super Speed, E uses a pickup, C swaps cameras, P pauses.

**Fjord:** `terrain.js` imports the Undertow survey from `src/scene/fjord.ts` for the coast, seven shelves, crossings, ice lanes and obstacles. `fjord.js` renders the harbor, halls, arches and fossil ice. `match.js` routes Mort around the same obstacles; `main.js` draws the radar and cameras.

**Movement:** `stride.js` gives Doux and Mort different timing, heel recovery, lean, arm and tail motion. Sprint lengthens each stride. First-person sway, dip and roll follow the same footfalls, with reduced-motion support.

**Solid runners:** `contact.js` uses rotating snout-to-tail outlines for blocking and egg tags. Glancing hits preserve sideways movement. Terrain navigation still uses the smaller foot radius.

**Skills:** `powers.js` and `fieldFx.js` handle Super Speed, Mort’s Quick Blast, portals, six modeled pickups and timed Icequake, Pickup Rush or Power Surge events. Shared 2D field rules use milliseconds; runner timers use seconds. Shift is a separate 1.32× stamina sprint; Super Speed gives 1.6× for 1.5 seconds.

**Verified:** `npm run check:3d` (17 tests), `npm run build:3d`, `npm run typecheck` and formatting passed. Checked side views at eight phases per gait, keyboard abilities and emulated touch in Chrome. Apple M1 Chrome: ~1.16 MB compressed, 60 FPS at 1280×720, 18.5 ms p95 frame interval over 5.2 seconds.

**Next:** Get feedback on first-person comfort, sprint and Quick Blast timing. Check sustained performance on real phones. The 3D match is solo only.

**For the next agent:** After each meaningful change, refresh the status, checks and next step here. Keep it short, distinguish measured results from targets, and flag blockers. Update the overview if the direction changes.
