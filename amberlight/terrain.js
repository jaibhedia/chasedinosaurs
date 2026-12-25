// Both the snow mesh and the movement sampler use these exact triangles.
// The exposed plane at y=0 is the only slippery surface.
export const bounds = { x: 20, z: 16.5 };
export const gates = [
  [-2.5, -10.05, 0.13],
  [1.4, 12.6, Math.PI],
];
const step = 0.2;
const width = 220,
  depth = 185;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function snowHeight(x, z, drifts) {
  // A diagonal ice shortcut cuts across a continuous high-grip outer loop.
  const r = Math.hypot((x + z * 0.26) / 10.8, z / 7.1);
  const edge = r + 0.054 * Math.sin(x * 0.79 + z * 0.37) + 0.043 * Math.cos(z * 1.33);
  const ripple = 0.038 * Math.sin(x * 1.19) * Math.sin(z * 1.37) + 0.048 * Math.cos(x * 0.63 - z);
  let y = clamp((edge - 1) * 1.28, -0.06, 0.19 + ripple);
  for (const d of drifts) {
    const q = 1 - ((x - d.x) / d.w) ** 2 - ((z - d.z) / d.d) ** 2;
    if (q > 0) y = Math.max(y, d.h * q * q + 0.14);
  }
  return y;
}

export function terrain(drifts) {
  const row = width + 1;
  const positions = new Float32Array(row * (depth + 1) * 3);
  const indices = new Uint16Array(width * depth * 6);
  let face = 0;
  for (let j = 0; j <= depth; j++) {
    for (let i = 0; i <= width; i++) {
      const a = j * row + i,
        x = (i - width / 2) * step,
        z = (j - depth / 2) * step;
      positions.set([x, snowHeight(x, z, drifts), z], a * 3);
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
    for (const [gx, gz, angle] of gates) {
      if (Math.abs(z - gz) > 2.4) continue;
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const across = Math.abs((x - gx) * c - (z - gz) * s);
      const along = Math.abs((x - gx) * s + (z - gz) * c);
      for (let k = 3; k >= 0; k--) {
        if (across <= 3.75 - k * 0.19 && along <= 1.8 - k * 0.26) {
          y = Math.max(y, 0.18 + k * 0.11);
          break;
        }
      }
    }
    return Math.max(0, y);
  }
  return { positions, indices, ground };
}
