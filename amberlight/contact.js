// Top-down outline in sculpt space, from the tail tip to the snout.
// Keep animated toes, feathers and horns out of the blocking shape.
export const modelScale = 0.46;
const profile = [
  [-3.18, 0.08],
  [-0.52, 0.62],
  [0.96, 0.62],
  [2.22, 0.32],
  [2.48, 0.15],
].map(([forward, halfWidth]) => [forward * modelScale, halfWidth * modelScale]);
const axes = [[1, 0]];
for (let i = 1; i < profile.length; i++) {
  const dx = profile[i][0] - profile[i - 1][0];
  const dy = profile[i][1] - profile[i - 1][1];
  const length = Math.hypot(dx, dy);
  axes.push([-dy / length, dx / length]);
  if (dy) axes.push([-dy / length, -dx / length]);
}

// Furthest point along a world-space axis, relative to the hips.
function support(s, c, x, z) {
  const along = s * x - c * z,
    across = Math.abs(c * x + s * z);
  let edge = -Infinity;
  for (const [forward, width] of profile) edge = Math.max(edge, along * forward + across * width);
  return edge;
}

// Separating-axis test. A positive gap means clear space; otherwise the
// normal points from Doux to Mort along the shortest way out of contact.
export function contact(a, b) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  if (dx * dx + dz * dz > 3.2 ** 2) return { gap: Infinity, x: 0, z: 0 };
  const sa = Math.sin(a.angle),
    ca = Math.cos(a.angle),
    sb = Math.sin(b.angle),
    cb = Math.cos(b.angle);
  let gap = -Infinity,
    x = 0,
    z = 0;
  for (const [s, c] of [
    [sa, ca],
    [sb, cb],
  ]) {
    for (const [u, v] of axes) {
      const nx = s * u + c * v,
        nz = -c * u + s * v;
      const offset = dx * nx + dz * nz;
      const ab = offset - support(sa, ca, nx, nz) - support(sb, cb, -nx, -nz);
      const ba = -offset - support(sa, ca, -nx, -nz) - support(sb, cb, nx, nz);
      if (ab > gap) {
        gap = ab;
        x = nx;
        z = nz;
      }
      if (ba > gap) {
        gap = ba;
        x = -nx;
        z = -nz;
      }
    }
  }
  return { gap, x, z };
}

// Keep the fast turn rate in open space. Near another dinosaur, limit only
// the part of a pivot that would shove them with the sweeping snout or tail.
function pivot(a, b, dt) {
  const dx = a.x - a.oldX - (b.x - b.oldX);
  const dz = a.z - a.oldZ - (b.z - b.oldZ);
  let hit = contact(a, b);
  for (let i = 0; i < 6 && -hit.gap > 2 * dt + Math.max(0, dx * hit.x + dz * hit.z); i++) {
    a.angle = (a.angle + a.oldAngle) / 2;
    b.angle = (b.angle + b.oldAngle) / 2;
    hit = contact(a, b);
  }
  return hit;
}

export function collide(a, b, world, dt) {
  const hit = pivot(a, b, dt);
  if (hit.gap > 0) return hit;
  const { x, z } = hit;
  // Cancel relative closing speed only. Keep tangential movement and allow
  // following a moving blocker without pushing a stationary one.
  const va = a.vx * x + a.vz * z,
    vb = b.vx * x + b.vz * z;
  const closing = Math.max(0, va - vb);
  const inward = Math.max(0, va) + Math.max(0, -vb);
  let share = inward ? Math.max(0, va) / inward : 0.5;
  a.vx -= x * closing * share;
  a.vz -= z * closing * share;
  b.vx += x * closing * (1 - share);
  b.vz += z * closing * (1 - share);
  let depth = -hit.gap;
  for (let i = 0; i < 6 && depth > 1e-6; i++) {
    const ax = a.x,
      az = a.z,
      bx = b.x,
      bz = b.z;
    a.x -= x * depth * share;
    a.z -= z * depth * share;
    b.x += x * depth * (1 - share);
    b.z += z * depth * (1 - share);
    world.resolve(a);
    world.resolve(b);
    // If a bank prevented one correction, give the balance to the free runner.
    const movedA = (ax - a.x) * x + (az - a.z) * z;
    const movedB = (b.x - bx) * x + (b.z - bz) * z;
    share = movedA < depth * share - 1e-6 ? 0 : 1;
    depth -= movedA + movedB;
  }
  if (depth > 1e-5) {
    // A tight corner can block both corrections. Keep the last legal pose.
    for (const p of [a, b]) {
      p.x = p.oldX;
      p.z = p.oldZ;
      p.angle = p.oldAngle;
    }
  }
  return hit;
}
