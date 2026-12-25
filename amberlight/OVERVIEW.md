# Amberlight — Chase Dinosaurs in 3D

**Goal:** Find out whether stealing the golden egg and escaping a pursuer feels better in 3D while keeping the game quick to open in a browser, including on phones.

The prototype is a 45-second solo match across the full Undertow layout of Frostbite Fjord. You play Doux against Mort. Grab the egg, bump the carrier to steal it, and hold it longest. Use the two crossings, portals, character powers and six pickups to change the chase. Ice rewards planning a turn; snow restores control.

## Direction to preserve

- Keep the approved **Amberlight** look: athletic dinosaurs with recognizable silhouettes, warm highlights against blue ice, carved horn gates and the submerged fossil. Doux is lean and crested; Mort is heavier and horned. Review substantial art changes in stills before implementation.
- Use the 2D Fjord as the reference for base speed, stopping and reversals. Give the 3D chase wider lanes, rolling ice and snow, and arched crossings. Feet plant on the visible terrain. Trunks, rock walls and pillars block; steps and floors are traversable.
- Doux runs light and low; Mort plants more heavily and rolls his shoulders. Sprint changes reach and posture. Tie subtle chase sway and stronger first-person motion to the feet, respecting reduced motion.
- Use Three.js and a lightweight ground-plane simulation for this experiment. The `/amberlight/` entry is separate from the Phaser game. Compare actual loading and frame times before adding heavier technology.

Validate the feel and mobile performance before expanding to the full cast, arenas or multiplayer. The longer-term target remains at least ten concurrent rooms. Keep the existing 2D game playable.

**Handoff:** Read [PROGRESS.md](PROGRESS.md) next. Update this file only when the agreed direction or scope changes.
