import type { FieldState, Point } from './plains';

const at = (x: number, y: number) => ({ x: 2880 + x, y: 1792 + y });
export const cuts = [
  { plate: at(-768, 0), door: at(-640, -192), blocks: false },
  { plate: at(640, -384), door: at(768, -256), blocks: false },
  { plate: at(-736, 128), door: at(-960, 0), blocks: true },
  { plate: at(800, 128), door: at(960, 0), blocks: true },
];
export const guardians = [at(-1152, 0), at(1280, 0), at(-128, -810), at(0, 620)];
export const fountains = [at(-1860, -420), at(-1000, 750), at(1450, -580), at(-680, -1080), at(240, 800)];
export const warning = 900;
export const radius = 215;
const travel = 2500;
const hold = 3500;
export const wallCycle = 2 * travel + hold;
export const cooldown = { plate: wallCycle + 3500, guardian: 7500, fountain: 20000 };

// Positive height is solid, including the first and last small protrusions.
// A shortcut sinks first and stays flush for 4.5 seconds before rising.
export function wallHeight(blocks: boolean, age: number) {
  if (age < 0 || age >= wallCycle) return blocks ? 0 : 1;
  if (blocks) return Math.max(0.055, Math.min(1, age / travel, (wallCycle - age) / travel));
  if (age < 1500) return 1 - age / 1500;
  if (age < wallCycle - travel) return 0;
  return Math.max(0.055, (age - (wallCycle - travel)) / travel);
}
export type Ritual = keyof typeof cooldown;
export type RuinsState = Record<Ritual, number[]>;
export function closedDoors(state: RuinsState | undefined, t: number, players: Point[], previous = 0) {
  let mask = 0;
  cuts.forEach(({ door, blocks }, i) => {
    if (!wallHeight(blocks, t - (state?.plate[i] ?? -Infinity))) return;
    // Wait for a crossing runner to clear the footprint before raising stone.
    if (
      !(previous & (1 << i)) &&
      players.some(
        (p) =>
          Math.abs(p.x - door.x) < (blocks ? 28.5 : 76.5) && Math.abs(p.y - door.y) < (blocks ? 76.5 : 28.5),
      )
    )
      return;
    mask |= 1 << i;
  });
  return mask;
}
const sites = { plate: cuts.map((c) => c.plate), guardian: guardians, fountain: fountains };

export function nearby(action: Ritual, index: number, p: Point, slack = 0) {
  const site = sites[action][index];
  const reach = action === 'guardian' ? radius : action === 'plate' ? 49 : 136;
  return Number.isInteger(index) && !!site && Math.hypot(p.x - site.x, p.y - site.y) <= reach + slack;
}

// Store match-relative activation times so reconnects resume the warning,
// open door or cooldown without replaying a one-shot recharge.
export function activate(
  field: FieldState,
  action: Ritual,
  index: number,
  p: Point,
  carrier: boolean,
  t: number,
  slack = 0,
) {
  if (action === 'guardian' && !carrier) return false;
  if (!nearby(action, index, p, slack)) return false;
  const state = (field.ruins ??= { plate: [], guardian: [], fountain: [] });
  if (t < (state[action][index] ?? -Infinity) + cooldown[action]) return false;
  state[action][index] = t;
  return true;
}
