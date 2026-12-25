// Both the snow mesh and the movement sampler use these exact triangles.
// The exposed plane at y=0 is the only slippery surface.
import { ONLINE_SIZE, landmarks } from '../server/src/plains';
import { Clearing } from '../src/scene/clearing';
import { crossings, fjordCoast, iceDistance, ridgeFirs, spires } from '../src/scene/fjord';

export const pixelsPerUnit = 104;
const { w, h } = ONLINE_SIZE;
export const bounds = { x: w / (2 * pixelsPerUnit), z: h / (2 * pixelsPerUnit) };
export const local = ({ x, y }) => ({ x: (x - w / 2) / pixelsPerUnit, z: (y - h / 2) / pixelsPerUnit });
export const pixels = ({ x, z }) => ({ x: x * pixelsPerUnit + w / 2, y: z * pixelsPerUnit + h / 2 });
export const portals = landmarks(w, h, 'fjord').portals;
export const gates = portals.map(local);
export const bridges = crossings.map((b) => ({
  x: b.x / pixelsPerUnit,
  z: b.y / pixelsPerUnit,
  width: b.width / pixelsPerUnit,
  depth: b.height / pixelsPerUnit,
}));
export const firs = ridgeFirs.map(([x, y]) => local({ x: x + w / 2, y: y + h / 2 }));
const coast = fjordCoast(w, h);
export const paths = coast.map((path) => path.map(local));
const clearing = new Clearing(w, h, coast);
export function edge(x, z) {
  const hit = clearing.edge(w / 2 + x * pixelsPerUnit, h / 2 + z * pixelsPerUnit);
  return { distance: hit.distance / pixelsPerUnit, nx: hit.nx, nz: hit.ny };
}
export const props = spires(w, h, clearing).map((o) => ({
  ...local({ x: o.x + o.width / 2, y: o.y + o.height / 2 }),
  kind: o.id.split('-')[0],
  width: o.width / pixelsPerUnit,
  depth: o.height / pixelsPerUnit,
}));
const horns = props.filter((o) => o.kind === 'horn');
export const arches = [
  ...gates.map((g) => ({ ...g, scale: 1 / 2.42 })),
  { x: (horns[0].x + horns[1].x) / 2, z: horns[0].z, scale: (horns[1].x - horns[0].x) / 4.84 },
];
export const obstacles = props.flatMap((o) => {
  if (o.kind !== 'hall') return [{ x: o.x, z: o.z, r: (o.width + o.depth) / 4 }];
  const r = o.depth / 2;
  return [-1, 0, 1].map((i) => ({ x: o.x + i * (o.width / 2 - r), z: o.z, r }));
});
const step = 0.2;
const width = 280,
  depth = 176;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function snowHeight(x, z) {
  const shore = edge(x, z).distance;
  if (shore < -0.16) return -0.86;
  const ice = iceDistance(x * pixelsPerUnit, z * pixelsPerUnit);
  const ripple = 0.038 * Math.sin(x * 1.19) * Math.sin(z * 1.37) + 0.048 * Math.cos(x * 0.63 - z);
  return clamp(ice * 0.003, -0.06, 0.15 + ripple * 0.65);
}

export function terrain() {
  const row = width + 1;
  const positions = new Float32Array(row * (depth + 1) * 3);
  const indices = new Uint16Array(width * depth * 6);
  let face = 0;
  for (let j = 0; j <= depth; j++) {
    for (let i = 0; i <= width; i++) {
      const a = j * row + i,
        x = (i - width / 2) * step,
        z = (j - depth / 2) * step;
      positions.set([x, snowHeight(x, z), z], a * 3);
      if (j < depth && i < width) {
        indices.set([a, a + row, a + 1, a + 1, a + row, a + row + 1], face);
        face += 6;
      }
    }
  }

  function ground({ x, z }) {
    const u = clamp(x / step + width / 2, 0, width - 0.001);
    const v = clamp(z / step + depth / 2, 0, depth - 0.001);
    const i = Math.floor(u),
      j = Math.floor(v),
      a = (j * row + i) * 3 + 1;
    const dx = u - i,
      dz = v - j;
    let y = positions[a + 3] * dx + positions[a + row * 3] * dz;
    if (dx + dz <= 1) y += positions[a] * (1 - dx - dz);
    else
      y =
        positions[a + 3] * (1 - dz) +
        positions[a + row * 3] * (1 - dx) +
        positions[a + row * 3 + 3] * (dx + dz - 1);
    for (const b of bridges)
      if (Math.abs(x - b.x) <= b.width / 2 && Math.abs(z - b.z) <= b.depth / 2) return 0.21;
    for (const gate of arches) {
      const across = Math.abs(x - gate.x) / gate.scale;
      const along = Math.abs(z - gate.z) / gate.scale;
      for (let k = 3; k >= 0; k--) {
        if (across <= 3.75 - k * 0.19 && along <= 1.8 - k * 0.26) {
          y = Math.max(y, 0.095 + (0.18 + k * 0.11) * gate.scale);
          break;
        }
      }
    }
    return Math.max(0, y);
  }
  return { positions, indices, ground, edge, paths, walls: obstacles };
}
