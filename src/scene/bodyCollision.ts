import { BODY, overlaps } from '../../server/src/contact';

type Point = { x: number; y: number };

/** Clip only the approaching axis. Even a fast step stops exactly at contact
 * and the other axis remains free to slide along the blocking dinosaur. */
export function clipStep(p: Point, axis: 'x' | 'y', delta: number, bodies: readonly Point[]) {
  const cross = axis === 'x' ? 'y' : 'x';
  for (const other of bodies) {
    if (other === p || Math.abs(other[cross] - p[cross]) >= BODY - 1e-6) continue;
    const gap = other[axis] - p[axis];
    if (gap * delta > 0) {
      delta = Math.sign(delta) * Math.min(Math.abs(delta), Math.max(0, Math.abs(gap) - BODY));
    }
  }
  return delta;
}

/** Repair discontinuities (network corrections, shared portal exits, spawns).
 * Prefer the closest free face; also try corners when several bodies crowd a wall. */
export function separate(p: Point, bodies: readonly Point[], wall: (x: number, y: number) => boolean) {
  if (!bodies.some(b => b !== p && overlaps(p, b))) return;
  const xs = [p.x], ys = [p.y];
  for (const b of bodies) {
    if (b === p) continue;
    xs.push(b.x - BODY, b.x + BODY);
    ys.push(b.y - BODY, b.y + BODY);
  }
  let best = Infinity;
  const candidate = { x: p.x, y: p.y };
  let bx = p.x, by = p.y;
  for (const x of xs) for (const y of ys) {
    const d = (x - p.x) ** 2 + (y - p.y) ** 2;
    if (d >= best || d > (BODY * 2) ** 2) continue;
    candidate.x = x;
    candidate.y = y;
    if (bodies.some(b => b !== p && overlaps(candidate, b)) || wall(x, y)) continue;
    bx = x;
    by = y;
    best = d;
  }
  p.x = bx;
  p.y = by;
}
