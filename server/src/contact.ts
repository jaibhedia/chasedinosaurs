// The common silhouette is 15 x 17 opaque pixels at 4x. Trim the empty
// corners around feet and snouts; cosmetic fins don't change collision size.
export const BODY = { x: 60, y: 68 } as const;
const DIAGONAL = BODY.x + BODY.y - 16;
export const EGG_REACH = 55;
type Point = { x: number; y: number };

export function contactLimit(axis: 'x' | 'y', crossDistance: number) {
  return Math.min(BODY[axis], DIAGONAL - crossDistance);
}

export function overlaps(a: Point, b: Point) {
  const y = Math.abs(a.y - b.y);
  return y < BODY.y - 1e-6 && Math.abs(a.x - b.x) < contactLimit('x', y) - 1e-6;
}

// Distance between the nearest edges, including corner contacts. Allow a
// pixel for positions rounded on the wire. Magnet extends from those edges.
export function touching(a: Point, b: Point, extra = 0) {
  const x = Math.abs(a.x - b.x), y = Math.abs(a.y - b.y);
  const reach = 1 + extra;
  return x <= BODY.x + reach && y <= BODY.y + reach && x + y <= DIAGONAL + Math.SQRT2 * reach;
}
