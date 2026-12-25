# Amberlight — Chase Dinosaurs in 3D

**Goal:** Find out whether stealing the golden egg and escaping a pursuer feels better in 3D while keeping the game quick to open in a browser, including on phones.

The first playable slice is a 45-second solo match in Frostbite Fjord’s fossil basin. You play Doux against Mort. Grab the egg, bump the carrier to steal it, and hold it longest. Third-person chase is the default; first-person is a comparison. Ice should reward planning a turn, snow should restore control.

## Direction to preserve

- Keep the approved **Amberlight** look: athletic dinosaurs with recognizable silhouettes, warm highlights against blue ice, carved horn gates and the submerged fossil. Doux is lean and crested; Mort is heavier and horned. Review substantial art changes in stills before implementation.
- Favor readable pursuit, planted feet and responsive controls. Use the same geometry for rendering, navigation and collisions. Trunks, rock walls and pillars block; steps and floors are traversable.
- Use Three.js and a lightweight ground-plane simulation for this experiment. The `/amberlight/` entry is separate from the Phaser game. Compare actual loading and frame times before adding heavier technology.

Validate the feel and mobile performance before expanding to the full cast, arenas or multiplayer. The longer-term target remains at least ten concurrent rooms. Keep the existing 2D game playable.

**Handoff:** Read [PROGRESS.md](PROGRESS.md) next. Update this file only when the agreed direction or scope changes.
