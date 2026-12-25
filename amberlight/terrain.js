import { ONLINE_SIZE } from '../server/src/plains';
import { Clearing } from '../src/scene/clearing';
import { crossings, fjordCoast, iceDistance, ridgeFirs, spires } from '../src/scene/fjord';

export const pixelsPerUnit = 104;
// Stretch the survey, not the runners, trunks, contact radii or movement speeds.
export const survey = 80;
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
export const bridges = crossings.map((b) => ({
  x: b.x / survey,
  z: b.y / survey,
  width: b.width / survey,
  depth: b.height / survey,
  landing: b.width > b.height ? 0.5 : 0,
}));
export const firs = ridgeFirs.map(([x, y]) => local({ x: x + w / 2, y: y + h / 2 }));
const coast = fjordCoast(w, h);
export const paths = coast.map((path) => path.map(local));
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
  let y = 0;
  for (const [u, v, w, d, h] of hills) {
    const t = 1 - ((x - u) / w) ** 2 - ((z - v) / d) ** 2;
    if (t > 0) y += h * t * t;
  }
  return y;
}
// Short level landings keep the stonework and bridge abutments grounded.
const pads = [
  ...arches.map((g) => ({ ...g, halfX: 3.75 * g.scale, halfZ: 1.8 * g.scale })),
  ...props.filter((p) => p.kind === 'hall').map((p) => ({ ...p, halfX: p.width / 2, halfZ: 0.7, yaw: 0 })),
  ...bridges.map((b) => ({ ...b, halfX: b.width / 2, halfZ: b.depth / 2, yaw: 0 })),
].map((p) => ({
  ...p,
  height: Math.max(relief(p.x, p.z), 'landing' in p ? p.landing : 0),
  c: Math.cos(p.yaw),
  s: Math.sin(p.yaw),
}));
export function elevation(x, z) {
  let height = relief(x, z);
  for (const p of pads) {
    const dx = x - p.x,
      dz = z - p.z;
    if (Math.abs(dx) > 11 || Math.abs(dz) > 11) continue;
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
  return elevation(b.x, b.z) + 0.21 + half * 0.14 * (1 - u * u) ** 2;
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
  return { positions, bed, indices, ground, icy, edge, paths, walls: obstacles };
}
