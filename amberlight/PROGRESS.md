# Amberlight — handoff

**Branch:** `prototype/amberlight-3d`, based on the approved Undertow map (`a441cfa`). See [OVERVIEW.md](OVERVIEW.md) for the creative and technical direction.

**Run:** From the repo root, `npm run dev:3d` → `/amberlight/`. For a production-size preview run `npm run build:3d` then `npm run preview:3d`. Add `?stats` for timing. WASD moves, mouse or arrows turn, Shift sprints, Space uses Super Speed, E uses a pickup, C swaps cameras, P pauses.

**Fjord:** `terrain.js` spaces the Undertow survey at 80 px/unit while runners retain 104 px/unit. The ice and snow meshes share a grid; use `world.icy(p)` for traction, `world.ground(p)` for height. Both timber decks arch. The active gates link the northwest high pass to the harbor approach. The central arch is a landmark.

**Movement:** `stride.js` plants feet, shifts weight between hips and counter-rotates the shoulders and tail. Sprint lengthens the stride. Descents give a small speed advantage. Both cameras follow slope and footfalls, with reduced-motion support. Portal entry takes 180 ms; the exit rotates view and momentum together and blooms for 380 ms.

**Solid runners:** `contact.js` uses rotating snout-to-tail outlines for blocking and egg tags. Glancing hits preserve sideways movement. Terrain navigation still uses the smaller foot radius.

**Skills:** `powers.js` and `fieldFx.js` handle Super Speed, Mort’s Quick Blast, portals, six modeled pickups and timed Icequake, Pickup Rush or Power Surge events. Shared 2D field rules use milliseconds; runner timers use seconds. Shift is a separate 1.32× stamina sprint; Super Speed gives 1.6× for 1.5 seconds.

**Verified:** `npm run check:3d` (19 tests), `npm run build:3d`, `npm run typecheck` and formatting passed. Checked side views, slopes, portal transitions and emulated touch in Chrome. Apple M1 Chrome: ~1.16 MB compressed, 60 FPS at 1280×720, 18.1 ms p95 frame interval over 5.2 seconds.

**Next:** Check chase spacing, weight transfer and portal orientation with players. Check sustained performance on real phones. The 3D match is solo only.

**For the next agent:** After each meaningful change, refresh the status, checks and next step here. Keep it short, distinguish measured results from targets, and flag blockers. Update the overview if the direction changes.
