import { ONLINE_SIZE } from '../server/src/plains';
import { Clearing } from '../src/scene/clearing';
import { crossings, fjordCoast, iceDistance, ridgeFirs, spires } from '../src/scene/fjord';

export const pixelsPerUnit = 104;
// Stretch the survey, not the runners, trunks, contact radii or movement speeds.
export const survey = 48;
export const spread = pixelsPerUnit / survey;
const { w, h } = ONLINE_SIZE;
export const bounds = { x: w / (2 * survey), z: h / (2 * survey) };
export const local = ({ x, y }) => ({ x: (x - w / 2) / survey, z: (y - h / 2) / survey });
export const pixels = ({ x, z }) => ({ x: x * survey + w / 2, y: z * survey + h / 2 });
// High pass and harbor approach. Positive local Z faces out of each arch.
export const portals = [
  { x: w / 2 - 750, y: h / 2 - 850, yaw: 1.03 },
  { x: w / 2 + 1450, y: h / 2 - 290, yaw: -1.27 },
];
export const gates = portals.map((p) => ({ ...local(p), yaw: p.yaw, scale: 0.5 }));
// Span each inlet a second time, closer to the fossil basin.
// Cut the matching strip out of the water polygon for physics and radar.
const shortcuts = [
  { x: 1050, y: 117, width: 632, height: 144 },
  { x: -1380, y: -30, width: 144, height: 372 },
];
export const bridges = [...crossings, ...shortcuts].map((b, i) => ({
  x: b.x / survey,
  z: b.y / survey,
  width: b.width / survey,
  depth: b.height / survey,
  high: i >= crossings.length,
  landing: i >= crossings.length ? 1.1 : b.width > b.height ? 0.5 : 0,
}));
export const firs = ridgeFirs.map(([x, y]) => local({ x: x + w / 2, y: y + h / 2 }));
const [outer, east, west, ...ridges] = fjordCoast(w, h);
function splitWater(path, b) {
  const across = b.width > b.height ? 'y' : 'x';
  const center = (across === 'y' ? h : w) / 2 + b[across];
  return [-1, 1].map((sign) => {
    const cut = center + (sign * Math.min(b.width, b.height)) / 2;
    const points = [];
    for (const [i, a] of path.entries()) {
      const next = path[(i + 1) % path.length];
      const keep = (a[across] - cut) * sign > 0;
      if (keep) points.push(a);
      if (keep !== (next[across] - cut) * sign > 0) {
        const t = (cut - a[across]) / (next[across] - a[across]);
        points.push({ x: a.x + t * (next.x - a.x), y: a.y + t * (next.y - a.y) });
      }
    }
    // Round the two new corners so the nearest shoreline normal still
    // points into the lane when approaching on a diagonal.
    return points.flatMap((p, i) => {
      if (Math.abs(p[across] - cut) > 0.001) return [p];
      const inset = (q) => {
        const t = Math.min(0.45, 27 / Math.hypot(q.x - p.x, q.y - p.y));
        return { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) };
      };
      const a = inset(points[(i + points.length - 1) % points.length]),
        b = inset(points[(i + 1) % points.length]);
      return [0, 0.25, 0.5, 0.75, 1].map((t) => ({
        x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * p.x + t * t * b.x,
        y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * p.y + t * t * b.y,
      }));
    });
  });
}
const coast = [outer, ...splitWater(east, shortcuts[0]), ...splitWater(west, shortcuts[1]), ...ridges];
export const firstRidge = coast.length - ridges.length;
export const paths = coast.map((path) => path.map(local));
// Kick surfaces: the glacier shelves of the collision survey plus every
// solid pillar, trunk and hall wall. Open water and bridge sides never count.
const kickReach = 1.5;
const faces = paths.slice(firstRidge).flatMap((path) =>
  path.map((a, i) => {
    const b = path[(i + 1) % path.length],
      dx = b.x - a.x,
      dz = b.z - a.z;
    return { a, dx, dz, length2: dx * dx + dz * dz };
  }),
);
function iceFace(p) {
  let best = kickReach,
    face = null;
  for (const { a, dx, dz, length2 } of faces) {
    const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / length2, 0, 1);
    const x = a.x + dx * t,
      z = a.z + dz * t;
    const d = Math.hypot(x - p.x, z - p.z);
    if (d >= best || d === 0) continue;
    best = d;
    face = { x, z, nx: (p.x - x) / d, nz: (p.z - z) / d, ice: true };
  }
  for (const o of obstacles) {
    const d = Math.hypot(p.x - o.x, p.z - o.z);
    if (d - o.r >= best || d === 0) continue;
    best = d - o.r;
    const nx = (p.x - o.x) / d,
      nz = (p.z - o.z) / d;
    face = { x: o.x + nx * o.r, z: o.z + nz * o.r, nx, nz, ice: false };
  }
  return face;
}
const clearing = new Clearing(w, h, coast);
export function edge(x, z) {
  const hit = clearing.edge(w / 2 + x * survey, h / 2 + z * survey);
  return { distance: hit.distance / survey, nx: hit.nx, nz: hit.ny };
}
export const props = spires(w, h, clearing)
  .filter((o) => !o.id.startsWith('jamb'))
  .map((o) => ({
    ...local({ x: o.x + o.width / 2, y: o.y + o.height / 2 }),
    kind: o.id.split('-')[0],
    width: o.width / pixelsPerUnit,
    depth: o.height / pixelsPerUnit,
  }));
const horns = props.filter((o) => o.kind === 'horn');
export const arches = [
  ...gates,
  { x: (horns[0].x + horns[1].x) / 2, z: horns[0].z, scale: (horns[1].x - horns[0].x) / 4.84, yaw: 0 },
];
/** @type {{x:number,z:number,r:number,cliff?:boolean,scree?:boolean}[]} */
export const obstacles = props.flatMap((o) => {
  if (o.kind !== 'hall') return [{ x: o.x, z: o.z, r: (o.width + o.depth) / 4 }];
  const r = o.depth / 2;
  return [-1, 0, 1].map((i) => ({ x: o.x + i * (o.width / 2 - r), z: o.z, r }));
});
for (const g of gates)
  for (const sign of [-1, 1]) {
    const offset = sign * 2.42 * g.scale;
    obstacles.push({
      x: g.x + offset * Math.cos(g.yaw),
      z: g.z - offset * Math.sin(g.yaw),
      r: 0.86 * g.scale,
    });
  }
const step = 0.2 * spread;
const width = 280,
  depth = 176;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// Broad landforms along the racing lines, leaving the fossil basin at sea level.
// Each lobe has a horizontal tangent at its summit and at the valley floor.
const hills = [
  [-9, -11, 13, 10, 2.85],
  [7, -10, 9, 8, 1.53],
  [22, -8, 10, 10, 1.85],
  [-24, -7, 9, 7, 1.2],
  [-18, 7, 11, 7, 1.74],
  [-9, 3, 7, 6, 0.98],
  [-2, 10, 9, 8, 1.76],
  [7, 13.7, 8, 9, 2.2],
  [22, 5, 9, 8, 1.17],
];
function relief(x, z) {
  x *= survey / 80;
  z *= survey / 80;
  let y = 0;
  for (const [u, v, w, d, h] of hills) {
    const t = 1 - ((x - u) / w) ** 2 - ((z - v) / d) ** 2;
    if (t > 0) y += h * t * t;
  }
  // Flat glacier tables with distinct banks and long straight ramps.
  const pass = Math.min(4.1, (10 - Math.abs(x + 8)) * 0.6, (6.6 - Math.abs(z + 11)) * 0.76);
  const lookout = Math.min(3.4, (7.8 - Math.abs(x - 7)) * 0.64, (6.6 - Math.abs(z - 14)) * 0.8);
  return Math.max(y, pass, lookout);
}
// Raised tablelands: snow-capped basalt escarpments that only scree ramps
// climb. Outlines and ramps are survey pixels from the centre, so they grow
// with the map. A ramp is [foot, lip, width]: foot on the ground below, lip
// just inside the edge. Each top is level: the highest ground beneath it
// plus its rise, or a parent tier's top plus its rise.
const tableland = (name, rise, parent, outline, ramps) => ({
  name,
  rise,
  parent,
  top: 0,
  shape: outline.map(([x, y]) => ({ x: x / survey, z: y / survey })),
  ramps: ramps.map(([[fx, fy], [lx, ly], wide]) => {
    const foot = { x: fx / survey, z: fy / survey },
      lip = { x: lx / survey, z: ly / survey };
    const len = Math.hypot(lip.x - foot.x, lip.z - foot.z);
    return { foot, lip, len, ax: (lip.x - foot.x) / len, az: (lip.z - foot.z) / len, width: wide / survey };
  }),
});
export const tablelands = [
  tableland(
    'Skarvberg',
    1.6,
    null,
    [
      [749, -480],
      [1080, -540],
      [1260, -389],
      [1229, -211],
      [1020, -192],
      [780, -269],
    ],
    [
      [[571, -372], [773, -372], 156],
      [[1238, -77], [1171, -235], 149],
    ],
  ),
  tableland(
    'Jarnhylla',
    1,
    null,
    [
      [-1728, 696],
      [-1416, 638],
      [-1176, 787],
      [-1224, 1032],
      [-1464, 1142],
      [-1704, 1056],
    ],
    [
      [[-1008, 874], [-1214, 883], 144],
      [[-1512, 490], [-1512, 677], 144],
    ],
  ),
  tableland(
    'Jarnhylla crown',
    1.1,
    'Jarnhylla',
    [
      [-1632, 787],
      [-1464, 749],
      [-1382, 883],
      [-1498, 1008],
      [-1642, 970],
    ],
    [[[-1267, 941], [-1421, 922], 115]],
  ),
  tableland(
    'Ravnhylla',
    1.4,
    null,
    [
      [-576, -1272],
      [-288, -1190],
      [-72, -1248],
      [-48, -1512],
      [-600, -1512],
    ],
    [
      [[-125, -1085], [-163, -1243], 144],
      [[-720, -1325], [-547, -1334], 134],
    ],
  ),
];
// Signed distance to an outline: positive inside.
export function inside(shape, x, z) {
  let best = Infinity,
    odd = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const a = shape[j],
      b = shape[i];
    if (b.z > z !== a.z > z && x < ((a.x - b.x) * (z - b.z)) / (a.z - b.z) + b.x) odd = !odd;
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
  }
  return odd ? best : -best;
}
// Where a point sits along a ramp: `along` 0 at the foot, 1 at the lip.
export function onRamp(r, x, z) {
  const px = x - r.foot.x,
    pz = z - r.foot.z;
  return { along: (px * r.ax + pz * r.az) / r.len, across: px * r.az - pz * r.ax };
}
const cliffHalf = 0.22;
const easeIn = (t) => t * t * (3 - 2 * t);
// The escarpment is a near-vertical step (hidden by the basalt columns);
// ramps blend from foot to lip. Ground already above a top stays put.
for (const t of tablelands) {
  const parent = tablelands.find((o) => o.name === t.parent);
  // Stand clear of the highest ground underneath, so every edge is a cliff.
  let floor = 0;
  const xs = t.shape.map((p) => p.x),
    zs = t.shape.map((p) => p.z);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5)
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.5)
      if (inside(t.shape, x, z) > 0) floor = Math.max(floor, relief(x, z));
  t.top = (parent ? parent.top : floor) + t.rise;
}
function landform(x, z) {
  let y = relief(x, z);
  for (const t of tablelands) {
    const d = inside(t.shape, x, z);
    if (d < -6) continue;
    let k = easeIn(clamp((d + cliffHalf) / (2 * cliffHalf), 0, 1));
    for (const r of t.ramps) {
      const { along, across } = onRamp(r, x, z);
      if (along > -0.05 && along < 1.25 && Math.abs(across) < r.width / 2)
        k = Math.max(k, easeIn(clamp(along, 0, 1)));
    }
    if (t.top > y) y += (t.top - y) * k;
  }
  return y;
}

// The escarpments are solid: a chain of stones along each edge, broken only
// where a ramp climbs through, with low scree walls up each side of a ramp.
// They block both ways and serve as wall-jump faces.
for (const t of tablelands) {
  for (let i = 0; i < t.shape.length; i++) {
    const a = t.shape[i],
      b = t.shape[(i + 1) % t.shape.length];
    const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.45);
    for (let k = 0; k < count; k++) {
      const x = a.x + ((b.x - a.x) * k) / count,
        z = a.z + ((b.z - a.z) * k) / count;
      if (edge(x, z).distance < 0.2) continue;
      const gap = t.ramps.some((r) => {
        const { along, across } = onRamp(r, x, z);
        return along > -0.4 && along < 1.4 && Math.abs(across) < r.width / 2 + 0.05;
      });
      if (!gap) obstacles.push({ x, z, r: 0.3, cliff: true });
    }
  }
  for (const r of t.ramps)
    for (const side of [-1, 1])
      for (let along = 0.3; along <= 1.001; along += 0.45 / r.len) {
        const across = side * (r.width / 2 + 0.3);
        const x = r.foot.x + r.ax * along * r.len + r.az * across,
          z = r.foot.z + r.az * along * r.len - r.ax * across;
        if (edge(x, z).distance > 0.2) obstacles.push({ x, z, r: 0.3, cliff: true, scree: true });
      }
}
// Short level landings keep the stonework and bridge abutments grounded.
const pads = [
  ...arches.map((g) => ({ ...g, halfX: 3.75 * g.scale, halfZ: 1.8 * g.scale })),
  ...props.filter((p) => p.kind === 'hall').map((p) => ({ ...p, halfX: p.width / 2, halfZ: 0.7, yaw: 0 })),
  ...bridges.map((b) => ({ ...b, halfX: b.width / 2, halfZ: b.depth / 2, yaw: 0 })),
].map((p) => ({
  ...p,
  height: Math.max(landform(p.x, p.z), 'landing' in p ? p.landing : 0),
  c: Math.cos(p.yaw),
  s: Math.sin(p.yaw),
}));
export function elevation(x, z) {
  let height = landform(x, z);
  for (const p of pads) {
    const dx = x - p.x,
      dz = z - p.z;
    if (Math.abs(dx) > p.halfX + 12 || Math.abs(dz) > p.halfZ + 12) continue;
    const a = Math.max(0, Math.abs(p.c * dx - p.s * dz) - p.halfX);
    const b = Math.max(0, Math.abs(p.s * dx + p.c * dz) - p.halfZ);
    // Limit the approach grade instead of squeezing an entire hillside
    // into the last few metres beside a bridge or a gate.
    const limit = 0.45 * (Math.sqrt(a * a + b * b + 0.09) - 0.3);
    const gap = height - p.height;
    if (limit <= 0) height = p.height;
    else if (Math.abs(gap) > 0.75 * limit)
      height = p.height + Math.sign(gap) * limit * (1 - 0.25 * Math.exp(3 - (4 * Math.abs(gap)) / limit));
  }
  return height;
}
export function deckHeight(b, along) {
  const half = Math.max(b.width, b.depth) / 2;
  const u = clamp(along / half, -1, 1);
  const base = elevation(b.x, b.z) + 0.21;
  // Leave the shore-side planks flat wherever a runner can enter from
  // the side. Only the part above open water rises to the high deck.
  if (b.high) {
    // Proportional to the span, so both ramps meet the crest at any map scale.
    const ramp = half * (b.width > b.depth ? (along > 0 ? 0.59 : 0.76) : 0.73);
    return base + Math.min(half * 0.29, 0.56 * Math.max(0, ramp - Math.abs(along)));
  }
  const arch = clamp(u * 2.12, -1, 1);
  return base + half * 0.074 * (1 - arch * arch) ** 2;
}
function snowDepth(x, z) {
  const ice = iceDistance(x * survey, z * survey);
  const ripple = 0.038 * Math.sin(x * 1.19) * Math.sin(z * 1.37) + 0.048 * Math.cos(x * 0.63 - z);
  let depth = clamp(ice * 0.003, -0.06, 0.15 + ripple * 0.65);
  for (const b of bridges) {
    const distance = Math.hypot(
      Math.max(0, Math.abs(x - b.x) - b.width / 2),
      Math.max(0, Math.abs(z - b.z) - b.depth / 2),
    );
    depth = Math.max(depth, 0.19 - (0.24 + ripple) * distance);
  }
  return depth;
}

export function terrain() {
  const row = width + 1;
  const positions = new Float32Array(row * (depth + 1) * 3);
  const bed = new Float32Array(positions.length);
  const indices = new Uint16Array(width * depth * 6);
  let face = 0;
  for (let j = 0; j <= depth; j++) {
    for (let i = 0; i <= width; i++) {
      const a = j * row + i,
        x = (i - width / 2) * step,
        z = (j - depth / 2) * step;
      const shore = edge(x, z).distance;
      const y = shore < -0.22 ? -0.86 : elevation(x, z);
      bed.set([x, y, z], a * 3);
      positions.set([x, y + snowDepth(x, z), z], a * 3);
      if (j < depth && i < width) {
        indices.set([a, a + row, a + 1, a + 1, a + row, a + row + 1], face);
        face += 6;
      }
    }
  }

  // Both materials use the same diagonal. The higher triangle determines
  // the foot height AND whether the runner has snow grip or is skating.
  function surface({ x, z }, traction) {
    const u = clamp(x / step + width / 2, 0, width - 0.001);
    const v = clamp(z / step + depth / 2, 0, depth - 0.001);
    const i = Math.floor(u),
      j = Math.floor(v),
      a = (j * row + i) * 3 + 1;
    const dx = u - i,
      dz = v - j;
    const interpolate = (grid) =>
      dx + dz <= 1
        ? grid[a + 3] * dx + grid[a + row * 3] * dz + grid[a] * (1 - dx - dz)
        : grid[a + 3] * (1 - dz) + grid[a + row * 3] * (1 - dx) + grid[a + row * 3 + 3] * (dx + dz - 1);
    for (const b of bridges)
      if (Math.abs(x - b.x) <= b.width / 2 && Math.abs(z - b.z) <= b.depth / 2)
        return traction ? 0 : deckHeight(b, b.width > b.depth ? x - b.x : z - b.z);
    const snow = interpolate(positions),
      ice = interpolate(bed);
    for (let j = 0; j < arches.length; j++) {
      const gate = arches[j],
        pad = pads[j];
      const rx = x - gate.x,
        rz = z - gate.z;
      const across = Math.abs(rx * pad.c - rz * pad.s) / gate.scale;
      const along = Math.abs(rx * pad.s + rz * pad.c) / gate.scale;
      for (let k = 3; k >= 0; k--) {
        if (across <= 3.75 - k * 0.19 && along <= 1.8 - k * 0.26) {
          return traction ? 0 : Math.max(snow, pad.height + 0.095 + (0.18 + k * 0.11) * gate.scale);
        }
      }
    }
    return traction ? Number(ice >= snow) : Math.max(ice, snow);
  }
  const ground = (p) => surface(p, false);
  const icy = (p) => !!surface(p, true);
  return { positions, bed, indices, ground, icy, edge, paths, walls: obstacles, iceFace };
}
