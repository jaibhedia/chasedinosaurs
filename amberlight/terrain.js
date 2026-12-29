import * as L from './layout.js';

export const pixelsPerUnit = 104;
// Field rules shared with the 2D game (pickups, portals, icequakes) work in
// map pixels: 48 per unit, the origin at the top-left corner of the bounds.
export const survey = 48;
export const spread = pixelsPerUnit / survey;
export const bounds = L.bounds;
export const frame = { w: bounds.x * 2 * survey, h: bounds.z * 2 * survey };
export const local = ({ x, y }) => ({ x: (x - frame.w / 2) / survey, z: (y - frame.h / 2) / survey });
export const pixels = ({ x, z }) => ({ x: x * survey + frame.w / 2, y: z * survey + frame.h / 2 });

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const easeIn = (t) => t * t * (3 - 2 * t);
/** @param {number[]} p */
const pt = ([x, z]) => ({ x, z });

// Cut every corner twice so outlines read as natural shores.
function chaikin(points, passes = 2) {
  for (let pass = 0; pass < passes; pass++)
    points = points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length];
      return [0.25, 0.75].map((t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }));
    });
  return points;
}
// A lake or outcrop: an ellipse with a gentle, repeatable wobble.
/** @param {number[]} spec @param {number} seed */
function blob(spec, seed) {
  const [x, z, rx, rz, rot] = spec;
  const points = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const k = 1 + 0.08 * Math.sin(a * 3 + seed) + 0.05 * Math.cos(a * 5 + seed * 1.7);
    const u = Math.cos(a) * rx * k,
      v = Math.sin(a) * rz * k;
    points.push({
      x: x + u * Math.cos(rot) - v * Math.sin(rot),
      z: z + u * Math.sin(rot) + v * Math.cos(rot),
    });
  }
  return chaikin(points);
}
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

// Bridges, then the water each one splits into two shores.
export const bridges = L.bridges.map((b) => ({
  ...b,
  high: !!b.high,
  landing: b.high ? 0.6 : 0,
}));
function splitWater(path, b) {
  const across = b.width > b.depth ? 'z' : 'x';
  return [-1, 1].map((sign) => {
    const cut = b[across] + (sign * Math.min(b.width, b.depth)) / 2;
    const points = [];
    for (const [i, a] of path.entries()) {
      const next = path[(i + 1) % path.length];
      const keep = (a[across] - cut) * sign > 0;
      if (keep) points.push(a);
      if (keep !== (next[across] - cut) * sign > 0) {
        const t = (cut - a[across]) / (next[across] - a[across]);
        points.push({ x: a.x + t * (next.x - a.x), z: a.z + t * (next.z - a.z) });
      }
    }
    // Round the two new corners.
    return points.flatMap((p, i) => {
      if (Math.abs(p[across] - cut) > 0.001) return [p];
      const inset = (q) => {
        const t = Math.min(0.45, 0.56 / Math.hypot(q.x - p.x, q.z - p.z));
        return { x: p.x + t * (q.x - p.x), z: p.z + t * (q.z - p.z) };
      };
      const a = inset(points[(i + points.length - 1) % points.length]),
        c = inset(points[(i + 1) % points.length]);
      return [0, 0.25, 0.5, 0.75, 1].map((t) => ({
        x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * p.x + t * t * c.x,
        z: (1 - t) ** 2 * a.z + 2 * t * (1 - t) * p.z + t * t * c.z,
      }));
    });
  });
}
const outer = chaikin(L.coast.map(pt));
const water = Object.entries(L.lakes).flatMap(([name, lake], i) => {
  let parts = [blob(lake, i * 2.3 + 1)];
  for (const b of bridges) if (b.lake === name) parts = parts.flatMap((p) => splitWater(p, b));
  return parts.filter((p) => p.length > 2);
});
const rocks = L.outcrops.map((o, i) => blob(o, i * 1.9 + 4));
// Outline 0 is the coast, then open water, then the solid outcrops.
export const paths = [outer, ...water, ...rocks];
export const firstRidge = 1 + water.length;

// Signed distance to the nearest shore (positive on land) from a bucketed
// list of shore segments. Beyond `far` only the sign is exact.
const far = 4,
  bucket = 2;
const segments = [];
for (const [k, path] of paths.entries()) {
  const land = (x, z) => (k === 0 ? inside(path, x, z) > 0 : inside(path, x, z) < 0);
  const first = segments.length;
  for (let i = 0; i < path.length; i++) {
    const a = path[i],
      b = path[(i + 1) % path.length];
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    let nx = -dz / len,
      nz = dx / len;
    if (!land((a.x + b.x) / 2 + nx * 0.01, (a.z + b.z) / 2 + nz * 0.01)) [nx, nz] = [-nx, -nz];
    segments.push({ ax: a.x, az: a.z, dx, dz, len2: len * len, nx, nz, vx: 0, vz: 0, wx: 0, wz: 0 });
  }
  // Pseudo-normals at the vertices settle the sign at corners.
  for (let i = first; i < segments.length; i++) {
    const s = segments[i],
      prev = segments[i === first ? segments.length - 1 : i - 1];
    const x = s.nx + prev.nx,
      z = s.nz + prev.nz,
      l = Math.hypot(x, z) || 1;
    s.vx = prev.wx = x / l;
    s.vz = prev.wz = z / l;
  }
}
const cols = Math.ceil((2 * bounds.x + 4 * far) / bucket),
  rows = Math.ceil((2 * bounds.z + 4 * far) / bucket);
const near = Array.from({ length: cols * rows }, () => []);
const cellOf = (x, z) => {
  const i = clamp(Math.floor((x + bounds.x + 2 * far) / bucket), 0, cols - 1),
    j = clamp(Math.floor((z + bounds.z + 2 * far) / bucket), 0, rows - 1);
  return j * cols + i;
};
for (const s of segments) {
  const x0 = Math.min(s.ax, s.ax + s.dx) - far,
    x1 = Math.max(s.ax, s.ax + s.dx) + far,
    z0 = Math.min(s.az, s.az + s.dz) - far,
    z1 = Math.max(s.az, s.az + s.dz) + far;
  for (let z = z0; z <= z1 + bucket; z += bucket)
    for (let x = x0; x <= x1 + bucket; x += bucket) {
      const c = near[cellOf(Math.min(x, x1), Math.min(z, z1))];
      if (c[c.length - 1] !== s) c.push(s);
    }
}
const onLand = (x, z) => inside(outer, x, z) > 0 && paths.slice(1).every((p) => inside(p, x, z) < 0);
const landCell = near.map((_, c) => {
  const i = c % cols,
    j = Math.floor(c / cols);
  return onLand((i + 0.5) * bucket - bounds.x - 2 * far, (j + 0.5) * bucket - bounds.z - 2 * far);
});
export function edge(x, z) {
  const c = cellOf(x, z);
  let best = far * far,
    hit = null,
    tt = 0;
  for (const s of near[c]) {
    const t = clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.len2, 0, 1);
    const ex = x - s.ax - t * s.dx,
      ez = z - s.az - t * s.dz,
      d2 = ex * ex + ez * ez;
    if (d2 < best) {
      best = d2;
      hit = s;
      tt = t;
    }
  }
  if (!hit) return { distance: landCell[c] ? far : -far, nx: 0, nz: 0 };
  const qx = hit.ax + tt * hit.dx,
    qz = hit.az + tt * hit.dz;
  const ex = x - qx,
    ez = z - qz,
    d = Math.sqrt(best);
  if (d < 1e-6) return { distance: 0, nx: hit.nx, nz: hit.nz };
  const [px, pz] = tt <= 0 ? [hit.vx, hit.vz] : tt >= 1 ? [hit.wx, hit.wz] : [hit.nx, hit.nz];
  const sign = Math.sign(ex * px + ez * pz) || 1;
  return { distance: sign * d, nx: (sign * ex) / d, nz: (sign * ez) / d };
}

// --- Height ---------------------------------------------------------------

const { fort, basin } = L;
function base(x, z) {
  let y = 0;
  for (const [u, v, rx, rz, h] of L.hills) {
    const t = 1 - ((x - u) / rx) ** 2 - ((z - v) / rz) ** 2;
    if (t > 0) y += h * t * t;
  }
  const r = Math.hypot(x - fort.x, z - fort.z);
  y = Math.max(y, fort.top * (1 - easeIn(clamp((r - fort.flat) / (fort.foot - fort.flat), 0, 1))));
  const e = Math.hypot((x - basin.x) / basin.rx, (z - basin.z) / basin.rz);
  return y * easeIn(clamp((e - 1) / 0.5, 0, 1));
}

// Ramps: `along` 0 at the foot, 1 at the lip.
/** @param {number[]} foot @param {number[]} lipAt @param {number} width */
function ramp(foot, lipAt, width) {
  const [fx, fz] = foot,
    [lx, lz] = lipAt;
  const len = Math.hypot(lx - fx, lz - fz);
  return {
    foot: { x: fx, z: fz },
    lip: { x: lx, z: lz },
    len,
    ax: (lx - fx) / len,
    az: (lz - fz) / len,
    width,
  };
}
export function onRamp(r, x, z) {
  const px = x - r.foot.x,
    pz = z - r.foot.z;
  return { along: (px * r.ax + pz * r.az) / r.len, across: px * r.az - pz * r.ax };
}

// The ridge road as an outline: its centre line offset both ways.
function ridgeOutline({ line, width }) {
  const p = line.map(pt);
  const side = p.map((q, i) => {
    const a = p[Math.max(0, i - 1)],
      b = p[Math.min(p.length - 1, i + 1)];
    let dx = b.x - a.x,
      dz = b.z - a.z;
    const l = Math.hypot(dx, dz);
    dx /= l;
    dz /= l;
    // Mitre: keep the full width at each bend.
    const prev = i > 0 ? p[i - 1] : null,
      next = i < p.length - 1 ? p[i + 1] : null;
    let k = 1;
    if (prev && next) {
      const u = Math.hypot(q.x - prev.x, q.z - prev.z),
        v = Math.hypot(next.x - q.x, next.z - q.z);
      const cos = ((q.x - prev.x) * dx + (q.z - prev.z) * dz) / u;
      const cos2 = ((next.x - q.x) * dx + (next.z - q.z) * dz) / v;
      k = 1 / Math.max(0.6, Math.min(cos, cos2));
    }
    return { nx: dz * k, nz: -dx * k, dx, dz };
  });
  const half = width / 2;
  const north = p.map((q, i) => ({ x: q.x + side[i].nx * half, z: q.z + side[i].nz * half }));
  const south = p.map((q, i) => ({ x: q.x - side[i].nx * half, z: q.z - side[i].nz * half }));
  return { shape: [...north, ...south.reverse()], points: p, side };
}
// Where a distance along the ridge line falls: point and direction.
function along(points, s) {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1],
      l = Math.hypot(b.x - a.x, b.z - a.z);
    if (s <= l || i === points.length - 2) {
      const t = s / l;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l };
    }
    s -= l;
  }
  return { x: 0, z: 0, dx: 1, dz: 0 };
}
const ridgeShape = ridgeOutline(L.ridge);
const ridgeRamps = (() => {
  const { points } = ridgeShape,
    { width, ramps, endRamp } = L.ridge;
  const n = points.length;
  const first = points[0],
    second = points[1],
    last = points[n - 1],
    before = points[n - 2];
  const unit = (a, b) => {
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    return { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
  };
  const d0 = unit(first, second),
    d1 = unit(before, last);
  const list = [
    ramp(
      [first.x - d0.x * endRamp, first.z - d0.z * endRamp],
      [first.x + d0.x * 0.6, first.z + d0.z * 0.6],
      width,
    ),
    ramp(
      [last.x + d1.x * endRamp, last.z + d1.z * endRamp],
      [last.x - d1.x * 0.6, last.z - d1.z * 0.6],
      width,
    ),
  ];
  for (const [s, side, w, len, lean] of ramps) {
    const q = along(points, s);
    const nx = q.dz * side,
      nz = -q.dx * side;
    const lip = [q.x + nx * (width / 2 - 0.6), q.z + nz * (width / 2 - 0.6)];
    // Lean each ramp along the road so it reads as a trail.
    const fx = nx * Math.cos(lean) - q.dx * Math.sin(lean),
      fz = nz * Math.cos(lean) - q.dz * Math.sin(lean);
    list.push(ramp([q.x + nx * (width / 2) + fx * len, q.z + nz * (width / 2) + fz * len], lip, w));
  }
  return list;
})();

// Every level top: the glacier terraces and the ridge road.
export const tablelands = [
  ...L.plateaus.map((p) => ({
    name: p.name,
    rise: p.rise,
    parent: p.parent ?? null,
    icy: !!p.icy,
    basalt: false,
    top: 0,
    shape: p.outline.map(pt),
    ramps: p.ramps.map((r) =>
      ramp(/** @type {number[]} */ (r[0]), /** @type {number[]} */ (r[1]), /** @type {number} */ (r[2])),
    ),
  })),
  {
    name: L.ridge.name,
    rise: L.ridge.rise,
    parent: null,
    icy: false,
    basalt: true,
    top: 0,
    shape: ridgeShape.shape,
    ramps: ridgeRamps,
  },
];
export const ridgeLine = ridgeShape.points;
for (const t of tablelands) {
  const parent = tablelands.find((o) => o.name === t.parent);
  let floor = 0;
  const xs = t.shape.map((p) => p.x),
    zs = t.shape.map((p) => p.z);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5)
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.5)
      if (inside(t.shape, x, z) > 0 && Math.abs(x) < bounds.x && Math.abs(z) < bounds.z)
        floor = Math.max(floor, base(x, z));
  t.top = (parent ? parent.top : floor) + t.rise;
}
const cliffHalf = 0.22,
  screeGrade = 0.85;
function landform(x, z) {
  let y = base(x, z);
  for (const t of tablelands) {
    const d = inside(t.shape, x, z);
    if (d < -14) continue;
    if (t.top <= y) continue;
    let k = easeIn(clamp((d + cliffHalf) / (2 * cliffHalf), 0, 1));
    // A ramp is a scree cone: a steady climb up the middle and sides that fall
    // away at a walkable grade, so its flanks never box anyone in.
    for (const r of t.ramps) {
      const { along, across } = onRamp(r, x, z);
      if (along < -0.05 || along > 1.25) continue;
      const flank = Math.max(0, Math.abs(across) - r.width / 2);
      k = Math.max(k, easeIn(clamp(along, 0, 1)) - (flank * screeGrade) / (t.top - y));
    }
    y += (t.top - y) * k;
  }
  return y;
}
export function tableland(x, z) {
  let found = null;
  for (const t of tablelands) if (inside(t.shape, x, z) > 0) found = t;
  return found;
}

// --- Solid things -----------------------------------------------------------

let seed = 7919;
const roll = (a = 0, b = 1) => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return a + ((b - a) * seed) / 4294967296;
};
export const gates = L.gates.map((g) => ({ ...g }));
export const portals = gates.map((g) => ({ ...pixels(g), yaw: g.yaw }));
export const pickupSites = L.pickupSites.map(pt);
export const spawns = L.spawns.map(([x, z, angle]) => ({ x, z, angle }));
export const hideouts = L.hideouts.map(pt);

// Props: halls, horns and the pine stands (rocks among them).
export const props = [];
for (const [x, z, yaw] of L.halls) props.push({ x, z, yaw, kind: 'hall', width: 2.48, depth: 1.01 });
for (const s of [-1, 1])
  props.push({ x: L.horns.x + s * L.horns.half, z: L.horns.z, kind: 'horn', width: 0.52, depth: 0.52 });
const keepClear = [
  ...pickupSites,
  ...gates,
  ...spawns,
  ...hideouts.map((h) => ({ ...h, r: 2 })),
  ...props,
  ...bridges.map((b) => ({ x: b.x, z: b.z, r: Math.max(b.width, b.depth) / 2 + 3 })),
];
const lanes = L.iceLanes.map(({ line, half }) => ({ line: line.map(pt), half }));
function laneDistance(x, z) {
  let best = Infinity;
  for (const { line, half } of lanes)
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i],
        b = line[i + 1];
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz) - half);
    }
  return best;
}
// Distance outside the ice (negative on it).
export function iceDistance(x, z) {
  const e = Math.hypot((x - basin.x) / basin.rx, (z - basin.z) / basin.rz);
  let d = Math.min(laneDistance(x, z), (e - 1) * Math.min(basin.rx, basin.rz));
  for (const t of tablelands) if (t.icy) d = Math.min(d, -inside(t.shape, x, z) - 0.6);
  return d + 0.35 * Math.sin(x * 0.7 + z * 0.4) + 0.2 * Math.sin(x * 0.31 - z * 0.83);
}
for (const [cx, cz, rx, rz, spacing] of L.stands) {
  const planted = [];
  for (let i = 0; i < 260; i++) {
    const a = roll(0, Math.PI * 2),
      r = Math.sqrt(roll());
    const x = cx + Math.cos(a) * rx * r,
      z = cz + Math.sin(a) * rz * r;
    if (edge(x, z).distance < 1.6) continue;
    if (tablelands.some((t) => inside(t.shape, x, z) > -2.5 || t.ramps.some((q) => beside(q, x, z))))
      continue;
    if (iceDistance(x, z) < 1.2) continue;
    if (keepClear.some((p) => Math.hypot(p.x - x, p.z - z) < (p.r ?? 3.5))) continue;
    const fr = Math.hypot(x - fort.x, z - fort.z);
    if (fr < fort.wall + 4) continue;
    if (planted.some((p) => Math.hypot(p.x - x, p.z - z) < spacing)) continue;
    planted.push({ x, z });
    const rock = roll() < 0.16;
    props.push({ x, z, kind: rock ? 'spire' : 'pine', width: rock ? 0.85 : 0.58, depth: rock ? 0.62 : 0.46 });
  }
  function beside(q, x, z) {
    const { along, across } = onRamp(q, x, z);
    return along > -0.5 && along < 1.3 && Math.abs(across) < q.width / 2 + 2.5;
  }
}
// Firs grow on the outcrops' crowns; they sit on the rock, not in the way.
export const firs = [];
for (const path of rocks) {
  const c = path.reduce((s, p) => ({ x: s.x + p.x / path.length, z: s.z + p.z / path.length }), {
    x: 0,
    z: 0,
  });
  for (let i = 0; i < 9 && firs.filter((f) => f.rock === path).length < 4; i++) {
    const x = c.x + roll(-3, 3),
      z = c.z + roll(-2, 2);
    if (inside(path, x, z) > 1) firs.push({ x, z, rock: path });
  }
}
export const arches = [...gates, { x: L.horns.x, z: L.horns.z, scale: (2 * L.horns.half) / 4.84, yaw: 0 }];
/** @type {{x:number,z:number,r:number}[]} */
export const obstacles = props.flatMap((o) => {
  if (o.kind !== 'hall') return [{ x: o.x, z: o.z, r: (o.width + o.depth) / 4 }];
  const r = o.depth / 2,
    c = Math.cos(o.yaw ?? 0),
    s = Math.sin(o.yaw ?? 0);
  return [-1, 0, 1].map((i) => ({
    x: o.x + i * (o.width / 2 - r) * c,
    z: o.z - i * (o.width / 2 - r) * s,
    r,
  }));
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
obstacles.push({ x: fort.x, z: fort.z, r: fort.tower });

// Two-sided walls: the fort's ring, broken by its four gates.
/** @type {{ax:number,az:number,bx:number,bz:number,r:number}[]} */
export const fences = [];
{
  const n = 48,
    gap = Math.asin(fort.gateWidth / 2 / fort.wall);
  const open = (a) => fort.gates.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < gap);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      b = ((i + 1) / n) * Math.PI * 2;
    if (open(a) || open(b)) continue;
    fences.push({
      ax: fort.x + Math.cos(a) * fort.wall,
      az: fort.z + Math.sin(a) * fort.wall,
      bx: fort.x + Math.cos(b) * fort.wall,
      bz: fort.z + Math.sin(b) * fort.wall,
      r: 0.32,
    });
  }
}

// One-sided cliffs: every escarpment that drops more than half a unit. They block a runner below; from above, a runner leaps off.
/** @type {{ax:number,az:number,bx:number,bz:number,nx:number,nz:number,ice:boolean,top:number}[]} */
export const ledges = [];
{
  const add = (run, nx, nz, ice) => {
    if (run.length < 2) return;
    const a = run[0],
      b = run[run.length - 1];
    const mx = (a.x + b.x) / 2,
      mz = (a.z + b.z) / 2;
    ledges.push({
      ax: a.x,
      az: a.z,
      bx: b.x,
      bz: b.z,
      nx,
      nz,
      ice,
      top: landform(mx - nx * 0.7, mz - nz * 0.7),
    });
  };
  const trace = (a, b, nx, nz, ice, solid) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z),
      count = Math.max(1, Math.ceil(len / 0.5));
    let run = [];
    for (let k = 0; k <= count; k++) {
      const x = a.x + ((b.x - a.x) * k) / count,
        z = a.z + ((b.z - a.z) * k) / count;
      if (solid(x, z)) run.push({ x, z });
      else {
        add(run, nx, nz, ice);
        run = [];
      }
    }
    add(run, nx, nz, ice);
  };
  const drop = (x, z, nx, nz) =>
    edge(x + nx * 0.7, z + nz * 0.7).distance > 0.1 &&
    edge(x - nx * 0.7, z - nz * 0.7).distance > 0.1 &&
    landform(x - nx * 0.7, z - nz * 0.7) - landform(x + nx * 0.7, z + nz * 0.7) > 0.5;
  for (const t of tablelands) {
    const n = t.shape.length;
    for (let i = 0; i < n; i++) {
      const a = t.shape[i],
        b = t.shape[(i + 1) % n];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 1e-6) continue;
      let nx = (b.z - a.z) / len,
        nz = -(b.x - a.x) / len;
      if (inside(t.shape, (a.x + b.x) / 2 + nx * 0.05, (a.z + b.z) / 2 + nz * 0.05) > 0)
        [nx, nz] = [-nx, -nz];
      const mouth = (x, z) =>
        t.ramps.some((r) => {
          const { along, across } = onRamp(r, x, z);
          return along > -0.3 && along < 1.3 && Math.abs(across) < r.width / 2 - 0.05;
        });
      trace(a, b, nx, nz, t.icy, (x, z) => !mouth(x, z) && drop(x, z, nx, nz));
    }
  }
}

// Short level landings keep the stonework and bridge abutments grounded.
// They smooth bumps on their own level, never fill a cliff.
const pads = [
  ...arches.map((g) => ({ ...g, halfX: 3.75 * g.scale, halfZ: 1.8 * g.scale })),
  ...props.filter((p) => p.kind === 'hall').map((p) => ({ ...p, halfX: p.width / 2, halfZ: 0.7 })),
  ...bridges.filter((b) => !b.level).map((b) => ({ ...b, halfX: b.width / 2, halfZ: b.depth / 2, yaw: 0 })),
].map((p) => ({
  ...p,
  height: Math.max(landform(p.x, p.z), 'landing' in p ? p.landing : 0),
  c: Math.cos(p.yaw ?? 0),
  s: Math.sin(p.yaw ?? 0),
}));
export function elevation(x, z) {
  let height = landform(x, z);
  for (const p of pads) {
    const dx = x - p.x,
      dz = z - p.z;
    if (Math.abs(dx) > p.halfX + 12 || Math.abs(dz) > p.halfZ + 12) continue;
    const gap = height - p.height;
    if (Math.abs(gap) > 1.2) continue;
    const a = Math.max(0, Math.abs(p.c * dx - p.s * dz) - p.halfX);
    const b = Math.max(0, Math.abs(p.s * dx + p.c * dz) - p.halfZ);
    const limit = 0.45 * (Math.sqrt(a * a + b * b + 0.09) - 0.3);
    if (limit <= 0) height = p.height;
    else if (Math.abs(gap) > 0.75 * limit)
      height = p.height + Math.sign(gap) * limit * (1 - 0.25 * Math.exp(3 - (4 * Math.abs(gap)) / limit));
  }
  return height;
}
const levelOf = (b) => tablelands.find((t) => t.name === b.level);
export function deckHeight(b, along) {
  const half = Math.max(b.width, b.depth) / 2;
  const u = clamp(along / half, -1, 1);
  if (b.level) return levelOf(b).top + 0.16 + 0.22 * (1 - u * u);
  const base = elevation(b.x, b.z) + 0.21;
  if (b.high) {
    const ramp = half * 0.72;
    return base + Math.min(half * 0.29, 0.56 * Math.max(0, ramp - Math.abs(along)));
  }
  const arch = clamp(u * 2.12, -1, 1);
  return base + half * 0.074 * (1 - arch * arch) ** 2;
}
function inBridge(b, x, z, margin = 0) {
  return Math.abs(x - b.x) <= b.width / 2 - margin && Math.abs(z - b.z) <= b.depth / 2 - margin;
}
function snowDepth(x, z) {
  const ripple = 0.038 * Math.sin(x * 1.19) * Math.sin(z * 1.37) + 0.048 * Math.cos(x * 0.63 - z);
  let depth = clamp(iceDistance(x, z) * 0.144, -0.06, 0.15 + ripple * 0.65);
  for (const b of bridges) {
    const distance = Math.hypot(
      Math.max(0, Math.abs(x - b.x) - b.width / 2),
      Math.max(0, Math.abs(z - b.z) - b.depth / 2),
    );
    depth = Math.max(depth, 0.19 - (0.24 + ripple) * distance);
  }
  return depth;
}

const step = 0.45;
const width = Math.ceil((2 * bounds.x) / step),
  depth = Math.ceil((2 * bounds.z) / step);
export function terrain() {
  const row = width + 1;
  const positions = new Float32Array(row * (depth + 1) * 3);
  const bed = new Float32Array(positions.length);
  const indices = new Uint32Array(width * depth * 6);
  let face = 0;
  for (let j = 0; j <= depth; j++) {
    for (let i = 0; i <= width; i++) {
      const a = j * row + i,
        x = (i - width / 2) * step,
        z = (j - depth / 2) * step;
      const shore = edge(x, z).distance;
      // Open water under every deck except where it meets the shore.
      const spanned = bridges.some((b) => {
        const long = b.width > b.depth;
        return inBridge(b, x, z) && Math.abs(long ? x - b.x : z - b.z) < Math.max(b.width, b.depth) / 2 - 0.9;
      });
      const y = shore < -0.22 || spanned ? -0.86 : elevation(x, z);
      bed.set([x, y, z], a * 3);
      positions.set([x, y + (spanned ? 0 : snowDepth(x, z)), z], a * 3);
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
      if (inBridge(b, x, z)) return traction ? 0 : deckHeight(b, b.width > b.depth ? x - b.x : z - b.z);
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
  return { positions, bed, indices, ground, icy, edge, paths, walls: obstacles, ledges, fences, iceFace };
}

// Kick surfaces for wall jumps: outcrop shores, cliff faces seen from below,
// fort walls and every solid trunk, rock or pillar. Open water never counts.
const kickReach = 1.5;
const faces = paths.slice(firstRidge).flatMap((path) =>
  path.map((a, i) => {
    const b = path[(i + 1) % path.length];
    return { ax: a.x, az: a.z, dx: b.x - a.x, dz: b.z - a.z, ice: true, one: false };
  }),
);
for (const l of ledges)
  faces.push({ ax: l.ax, az: l.az, dx: l.bx - l.ax, dz: l.bz - l.az, ice: l.ice, one: l });
for (const f of fences)
  faces.push({ ax: f.ax, az: f.az, dx: f.bx - f.ax, dz: f.bz - f.az, ice: false, one: false, r: f.r });
function iceFace(p) {
  let best = kickReach,
    face = null;
  for (const f of faces) {
    if (Math.abs(f.ax - p.x) > 40 && Math.abs(f.ax + f.dx - p.x) > 40) continue;
    if (f.one && (p.x - f.ax) * f.one.nx + (p.z - f.az) * f.one.nz < 0) continue;
    const length2 = f.dx * f.dx + f.dz * f.dz;
    const t = clamp(((p.x - f.ax) * f.dx + (p.z - f.az) * f.dz) / length2, 0, 1);
    const x = f.ax + f.dx * t,
      z = f.az + f.dz * t;
    const d = Math.hypot(x - p.x, z - p.z) - (f.r ?? 0);
    if (d >= best || d <= 0) continue;
    best = d;
    const nx = (p.x - x) / (d + (f.r ?? 0)),
      nz = (p.z - z) / (d + (f.r ?? 0));
    face = { x: x + nx * (f.r ?? 0), z: z + nz * (f.r ?? 0), nx, nz, ice: f.ice };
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
