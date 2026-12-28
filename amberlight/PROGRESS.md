# Amberlight — handoff

**Branch:** `prototype/amberlight-3d`, based on the approved Undertow map (`a441cfa`). See [OVERVIEW.md](OVERVIEW.md) for the creative and technical direction.

**Run:** `npm run dev:3d` → `/amberlight/`. For a production-size preview run `npm run build:3d` then `npm run preview:3d`. Add `?stats` for timing. W runs, A/D bank into a turn, R + A/D skids into a sharp cut (or kicks off a nearby ice wall), Q grabs/saves, Shift swipes the tail, Space uses Super Speed, E uses a pickup, C swaps cameras, P pauses.

**Fjord:** `terrain.js` spaces the Undertow survey at 60 px/unit while runners retain 104 px/unit. Two raised shortcuts split the inlets inside the original crossings. The radar, terrain and bot use the same shoreline. Use `world.icy(p)` for traction, `world.ground(p)` for height. Portals link the high pass and harbor.

**Movement:** `turn.js` turns steering into a bank that builds over ~0.3 s and carves at 2.4 rad/s; the camera follows the runner's heading. A cut is a cartoon drift: for 0.36 s the runner keeps sliding on the old line, braced and leaning back while the body swings 90° to the new heading and the camera trails round; the legs then wheel-spin and it launches along the new heading at ~55% pace, back to full by 2.05 s (`turn.cutMotion`). Within 1.5 units of a glacier face, pillar, trunk or hall (`terrain.iceFace`), the same key kicks off it: a glowing ring marks the surface, the runner sticks for 0.14 s with a foot on it, then springs away at 118% speed with shards, a crack, a lens punch and a "Wall kick!" pop. `stride.js` blends the alternating jog into a cheetah-style bound as `drive` rises: both feet strike together (Doux 5.5% stagger, Mort 11%, a heavier half-bound), the body vaults clear of the ice, stretches on the push with both forearms reaching, then curls with the legs gathered under before landing. Skids drop back to frantic alternating steps. First-person arms pump together and the view dips once per leap. `arenaFx.turnMarks` draws fading claw grooves. Base speed is the previous 1.32× sprint, with a 14% carrier penalty. `contact.js` blocks at the haunches, torso and head.

**Duel:** `duel.js` checks range and line of sight. The swipe lasts 320 ms with 140 ms of early Save tolerance. Breaking range can also evade it. New possession is protected for 1.65 s. Rear-only tail swipe briefly deflects a pursuer, then cools down for 4.5 s. `hands.js` handles first-person claws, juggling and transfers. `pressure.js` drives the holder's red vignette (from 6.5 units), the pulsing fire rim inside grab range, the large Bangers callout and the outcome ripple; Bangers is bundled under `art/` with its OFL licence.

**Skills:** `powers.js` and `fieldFx.js` handle Super Speed, Mort’s Quick Blast, portals, six pickups and field events. Dash has a shock ring, Super Speed a twisting wake. First person uses peripheral streaks. Shared field rules use milliseconds; runner timers use seconds.

**Verified:** `npm run check:3d` (25 tests), `npm run build:3d`, `npm run typecheck` and formatting passed. Checked gallop side views, skid and wall kick, vignette stages and outcome ripple, and timed saves on keyboard and emulated touch. Apple M1 Chrome: ~1.2 MB compressed, 60 FPS at 1280×720, 18.5 ms p95 frame interval over 5.2 seconds.

**Next:** Playtest bank rate, cut recovery and wall-kick reach. Tune vignette intensity on real phones. Amberlight is still solo only; Mort does not use cuts yet.

**For the next agent:** After each meaningful change, refresh the status, checks and next step here. Keep it short, distinguish measured results from targets, and flag blockers. Update the overview if the direction changes.
