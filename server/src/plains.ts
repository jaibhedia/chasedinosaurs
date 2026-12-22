// Pure match rules, shared by Phaser (solo and online) and the room server.
// All times below are milliseconds since GO, independent of frame rate.
export const items = {
  pepper: { name: 'Fire pepper', hint: 'Sprint faster', ms: 1800 },
  dash: { name: 'Dash', hint: 'Dash 10 tiles', ms: 240 },
  magnet: { name: 'Egg magnet', hint: 'Steal farther', ms: 3500 },
  feather: { name: 'Sky feather', hint: 'Ignore mud', ms: 7000 },
  shell: { name: 'Fossil shell', hint: 'Block impacts', ms: 4500 },
  hourglass: { name: 'Hourglass', hint: '3× recharge', ms: 4000 },
};
export type Item = keyof typeof items;
const kinds = Object.keys(items) as Item[];
export type Point = { x: number; y: number };
export const ONLINE_SIZE = { w: 180 * 32, h: 112 * 32 };
export const MAGNET_REACH = 42;
const events = ['Meteor shower', 'Pickup rush', 'Power surge'] as const;
type WorldEvent = { name: (typeof events)[number]; start: number };
type Spawn = { start: number; end: number; item: Item };
export type Site = Point & { spawns: Spawn[] };

export const fjordGate = { x: 1480, y: -264 };
export function landmarks(w: number, h: number, arena = 'map-1') {
  if (arena === 'ruins') return { portals: [
    {x: w/2 - 1920, y: h/2}, {x: w/2 + 2176, y: h/2},
    {x: w/2, y: h/2 - 1088}, {x: w/2, y: h/2 + 1088},
  ] };
  if (arena === 'inferno' || arena === 'fjord') {
    const gate = arena === 'inferno' ? { x: 1760, y: -768 } : fjordGate;
    return { portals: [-1, 1].map(s => ({ x: w / 2 + s * gate.x, y: h / 2 + s * gate.y })) };
  }
  return {
    portals: [
      { x: w / 2 - 860, y: h / 2 },
      { x: w / 2 + 860, y: h / 2 },
    ],
  };
}

export function pickupLanes(w: number, h: number) {
  const farX = Math.round(w * 0.35),
    farY = Math.round(h * 0.29);
  return [
    [
      [-300, 0],
      [300, 0],
      [0, -275],
      [0, 275],
    ],
    [
      [700, -540],
      [-650, -440],
      [590, 410],
      [-680, 440],
    ],
    [
      [-farX, -300],
      [farX, 300],
      [460, farY],
      [-460, -farY],
      [-farX, 350],
      [farX, -350],
    ],
    [
      [-470, 0],
      [470, 0],
    ],
  ].map((lane) => lane.map(([dx, dy]) => ({ x: w / 2 + dx, y: h / 2 + dy })));
}

// Build once per match. Time windows survive reconnects and count appearances
// even if nobody took an item. No client rolls randomness during play.
export function planPlains(seed: number, online: boolean, w: number, h: number) {
  let s = seed >>> 0;
  function roll(count: number) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * count);
  }
  const duration = online ? 120000 : 60000;
  const first = roll(events.length);
  const two = online && roll(2) === 1;
  const schedule: WorldEvent[] = [
    {
      name: events[first],
      start: online ? 20000 + roll(two ? 18000 : 60000) : 14000 + roll(21000),
    },
  ];
  if (two) schedule.push({ name: events[(first + 1 + roll(2)) % events.length], start: 69000 + roll(26000) });

  const points: Site[] = [];
  function site(point: Point) {
    const p: Site = { ...point, spawns: [] };
    points.push(p);
    return p;
  }
  // At most one item in each zone. Draw without replacement before revisiting.
  function lane(locations: Point[], start: number) {
    const pool = locations.map(site);
    let previous: Site | undefined;
    for (let pass = 0; pass < 2 && start < duration - 5000; pass++) {
      const remaining = [...pool];
      while (remaining.length && start < duration - 5000) {
        let i = roll(remaining.length);
        if (remaining[i] === previous) i = (i + 1) % remaining.length;
        const [p] = remaining.splice(i, 1);
        const end = Math.min(duration, start + 16000 + roll(5500));
        p.spawns.push({ start, end, item: kinds[roll(kinds.length)] });
        previous = p;
        start = end + 1000 + roll(2500);
      }
    }
  }
  const [centre, middle, outer, extra] = pickupLanes(w, h);
  lane(centre, 2500);
  lane(middle, 4500 + roll(2200));
  lane(outer, 7200 + roll(2500));
  // Reserve one quarter of seeds for quiet rounds. Roll after the regular
  // lanes so event availability cannot shift their timings or item types.
  if (roll(4) === 0) schedule.length = 0;
  const rush = schedule.find((e) => e.name === 'Pickup rush');
  if (rush)
    site(extra[roll(2)]).spawns.push({
      start: rush.start,
      end: rush.start + 9000,
      item: kinds[roll(kinds.length)],
    });
  return { schedule, points };
}

export function eventAt(schedule: WorldEvent[], t: number) {
  const event = schedule.find((e) => t >= e.start - 3000 && t < e.start + 9000);
  return event ? { name: event.name, age: t - event.start } : null;
}

export type Inventory = { held?: Item; active?: Item; until: number };
export type FieldState = { taken: number[]; bags: Record<string, Inventory>; gateUntil: number; route?: number; ruins?: import('./ruins').RuinsState };
// West, East, North, South. Each passage cycles to another reciprocal pairing.
const routes = [[1,0,3,2], [2,3,0,1], [3,2,1,0]];
export function gateExit(index: number, route = 0) {
  return routes[route][index];
}
export function gateReach(ruins: boolean, active?: Item) {
  return ruins && active === 'feather' ? 155 : 42;
}
export function emptyField(): FieldState {
  return { taken: [], bags: Object.create(null), gateUntil: 0 };
}

export function drop(site: Site, index: number, t: number, state: FieldState) {
  if (t < (state.taken[index] ?? 0)) return;
  return site.spawns.find((s) => s.start <= t && t < s.end);
}

export function enterGate(
  state: FieldState,
  portals: Point[],
  index: number,
  position: Point,
  t: number,
  slack = 0,
  uid?: string,
) {
  if (!Number.isInteger(index) || !portals[index] || t < state.gateUntil) return false;
  const gate = portals[index];
  const bag = uid ? state.bags[uid] : undefined;
  const reach = gateReach(portals.length === 4, bag && bag.until > t ? bag.active : undefined);
  if (Math.hypot(position.x - gate.x, position.y - gate.y) > reach + slack) return false;
  state.gateUntil = t + 2000;
  if (portals.length === 4) state.route = ((state.route ?? 0) + 1) % routes.length;
  return true;
}

export function collect(
  state: FieldState,
  uid: string,
  index: number,
  t: number,
  position: Point,
  points: Site[],
  radius = 54,
) {
  if (!Number.isInteger(index) || index < 0 || index >= points.length) return false;
  const site = points[index];
  if (Math.hypot(position.x - site.x, position.y - site.y) > radius) return false;
  const bag = state.bags[uid] ?? { until: 0 };
  const spawn = drop(site, index, t, state);
  if (!spawn || bag.held || t < bag.until) return false;
  state.bags[uid] = { ...bag, held: spawn.item };
  state.taken[index] = spawn.end;
  return true;
}

export function consume(state: FieldState, uid: string, t: number) {
  const bag = state.bags[uid];
  if (!bag?.held || t < bag.until) return false;
  state.bags[uid] = { active: bag.held, until: t + items[bag.held].ms };
  return true;
}
