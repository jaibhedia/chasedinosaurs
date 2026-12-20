// World pixels. Match the visible sprite, not the smaller feet used for terrain.
export const BODY = 80;
export const EGG_REACH = 55;
type Point = { x: number; y: number };

export function overlaps(a: Point, b: Point) {
  return Math.abs(a.x - b.x) < BODY - 1e-6 && Math.abs(a.y - b.y) < BODY - 1e-6;
}

// Distance between the nearest edges, including corner contacts. Allow a
// pixel for positions rounded on the wire. Magnet extends from those edges.
export function touching(a: Point, b: Point, extra = 0) {
  const x = Math.max(0, Math.abs(a.x - b.x) - BODY);
  const y = Math.max(0, Math.abs(a.y - b.y) - BODY);
  return x * x + y * y <= (1 + extra) ** 2;
}
