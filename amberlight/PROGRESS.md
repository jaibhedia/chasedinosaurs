# Amberlight — handoff

**Branch:** `prototype/amberlight-3d`, based on the approved Undertow map (`a441cfa`). See [OVERVIEW.md](OVERVIEW.md) for the creative and technical direction.

**Run:** From the repo root, `npm run dev:3d` → `/amberlight/`. For a production-size preview run `npm run build:3d` then `npm run preview:3d`. Add `?stats` for timing. WASD moves, mouse or arrows turn, Shift sprints, C swaps cameras, P pauses.

**Built:** A solo Doux–Mort round with egg transfers, scoring, sprint, ice drift, collision, radar and replay. The approved stills are now an interactive Three.js scene. `main.js` ties the cameras and HUD to `match.js`; `fjord.js` builds the arena; `dinosaurs.js` and `stride.js` handle the cast and motion.

**Movement pass:** Smaller runners, a wider basin and a higher chase view. Doux uses the 2D speed and response curves; `terrain.js` supplies both visible snow and traction. Strides follow actual travel, with planted feet, contact shadows and fading prints.

**Verified:** `npm run check:3d` (JS check and six simulation tests) and `npm run build:3d` passed. Chrome smoke tests covered pickup, sprint, camera switching, pause/restart and emulated touch. Desktop baseline: ~1.14 MB compressed, 60 FPS at 1280×720 on Apple M1 Chrome (5.2-second sample).

**Next:** Get player feedback on snow reversals, ice turns and chase spacing against the original 2D game. Check sustained performance on real phones before expanding scope.

**For the next agent:** After each meaningful change, refresh the status, checks and next step here. Keep it short, distinguish measured results from targets, and flag blockers. Update the overview if the direction changes.
