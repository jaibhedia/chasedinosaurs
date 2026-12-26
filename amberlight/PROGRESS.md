# Amberlight — handoff

**Branch:** `prototype/amberlight-3d`, based on the approved Undertow map (`a441cfa`). See [OVERVIEW.md](OVERVIEW.md) for the creative and technical direction.

**Run:** `npm run dev:3d` → `/amberlight/`. For a production-size preview run `npm run build:3d` then `npm run preview:3d`. Add `?stats` for timing. WASD gallops, mouse or arrows turn, Q grabs/saves, Shift swipes the tail, Space uses Super Speed, E uses a pickup, C swaps cameras, P pauses.

**Fjord:** `terrain.js` spaces the Undertow survey at 60 px/unit while runners retain 104 px/unit. Two raised shortcuts split the inlets inside the original crossings. The radar, terrain and bot use the same shoreline. Use `world.icy(p)` for traction, `world.ground(p)` for height. Portals link the high pass and harbor.

**Movement:** `stride.js` plants feet and animates the gallop, lunge, stumble and tail. Base speed is the previous 1.32× sprint, with a 14% carrier penalty. `contact.js` blocks at the haunches, torso and head. Both cameras follow slope and footfalls.

**Duel:** `duel.js` checks range and line of sight. The swipe lasts 320 ms with 140 ms of early Save tolerance. Breaking range can also evade it. New possession is protected for 1.65 s. Rear-only tail swipe briefly deflects a pursuer, then cools down for 4.5 s. `hands.js` handles first-person claws, juggling and transfers.

**Skills:** `powers.js` and `fieldFx.js` handle Super Speed, Mort’s Quick Blast, portals, six pickups and field events. Dash has a shock ring, Super Speed a twisting wake. First person uses peripheral streaks. Shared field rules use milliseconds; runner timers use seconds.

**Verified:** `npm run check:3d` (22 tests), `npm run build:3d`, `npm run typecheck` and formatting passed. Checked both camera views, shortcuts and timed saves on keyboard and emulated touch. Apple M1 Chrome: ~1.17 MB compressed, 60 FPS at 1280×720, 17.8 ms p95 frame interval over 5.2 seconds.

**Next:** Playtest Save timing and escape space. Check real phones and eventually four-player congestion. Amberlight is still solo only.

**For the next agent:** After each meaningful change, refresh the status, checks and next step here. Keep it short, distinguish measured results from targets, and flag blockers. Update the overview if the direction changes.
