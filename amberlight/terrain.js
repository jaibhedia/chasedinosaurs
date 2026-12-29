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
// Repeatable value noise in [-1, 1], and a three-scale blend of it.
function hash(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z);
  const u = easeIn(x - i),
    v = easeIn(z - j);
  const a = hash(i, j),
    b = hash(i + 1, j),
    c = hash(i, j + 1),
    d = hash(i + 1, j + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
const fbm = (x, z) =>
  noise(x / 46, z / 46) + 0.38 * noise(x / 17 + 31, z / 17 - 7) + 0.1 * noise(x / 6.5 - 13, z / 6.5 + 5);
// Smooth a polyline of [x, z, ...extra] through Catmull-Rom curves.
/** @param {number[][]} points */
function curve(points, step = 1.2) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)],
      p1 = points[i],
      p2 = points[i + 1],
      p3 = points[Math.min(points.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n,
        t2 = t * t,
        t3 = t2 * t;
      out.push(
        p1.map(
          (_, c) =>
            0.5 *
            (2 * p1[c] +
              (-p0[c] + p2[c]) * t +
              (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 +
              (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3),
        ),
      );
    }
  }
  out.push(points[points.length - 1]);
  return out;
}
// Distance to a set of smoothed polylines, each point carrying a half-width.
function lineField(lines) {
  const parts = lines.map((line) => {
    const xs = line.map((p) => p[0]),
      zs = line.map((p) => p[1]),
      w = Math.max(...line.map((p) => p[2] ?? 0)) + 8;
    return {
      line,
      x0: Math.min(...xs) - w,
      x1: Math.max(...xs) + w,
      z0: Math.min(...zs) - w,
      z1: Math.max(...zs) + w,
    };
  });
  return (x, z) => {
    let best = 8;
    for (const { line, x0, x1, z0, z1 } of parts) {
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      let own = 8;
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i],
          b = line[i + 1];
        const dx = b[0] - a[0],
          dz = b[1] - a[1];
        const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        own = Math.min(
          own,
          Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) - ((a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t),
        );
      }
      // Where two lines meet, round the join into a fillet.
      const h = clamp(0.5 + (0.5 * (best - own)) / 1.5, 0, 1);
      best = best + (own - best) * h - 1.5 * h * (1 - h);
    }
    return best;
  };
}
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

// --- Isklyfta, the crevice field -------------------------------------------

const C = L.crevasses;
// How far into the field a point is: 0 at the centre, 1 on its rim.
export const inField = (x, z) => Math.hypot((x - C.x) / C.rx, (z - C.z) / C.rz);
/** @type {{shape:{x:number,z:number}[], top:number}[]} */
export const iceBlocks = [];
{
  let s = C.seed;
  const roll = (a = 0, b = 1) => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return a + ((b - a) * s) / 4294967296;
  };
  // Work in a space squeezed along the grain, so cells come out long.
  const ca = Math.cos(C.angle),
    sa = Math.sin(C.angle);
  const squeeze = (x, z) => {
    const dx = x - C.x,
      dz = z - C.z;
    return { x: (dx * ca + dz * sa) / C.stretch, z: -dx * sa + dz * ca };
  };
  const unsqueeze = ({ x, z }) => {
    const u = x * C.stretch;
    return { x: C.x + u * ca - z * sa, z: C.z + u * sa + z * ca };
  };
  // Seeds on a jittered hexagonal lattice, so the field has no bald patches.
  const seeds = [];
  const reach = Math.max(C.rx, C.rz) * 1.2;
  for (let row = -20; row <= 20; row++)
    for (let col = -20; col <= 20; col++) {
      const p = {
        x: (col + (row % 2) * 0.5) * C.spacing + roll(-0.3, 0.3) * C.spacing,
        z: row * C.spacing * 0.866 + roll(-0.3, 0.3) * C.spacing,
      };
      const w = unsqueeze(p);
      if (Math.abs(w.x - C.x) < reach && Math.abs(w.z - C.z) < reach && inField(w.x, w.z) < 1.12)
        seeds.push(p);
    }
  // How solid the ice is at a point: distance (in real units) to the nearest
  // cell boundary, less the crevice half-width there. The point is warped
  // first, so crevices curve and wander instead of running dead straight.
  function solidity(x, z) {
    const wx = x + 1.3 * noise(x / 4.5 + 2, z / 4.5),
      wz = z + 1.3 * noise(x / 4.5, z / 4.5 + 9);
    const p = squeeze(wx, wz);
    let a = null,
      da = Infinity,
      b = null,
      db = Infinity;
    for (const q of seeds) {
      const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d < da) {
        b = a;
        db = da;
        a = q;
        da = d;
      } else if (d < db) {
        b = q;
        db = d;
      }
    }
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    const nx = (b.x - a.x) / gap,
      nz = (b.z - a.z) / gap;
    const across = (db - da) / (2 * gap) / Math.hypot(nx / C.stretch, nz);
    const half = C.half[0] + (C.half[1] - C.half[0]) * (0.5 + 0.5 * noise(x / 6 + 3, z / 6 - 4));
    // Fade to open ground at the rim.
    return Math.min(across - half, (0.9 - inField(x, z)) * 12);
  }
  // Trace the ice outlines with marching squares.
  const res = 0.4;
  const x0 = C.x - C.rx - 1,
    z0 = C.z - C.rz - 1;
  const nx = Math.ceil((2 * C.rx + 2) / res) + 1,
    nz = Math.ceil((2 * C.rz + 2) / res) + 1;
  const f = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++)
      f[j * nx + i] =
        i === 0 || j === 0 || i === nx - 1 || j === nz - 1 ? -1 : solidity(x0 + i * res, z0 + j * res);
  const at = (key) => {
    const [kind, i, j] = key.split(',').map((v, n) => (n ? Number(v) : v));
    const a = j * nx + i,
      b = kind === 'h' ? a + 1 : a + nx;
    const t = f[a] / (f[a] - f[b]);
    return kind === 'h'
      ? { x: x0 + (i + t) * res, z: z0 + j * res }
      : { x: x0 + i * res, z: z0 + (j + t) * res };
  };
  const links = new Map();
  const join = (p, q) => {
    for (const [u, v] of [
      [p, q],
      [q, p],
    ]) {
      if (!links.has(u)) links.set(u, []);
      links.get(u).push(v);
    }
  };
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const A = f[j * nx + i] > 0,
        B = f[j * nx + i + 1] > 0,
        Cc = f[(j + 1) * nx + i + 1] > 0,
        D = f[(j + 1) * nx + i] > 0;
      const e = [`h,${i},${j}`, `v,${i + 1},${j}`, `h,${i},${j + 1}`, `v,${i},${j}`];
      const code = (A ? 1 : 0) | (B ? 2 : 0) | (Cc ? 4 : 0) | (D ? 8 : 0);
      const centre = f[j * nx + i] + f[j * nx + i + 1] + f[(j + 1) * nx + i + 1] + f[(j + 1) * nx + i] > 0;
      const cases = {
        1: [[3, 0]],
        2: [[0, 1]],
        3: [[3, 1]],
        4: [[1, 2]],
        5: centre
          ? [
              [0, 1],
              [2, 3],
            ]
          : [
              [3, 0],
              [1, 2],
            ],
        6: [[0, 2]],
        7: [[3, 2]],
        8: [[2, 3]],
        9: [[0, 2]],
        10: centre
          ? [
              [3, 0],
              [1, 2],
            ]
          : [
              [0, 1],
              [2, 3],
            ],
        11: [[1, 2]],
        12: [[1, 3]],
        13: [[0, 1]],
        14: [[3, 0]],
      };
      for (const [u, v] of cases[code] ?? []) join(e[u], e[v]);
    }
  const used = new Set();
  for (const start of links.keys()) {
    if (used.has(start)) continue;
    const loop = [];
    let prev = null,
      cur = start;
    while (cur && !used.has(cur)) {
      used.add(cur);
      loop.push(at(cur));
      const next = links.get(cur).find((k) => k !== prev && !used.has(k));
      prev = cur;
      cur = next;
    }
    // Thin the trace, then soften it.
    const thin = loop.filter(
      (p, k) => k === 0 || (Math.hypot(p.x - loop[0].x, p.z - loop[0].z) > 0 && k % 2 === 0),
    );
    if (thin.length < 4) continue;
    let area = 0;
    thin.forEach((a, k) => {
      const b = thin[(k + 1) % thin.length];
      area += a.x * b.z - b.x * a.z;
    });
    area = Math.abs(area / 2);
    if (area < 1.2) continue;
    // Small blocks stand as tall pillars; the rest vary along the field.
    const c = thin.reduce((s, p) => ({ x: s.x + p.x / thin.length, z: s.z + p.z / thin.length }), {
      x: 0,
      z: 0,
    });
    const top = C.height[0] + (C.height[1] - C.height[0]) * (0.5 + 0.5 * noise(c.x / 7, c.z / 7 + 3));
    iceBlocks.push({ shape: chaikin(thin, 1), top: top + (area < 7 ? 1 : 0) });
  }
}
const blocks = iceBlocks.map((b) => b.shape);
// Outline 0 is the coast, then open water, then the solid outcrops.
export const paths = [outer, ...water, ...rocks, ...blocks];
export const firstBlock = 1 + water.length + rocks.length;
const outlines = paths;
export const firstRidge = 1 + water.length;

// Signed distance to the nearest outline (positive on land) from bucketed
// segments. Beyond `far` only the sign is exact: the distance reads `far`.
const bucket = 2,
  margin = 8;
const cols = Math.ceil((2 * bounds.x + 4 * margin) / bucket),
  rows = Math.ceil((2 * bounds.z + 4 * margin) / bucket);
const cellOf = (x, z) => {
  const i = clamp(Math.floor((x + bounds.x + 2 * margin) / bucket), 0, cols - 1),
    j = clamp(Math.floor((z + bounds.z + 2 * margin) / bucket), 0, rows - 1);
  return j * cols + i;
};
function distanceField(list, far) {
  const segments = [];
  for (const [k, path] of list.entries()) {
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
  const near = Array.from({ length: cols * rows }, () => []);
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
  // Which bucket centres are on land: scan each row, flipping at every
  // outline crossing (the holes lie inside the coast, so parity works).
  const landCell = new Array(cols * rows).fill(false);
  for (let j = 0; j < rows; j++) {
    const z = (j + 0.5) * bucket - bounds.z - 2 * margin;
    const cuts = [];
    for (const path of list)
      path.forEach((a, i) => {
        const b = path[(i + 1) % path.length];
        if (a.z > z !== b.z > z) cuts.push(a.x + ((z - a.z) * (b.x - a.x)) / (b.z - a.z));
      });
    cuts.sort((a, b) => a - b);
    let k = 0;
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * bucket - bounds.x - 2 * margin;
      while (k < cuts.length && cuts[k] < x) k++;
      landCell[j * cols + i] = k % 2 === 1;
    }
  }
  return (x, z) => {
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
    const ex = x - hit.ax - tt * hit.dx,
      ez = z - hit.az - tt * hit.dz,
      d = Math.sqrt(best);
    if (d < 1e-6) return { distance: 0, nx: hit.nx, nz: hit.nz };
    const [px, pz] = tt <= 0 ? [hit.vx, hit.vz] : tt >= 1 ? [hit.wx, hit.wz] : [hit.nx, hit.nz];
    const sign = Math.sign(ex * px + ez * pz) || 1;
    return { distance: sign * d, nx: (sign * ex) / d, nz: (sign * ez) / d };
  };
}
const solid = distanceField(paths, 4);
// Blocking shores: the coast, open water and the outcrops.
export function edge(x, z) {
  return solid(x, z);
}
// Open water only, for banks and beaches.
const shore = distanceField([outer, ...water], 9);
export const waterDistance = (x, z) => shore(x, z).distance;

// --- Height ---------------------------------------------------------------

const { fort, basin } = L;
// Frozen streams (with wandering widths) and trodden trails.
const streams = L.iceLanes.map((line) => curve(line, 1.5));
const laneDistance = lineField(streams);
const trailLines = L.trails.map((line) => curve(line, 1).map(([x, z]) => [x, z, 0.65]));
export const trailDistance = lineField(trailLines);
const hillTop = fort.top + 0.7 + fbm(fort.x, fort.z) * 0.6;
// Rolling ground at three scales, broad swells, streams lying in valleys,
// banks easing down to the water, the level basin and the fort's hill.
function base(x, z) {
  let y = 0.9 + 1.4 * fbm(x, z);
  for (const [u, v, rx, rz, h] of L.hills) {
    const t = 1 - ((x - u) / rx) ** 2 - ((z - v) / rz) ** 2;
    if (t > 0) y += h * t * t;
  }
  const valley = 1 - easeIn(clamp((laneDistance(x, z) + 1) / 7, 0, 1));
  y += (Math.min(y, 0.2 + 0.3 * noise(x / 23, z / 23)) - y) * valley;
  const e = Math.hypot((x - basin.x) / basin.rx, (z - basin.z) / basin.rz);
  y *= easeIn(clamp((e - 1) / 0.7, 0, 1));
  const w = waterDistance(x, z);
  if (w < 8) y += (-0.3 - y) * (1 - easeIn(clamp(w / 8, 0, 1)));
  // The crevice floors lie low and nearly level.
  const field = 1 - easeIn(clamp((inField(x, z) - 0.85) / 0.4, 0, 1));
  y += (0.35 + 0.15 * noise(x / 3, z / 3) - y) * field;
  const r = Math.hypot(x - fort.x, z - fort.z) * (1 + 0.06 * noise(x / 5, z / 5));
  const hill = 1 - easeIn(clamp((r - fort.flat) / (fort.foot - fort.flat), 0, 1));
  return y + (Math.max(y, hillTop) - y) * hill;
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

// Break up straight edges: subdivide and push each point in or out a little,
// less near a ramp so every mouth stays where it was laid out.
function roughen(shape, amp, ramps, salt) {
  const out = [];
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i],
      b = shape[(i + 1) % shape.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z),
      n = Math.max(1, Math.ceil(len / 1.6));
    const nx = (b.z - a.z) / len,
      nz = -(b.x - a.x) / len;
    for (let k = 0; k < n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n,
        z = a.z + ((b.z - a.z) * k) / n;
      const calm = Math.min(1, ...ramps.map((r) => Math.hypot(x - r.lip.x, z - r.lip.z) / (r.width + 3)));
      const push = amp * calm * (noise(x / 3.2 + salt, z / 3.2) + 0.4 * noise(x / 1.3, z / 1.3 + salt));
      out.push({ x: x + nx * push, z: z + nz * push });
    }
  }
  return out;
}
// Every level top: the glacier terraces and the ridge road.
export const tablelands = [
  ...L.plateaus.map((p) => ({
    name: p.name,
    rise: p.rise,
    parent: p.parent ?? null,
    icy: !!p.icy,
    basalt: false,
    top: 0,
    box: { x0: 0, x1: 0, z0: 0, z1: 0 },
    grid: { nx: 0, nz: 0, data: new Float32Array(0) },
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
    box: { x0: 0, x1: 0, z0: 0, z1: 0 },
    grid: { nx: 0, nz: 0, data: new Float32Array(0) },
    shape: ridgeShape.shape,
    ramps: ridgeRamps,
  },
];
export const ridgeLine = ridgeShape.points;
tablelands.forEach((t, i) => {
  t.shape = roughen(t.shape, t.icy ? 1.1 : 0.9, t.ramps, i * 7.1);
  // Everything a top or its ramps can lift, for a quick rejection.
  const xs = [...t.shape.map((p) => p.x), ...t.ramps.map((r) => r.foot.x)],
    zs = [...t.shape.map((p) => p.z), ...t.ramps.map((r) => r.foot.z)];
  t.box = {
    x0: Math.min(...xs) - 14,
    x1: Math.max(...xs) + 14,
    z0: Math.min(...zs) - 14,
    z1: Math.max(...zs) + 14,
  };
  // A coarse distance grid; the exact outline is only consulted near the edge.
  const nx = Math.ceil(t.box.x1 - t.box.x0) + 1,
    nz = Math.ceil(t.box.z1 - t.box.z0) + 1;
  const grid = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++)
    for (let k = 0; k < nx; k++) grid[j * nx + k] = inside(t.shape, t.box.x0 + k, t.box.z0 + j);
  t.grid = { nx, nz, data: grid };
});
// Signed distance into a top's outline (positive inside), fast far from it.
function within(t, x, z) {
  const { nx, nz, data } = t.grid;
  const u = x - t.box.x0,
    v = z - t.box.z0;
  if (u < 0 || v < 0 || u >= nx - 1 || v >= nz - 1) return -15;
  const i = Math.floor(u),
    j = Math.floor(v),
    fu = u - i,
    fv = v - j,
    a = j * nx + i;
  const d =
    (data[a] * (1 - fu) + data[a + 1] * fu) * (1 - fv) +
    (data[a + nx] * (1 - fu) + data[a + nx + 1] * fu) * fv;
  return Math.abs(d) < 1.6 ? inside(t.shape, x, z) : d;
}
// A top stands its rise above the ground it covers, and always at least a
// little clear of the highest point, so its whole edge is a cliff.
for (const t of tablelands) {
  const parent = tablelands.find((o) => o.name === t.parent);
  let high = 0,
    sum = 0,
    count = 0;
  const xs = t.shape.map((p) => p.x),
    zs = t.shape.map((p) => p.z);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 1)
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += 1)
      if (
        within(t, x, z) > 0 &&
        Math.abs(x) < bounds.x &&
        Math.abs(z) < bounds.z &&
        waterDistance(x, z) > 0
      ) {
        const y = base(x, z);
        high = Math.max(high, y);
        sum += y;
        count++;
      }
  t.top = parent ? parent.top + t.rise : Math.max(sum / Math.max(1, count) + t.rise, high + 0.9);
}
const cliffHalf = 0.22,
  screeGrade = 0.85;
function landform(x, z) {
  let y = base(x, z);
  for (const t of tablelands) {
    const d = within(t, x, z);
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
    // The top is not a table: a gentle swell and dip across it.
    y += (t.top + 0.16 * noise(x / 4.5 + 3, z / 4.5) - y) * k;
  }
  return y;
}
export function tableland(x, z) {
  let found = null;
  for (const t of tablelands) if (within(t, x, z) > 0) found = t;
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
// A reason to go in: the widest crossing near the field's heart holds one of
// the outer pickups and one of Mort's hideouts.
{
  let best = { x: C.x, z: C.z },
    room = -Infinity;
  for (let x = C.x - C.rx * 0.5; x <= C.x + C.rx * 0.5; x += 0.25)
    for (let z = C.z - C.rz * 0.5; z <= C.z + C.rz * 0.5; z += 0.25) {
      const d = edge(x, z).distance - 0.15 * inField(x, z);
      if (d > room) {
        room = d;
        best = { x, z };
      }
    }
  pickupSites[10] = best;
  hideouts.push(best);
}

// Props: halls, horns and the pine stands (rocks among them).
export const props = [];
for (const [x, z, yaw] of L.halls) props.push({ x, z, yaw, kind: 'hall', width: 2.48, depth: 1.01 });
for (const [x, z, yaw] of L.huts) props.push({ x, z, yaw, kind: 'hut', width: 2.1, depth: 1.5 });
for (let i = 0; i < L.stones.count; i++) {
  const a = (i / L.stones.count) * Math.PI * 2 + 0.3;
  props.push({
    x: L.stones.x + Math.cos(a) * L.stones.r,
    z: L.stones.z + Math.sin(a) * L.stones.r,
    yaw: -a,
    kind: 'stone',
    width: 0.8,
    depth: 0.5,
  });
}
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
// Distance outside the ice (negative on it).
export function iceDistance(x, z) {
  const e = Math.hypot((x - basin.x) / basin.rx, (z - basin.z) / basin.rz);
  let d = Math.min(laneDistance(x, z), (e - 1) * Math.min(basin.rx, basin.rz));
  // Crevice floors: mostly bare ice, with drifts of snow.
  if (inField(x, z) < 1.05) d = Math.min(d, 0.8 * noise(x / 3.5 + 7, z / 3.5) - 0.2);
  for (const t of tablelands) {
    if (!t.icy) continue;
    // Outside the outline's box by more than d already: it cannot be closer.
    const away = Math.hypot(
      Math.max(0, t.box.x0 + 14 - x, x - t.box.x1 + 14),
      Math.max(0, t.box.z0 + 14 - z, z - t.box.z1 + 14),
    );
    // Snow lies in drifts across the glacier tops.
    const drift = 0.9 * noise(x / 5.5 + 40, z / 5.5) + 0.35 * noise(x / 2, z / 2 + 11) - 0.35;
    if (away - 0.6 < d) d = Math.min(d, Math.max(-within(t, x, z) - 0.6, drift));
  }
  return d + 0.55 * noise(x / 4, z / 4) + 0.25 * noise(x / 1.7 + 9, z / 1.7);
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
    if (trailDistance(x, z) < 1.4 || waterDistance(x, z) < 1.5 || inField(x, z) < 1.2) continue;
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
  for (let i = 0; i < 30 && firs.filter((f) => f.rock === path).length < 7; i++) {
    const x = c.x + roll(-4, 4),
      z = c.z + roll(-3, 3);
    if (inside(path, x, z) > 0.8 && firs.every((f) => Math.hypot(f.x - x, f.z - z) > 1.2))
      firs.push({ x, z, rock: path });
  }
}
export const arches = [...gates, { x: L.horns.x, z: L.horns.z, scale: (2 * L.horns.half) / 4.84, yaw: 0 }];
/** @type {{x:number,z:number,r:number}[]} */
export const obstacles = props.flatMap((o) => {
  if (o.kind !== 'hall' && o.kind !== 'hut') return [{ x: o.x, z: o.z, r: (o.width + o.depth) / 4 }];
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

// Boulders fallen from the cliffs and strewn over the fort's hill. Solid, but
// spaced so a runner can always slip between them.
{
  const clear = (x, z, r) =>
    edge(x, z).distance > r + 1.6 &&
    inField(x, z) > 1.15 &&
    iceDistance(x, z) > 1 &&
    trailDistance(x, z) > 1.6 &&
    keepClear.every((p) => Math.hypot(p.x - x, p.z - z) > (p.r ?? 3.5)) &&
    obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r + 2.6) &&
    fences.every((f) => Math.hypot((f.ax + f.bx) / 2 - x, (f.az + f.bz) / 2 - z) > 3) &&
    !tablelands.some(
      (t) =>
        inside(t.shape, x, z) > -1 ||
        t.ramps.some((q) => {
          const { along, across } = onRamp(q, x, z);
          return along > -0.4 && along < 1.2 && Math.abs(across) < q.width / 2 + 2;
        }),
    );
  const drop = (x, z, r) => {
    if (!clear(x, z, r)) return;
    props.push({ x, z, kind: 'boulder', width: 2 * r, depth: 2 * r, yaw: roll(0, 6.3) });
    obstacles.push({ x, z, r });
  };
  for (const l of ledges) {
    const len = Math.hypot(l.bx - l.ax, l.bz - l.az);
    for (let u = roll(0, 5); u < len; u += roll(4, 8)) {
      const out = roll(2.4, 3.6);
      drop(
        l.ax + ((l.bx - l.ax) * u) / len + l.nx * out,
        l.az + ((l.bz - l.az) * u) / len + l.nz * out,
        roll(0.4, 0.75),
      );
    }
  }
  for (let i = 0; i < 40; i++) {
    const a = roll(0, Math.PI * 2),
      r = roll(fort.flat + 1.5, fort.foot - 1);
    drop(fort.x + Math.cos(a) * r, fort.z + Math.sin(a) * r, roll(0.4, 0.8));
  }
}
// Short level landings keep the stonework and bridge abutments grounded.
// They smooth bumps on their own level, never fill a cliff.
const pads = [
  ...arches.map((g) => ({ ...g, halfX: 3.75 * g.scale, halfZ: 1.8 * g.scale })),
  ...props
    .filter((p) => p.kind === 'hall' || p.kind === 'hut')
    .map((p) => ({ ...p, halfX: p.width / 2, halfZ: 0.7 })),
  // A deck sits level with the banks it joins, which rise to meet it.
  ...bridges
    .filter((b) => !b.level)
    .map((b) => {
      const long = b.width > b.depth,
        reach = Math.max(b.width, b.depth) / 2 + 0.6;
      const ends = [-1, 1].map((s) => landform(b.x + (long ? s * reach : 0), b.z + (long ? 0 : s * reach)));
      return {
        ...b,
        halfX: b.width / 2,
        halfZ: b.depth / 2,
        yaw: 0,
        bank: Math.max(0.15, (ends[0] + ends[1]) / 2),
      };
    }),
].map((p) => ({
  ...p,
  height: Math.max('bank' in p ? p.bank : landform(p.x, p.z), 'landing' in p ? p.landing : 0),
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
  const paths = new Float32Array(row * (depth + 1));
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
      // Trodden snow along the paths is packed a little lower.
      const trod = spanned ? 0 : 1 - easeIn(clamp(trailDistance(x, z) / 0.9, 0, 1));
      positions.set([x, y + (spanned ? 0 : snowDepth(x, z) - 0.05 * trod), z], a * 3);
      paths[a] = trod;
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
  // Ground colour: rock where the slope is steep, gravel and shore ice at the
  // water, packed blue-grey snow on the paths, and a gentle mottle elsewhere.
  const colors = new Float32Array(positions.length);
  for (let j = 0; j <= depth; j++)
    for (let i = 0; i <= width; i++) {
      const a = j * row + i,
        x = positions[a * 3],
        y = positions[a * 3 + 1],
        z = positions[a * 3 + 2];
      const h = (di, dj) => positions[(clamp(j + dj, 0, depth) * row + clamp(i + di, 0, width)) * 3 + 1];
      const slope = Math.hypot(h(1, 0) - h(-1, 0), h(0, 1) - h(0, -1)) / (2 * step);
      const rocky = easeIn(clamp((slope - 0.75) / 0.9, 0, 1));
      const wet = y > -0.5 ? 1 - easeIn(clamp(waterDistance(x, z) / 1.6, 0, 1)) : 0;
      const trod = paths[a];
      const mottle = 1 + 0.05 * noise(x / 2.3, z / 2.3) + 0.03 * noise(x / 0.9, z / 0.9);
      let r = mottle,
        g = mottle,
        b = mottle;
      const mix = (k, cr, cg, cb) => {
        r += (cr - r) * k;
        g += (cg - g) * k;
        b += (cb - b) * k;
      };
      mix(trod * 0.8, 0.74, 0.8, 0.89);
      mix(wet * 0.85, 0.58, 0.63, 0.66);
      mix(rocky, 0.34 + 0.06 * noise(x, y * 3), 0.38, 0.44);
      colors.set([r, g, b], a * 3);
    }
  return {
    positions,
    bed,
    indices,
    colors,
    ground,
    icy,
    edge,
    paths: outlines,
    walls: obstacles,
    ledges,
    fences,
    iceFace,
  };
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
