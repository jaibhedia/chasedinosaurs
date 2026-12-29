# Amberlight — Chase Dinosaurs in 3D

**Goal:** Find out whether stealing the golden egg and escaping a pursuer feels better in 3D while keeping the game quick to open in a browser, including on phones.

The prototype is a 45-second solo match across Frostbite Fjord. You play Doux against Mort. Reach the loose egg, then hold it longest. Close in and tap Grab to steal. Time a Save against the incoming claws, or swipe your tail before a pursuer reaches you. Use four crossings, portals, character powers and six pickups to change the chase.

## Direction to preserve

- Keep the approved **Amberlight** look: athletic dinosaurs with recognizable silhouettes, warm highlights against blue ice, carved horn gates and the submerged fossil. Doux is lean and crested; Mort is heavier and horned. Review substantial art changes in stills before implementation.
- Keep quick reversals on snow and glide on ice. Run in a two-legged predator bound. Steering banks into arcs; sharp turns are a deliberate skid that costs speed, and ice walls can be kicked off to keep it. Give players choices between low routes, high ground (the ridge road, the glacier terraces, the fort hill) and the tight ice crevices of Isklyfta. Ramps climb; any edge can be leapt off, so high ground is never a trap. No cul-de-sacs: every area has two or more ways out, main routes at least 6 units wide. Size the Fjord for four or more runners. Feet plant on the visible terrain. Bodies, trunks, rock walls and pillars block; tails and steps do not.
- Doux runs light and low; Mort plants more heavily and rolls his shoulders. Tie camera sway to the feet, respecting reduced motion. Show the grab window and its outcome in both cameras, with animated hands and egg in first person.
- Use Three.js and a lightweight ground-plane simulation for this experiment. The `/amberlight/` entry is separate from the Phaser game. Compare actual loading and frame times before adding heavier technology.

Validate the feel and mobile performance before expanding to the full cast, arenas or multiplayer. The longer-term target remains at least ten concurrent rooms. Keep the existing 2D game playable.

**Handoff:** Read [PROGRESS.md](PROGRESS.md) next. Update this file only when the agreed direction or scope changes.
