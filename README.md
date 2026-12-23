# Chase Dinosaurs

A fast chase game (1-minute solo rounds, 2-minute online matches). There is one golden egg. Whoever holds it is the target and
everyone else hunts them. Whoever is holding it when the timer hits zero wins.

- **Solo** against three bots on Easy, Normal or Hard. Works offline.
- **Multiplayer** with up to four players over room codes or public rooms. Bots fill the
  empty seats. Proximity voice chat.
- Five dinos, each with a passive and a power that unlocks five seconds after GO:
  Super Speed, directional Quick Blast, Invincibility Shield, Blink or Mirage.
  Mira splits into three for four seconds. Steer the one marked YOU. All three
  show the egg while you hold it, but only the real Mira can give it up.
  The decoys scatter when you have the egg and chase the carrier or loose egg otherwise.
- Run over a pickup (cyan cross on the map). Use the item with E, controller X or its
  touch button. Space, controller A or the bolt triggers your dino's own power.
  The single-use Dash carries you up to ten tiles in your aimed direction, stopping at obstacles.
- **Whispering Ruins:** Race across the narrow center bridges or head through
  the orchard, north gallery and southern terraces to intercept the carrier.
  Walk across stepped platforms; water, pillars and tree trunks block the chase.
  Worn paving hides pressure plates that open canal shortcuts or bar direct bridges.
  Bridge walls block for 8.5 seconds as they rise, hold and sink. Shortcut
  walls sink first, leaving 4.5 seconds to cross. Look for gold cracks
  in the southern walls to slip through. Touch a glowing fountain rim to
  refresh a spent native power; that fountain goes dark for everyone for 20s.
  Only the egg wakes a guardian. Clear the red ring before the slam (0.9s),
  or bait pursuers into it. Shields protect against the knockback.
  Follow matching colors and dashed lines on the minimap.
  All four gates change partners after each trip. Sky Feather extends their reach.
  The island uses [Rafael Matos's Ancient Ruins free demo](https://rafaelmatos.itch.io/epic-rpg-world-pack-free-demo-ancient-ruins-asset-tileset).
  To rebuild the level with Pillow, run `python3 scripts/bake_ruins.py /path/to/demo.zip`.
  Keep the source pack outside the repository; its artwork is subject to the artist's license.
- **Inferno Keep:** When the center drawbridges retract, flank through the
  outer galleries, take one of four permanent bridges or cross on cooled stones.
  The gates in the southwest and northeast vaults lead around the slag pits.
  Lava slows you to 42% speed. Use Sky Feather to glide
  over it. A flashing **!** means a vent is about to erupt and knock you back.
- **Frostbite Fjord:** Follow the diagonal ice run across the fossil basin,
  intercept from the northern pass or brake on the timber bridges over the two inlets.
  The two horn gates with turquoise diamonds are linked. Skate 30% faster, drift through corners,
  or cut through snowy pine stands for grip. Footprints reveal recent tracks.
  Sky Feather gives full grip at ice speed.
  Choose the arena in Solo or when creating a room. Quick Play picks one per room.
  To rebuild the original Undertow artwork, scenery atlas and frame table, install the server
  dependencies and `python3 -m pip install Pillow numpy scipy resvg-py`, then run
  `python3 scripts/bake_undertow.py` from the repository root. Run `python3 scripts/bake_undertow_cast.py`
  to rebuild the Fjord's illustrated runners and powered forms. Their 24-pose stride advances
  one frame per eight world units, so contact follows movement even when skating or sprinting.
  To rebuild both arenas, run `python3 scripts/bake_fire_ice.py - "/path/to/All Tiles Free Ver..png"`
  with [Dungeon Gathering Fire Zone Expansion Free by Jose Javier (SnowHex)](https://snowhex.itch.io/dungeon-gathering-fire-zone-expansion)
  for Inferno. Keep the original pack outside the repository.
- **Summer Plains:** Wade through the western stream at 35% speed or take either bridge at full speed.
  Cut through the winding bamboo pass or circle the grove. Amber rifts link the
  east and west gates. Both close for two seconds after a crossing.
- Each round has a 75% chance of events: one in solo, one or two online. Meteor strikes and hot craters knock
  you back and stun you for one second. In Whispering Ruins, Arcane Storm replaces
  meteors: violet runes warn of lightning, and the ground clears just after the strike.
  Frostbite Fjord gets Icequake instead. Cracks spread across the skating lanes
  before spikes erupt and freeze you for 0.75 seconds. Snow is safe.
  Dodge the hazards, race for the bonus
  item near centre during Pickup Rush, or enjoy double recharge during Power Surge.
  Up to three regular pickups share the whole map. Each site spawns at most twice.

Play: **https://chasedinosaurs.fun** · Roadmap: [`ROADMAP.md`](ROADMAP.md)

A product of **[Abstract Studio](https://abstractstudio.in)**. Proprietary, see [License](#license).

## ETHGlobal Mumbai 2026

Entered in a Continuity track (Ship a Feature). Everything up to tag
`pre-ethglobal-mumbai-2026` (`1dcafa3`, 2026-10-07) existed before the event. Only the work
after it is new.

- Built at the event (details in the PRD):
  - Admin-only spectator mode: organisers watch any live match from `/admin`
  - Points (1 a second with the egg, 5 a steal, 30 for the win) and a live board in every match
  - An all-time leaderboard at `/leaderboard`: longest hold, most steals, wins
  - Xbox controller support on PC
  - The phone stick on either side
  - Settings → Controls for keyboard and mouse, controller and phone, with a live check
  - Player names: pick one, and it shows in rooms, over your dino, on the boards and results
  - A controller in every menu: D-pad to move, A to press, B to go back
- Docs:
  - [PRD](docs/ethglobal-mumbai/PRD.md): what we're building, and what came before
  - [Plan and build log](docs/ethglobal-mumbai/PLAN.md): one entry per push
  - [AI usage](docs/ethglobal-mumbai/AI_USAGE.md): attribution by file, and every prompt

```bash
git log --oneline pre-ethglobal-mumbai-2026..main   # what was built at the event
git diff --stat pre-ethglobal-mumbai-2026..main
```

---

## Layout

```
.
├── src/            web app: React + TypeScript + Phaser 3 (Vite)
│   ├── screens/    home, mode select, solo setup, lobby, play, results, support, legal
│   ├── scene/      the Phaser game (gameScene.ts) and its bootstrap
│   ├── components/ in-game HUD, touch controls, pause menu, voice chat
│   ├── providers/  the app-wide Socket.IO connection
│   └── store/      Zustand game state
├── public/         sprites, tiles, audio, icons
├── server/         multiplayer server: Express + Socket.IO (tsx)
├── docs/ethonline/ the ETHOnline 2026 hackathon plan and submission, kept for history
└── render.yaml     server deploy blueprint (Render)
```

The web app and the server are separate packages that talk only over Socket.IO.

## Run it locally

```bash
npm install                 # web app
npm --prefix server install # server

# terminal 1: multiplayer server on :3001
npm run server:dev

# terminal 2: web app on :5173
npm run dev
```

Open http://localhost:5173. Solo works without the server, including local bot banter;
multiplayer needs it.

To test two players, use two browser profiles (or one normal and one private window).
Two tabs in the same profile share a player id.

## Environment

**Web app** (`.env.local`, all optional, all public: `VITE_*` values ship in the bundle):

| Var | Default | |
|---|---|---|
| `VITE_SOCKET_URL` | `http://localhost:3001` on localhost, otherwise the production server | Multiplayer server. Any build can also be pointed elsewhere at runtime with `?server=<url>` (remembered on that device; `?server=` clears it). |
| `VITE_SHOW_NETSTATS` | `false` | Round-trip time and FPS overlay. `?netstats=1` also works. |

**Server** (`server/.env`, see [`server/.env.example`](server/.env.example)):

| Var | |
|---|---|
| `CORS_ORIGIN` | Comma-separated allowed origins. Required in production. |
| `AI_API_KEY`, `AI_MODEL` | Optional generated taunts and results. All modes work with local bot tactics and scripted lines without these. **Secret; server only.** |
| `AI_BASE_URL` | Optional alternative OpenAI-compatible endpoint, including `/v1`. Defaults to OpenAI. |

## Build and deploy

```bash
npm run build     # typecheck + production build into dist/
npm run preview   # serve dist/ locally
```

- **Web app → Vercel.** [`vercel.json`](vercel.json) builds with `npm run build`, serves
  `dist/`, and rewrites unknown paths to `index.html` so deep links like `/join/ABC123`
  work. Set `VITE_SOCKET_URL` in the project env if the server isn't at the default URL.
- **Server → Render.** [`render.yaml`](render.yaml) is a Blueprint (`rootDir: server`,
  health check `/health`, region Frankfurt). Set `CORS_ORIGIN` to the site URL.

## Performance monitoring

`GET /metrics` on the Socket.IO server returns JSON. Poll every 5–15 seconds to
record history. `/health` remains the liveness check. Counts are per server process
and reset on restart.

- Live: rooms, active matches, connected human seats (including lobbies) and all sockets.
- Totals: starts, completions, rooms emptied mid-match, player disconnects and
  successful rejoins during the grace period. `completionRate` excludes active matches.
- `latest` (null for the first five seconds): CPU as a percent of one core, resident
  memory, p99 event loop delay (10 ms sampling resolution) and incoming/outgoing
  Engine.IO message and payload byte rates, excluding transport headers.
- `latest.clients`: each visible multiplayer client contributes its most recent
  five-second sample within 15 seconds. Includes FPS median and 10th percentile,
  median and p95 round-trip ping, and the percentage of frames over 33.3 ms.
  Missing observations are null. No names, room codes or socket IDs are exposed.

## Installable (PWA)

The first visit to character selection, a lobby or a match starts loading the engine
and registering the offline cache. Installed apps also enable caching on launch.
Once the production service worker finishes caching the game (code, sprites, tiles,
audio, fonts), solo works with no connection. New versions download in the background and offer an **Update**
button, never during a match. Android and desktop Chrome get an **Install app** button on
the home screen; iOS Safari gets a one-time "Share → Add to Home Screen" hint.

Installed, it opens fullscreen in landscape. If a phone opens it in a window anyway (a
plain home-screen shortcut, a browser without fullscreen apps, an install from an older
manifest), the first tap takes it fullscreen ([`src/lib/fullscreen.ts`](src/lib/fullscreen.ts)).
Long-press the icon for Solo, Quick Play and Friends shortcuts. iPhone Safari can't hide its
bars for a web page; installed to the Home Screen it opens without them.

Service workers only run in production builds; check with `npm run build && npm run preview`.

## Native apps (iOS and Android)

The same web build runs inside [Capacitor](https://capacitorjs.com) shells in `android/` and
`ios/`. Native extras: landscape lock, hidden status bar, real haptics, the Android back
button (opens the pause menu mid-match), and a reconnect check when the app resumes.

```bash
npm run android   # build, sync, open in Android Studio
npm run ios       # build, sync, open in Xcode (macOS)
npm run apk       # build a debug APK from the command line (needs the Android SDK)
```

- **APK without Android Studio:** every push builds a debug APK on GitHub Actions
  ([`.github/workflows/android.yml`](.github/workflows/android.yml)). Download it from the
  run's **Artifacts** and sideload it.
- **Server CORS:** add `https://localhost` (Android) and `capacitor://localhost` (iOS) to the
  server's `CORS_ORIGIN`.
- **Bundle id:** `fun.chasedinosaurs.app` in [`capacitor.config.ts`](capacitor.config.ts).
  It's permanent once published, so confirm it before the first store upload.
- **Icons and splash:** generated from `resources/` with
  `npx @capacitor/assets generate --assetPath resources`.

## How a match works

- The arena is generated from a seeded RNG, so every client in a room builds the same map.
- Each client simulates its own dino and sends its position about 30 times a second; other
  players are dead-reckoned between packets.
- Dinos block one another. Run into the carrier to steal at body contact, or slide
  around a defender. Dash stops on contact; Blink can cross a dino but must land clear.
- The server decides who holds the egg: clients only *claim* it, and the server checks each
  claim against the positions it has seen and broadcasts the new owner with a sequence
  number, so every screen agrees. It also runs the clock and names the winner.
- One client in each room steers the bots and broadcasts their positions. If it drops, the
  next client takes over within about a second.
- Bot tactics are local (`src/scene/botTactics.ts`): the nearest chaser goes straight in,
  the next cuts off the escape, a third covers the lane. Easy / Normal / Hard tune speed,
  prediction, reaction time, teamwork and power use.
- Bots talk when something happens (a steal, a loss, closing in, ten seconds left). The
  server asks the LLM for one short line (`server/src/botVoice.ts`); with no key, or no
  answer within about a second, the bot uses a canned line for its persona. The results
  screen gets a one-line roast the same way.
- The round clock runs off the wall clock (the server's, online), so it keeps real time at
  any frame rate.

## License

Copyright © 2026 [Abstract Studio](https://abstractstudio.in). All rights reserved. See [`LICENSE`](LICENSE).
Third-party art is credited in [`CREDITS.md`](CREDITS.md) and stays under its authors'
licenses.
