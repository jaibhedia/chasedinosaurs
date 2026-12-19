import type { GameObject } from '@/store/gameStore';
import type { Point } from '../../server/src/plains';

// Clockwise survey of the valley as a percentage of the backing artwork.
// The shoulders at the creek and the two long meadows are intentionally
// different; the rectangular canvas outside this line is forest, not arena.
const survey = [
  [6, 39],
  [14, 34],
  [12, 22],
  [19, 10],
  [29, 7],
  [37, 15],
  [46, 10],
  [51, 19],
  [60, 13],
  [70, 8],
  [80, 15],
  [82, 26],
  [91, 31],
  [95, 44],
  [88, 51],
  [94, 62],
  [87, 70],
  [80, 69],
  [76, 84],
  [65, 93],
  [53, 88],
  [47, 77],
  [39, 84],
  [28, 91],
  [18, 85],
  [19, 73],
  [9, 70],
  [6, 60],
  [11, 52],
];

export function outline(w: number, h: number): Point[] {
  let points = survey.map(([x, y]) => ({ x: (x * w) / 100, y: (y * h) / 100 }));
  // Cut corners twice, keeping the contour inside the authored landmarks.
  for (let pass = 0; pass < 2; pass++) {
    points = points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length];
      return [0.25, 0.75].map((t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }));
    });
  }
  return points;
}

export function creekX(w: number, h: number, y: number) {
  const dy = y - h / 2;
  return w / 2 - 1220 + 145 * Math.sin(dy / 176) - 55 * Math.sin(dy / 94) + dy * 0.12;
}

// Use the existing spatial hash for every route into the trees (including
// blink, knockback, AI steering and safe spawns). Fill the exterior, not
// just a thin fence that can be jumped. Merge adjacent identical spans.
export class Clearing {
  readonly path: Point[];
  readonly forest: GameObject[] = [];
  constructor(w: number, h: number) {
    this.path = outline(w, h);
    const step = 8;
    let above = new Map<string, GameObject>();
    for (let top = 0; top < h; top += step) {
      const y = top + step / 2;
      const cuts = [0, w];
      this.path.forEach((a, i) => {
        const b = this.path[(i + 1) % this.path.length];
        if (a.y > y === b.y > y) return;
        cuts.push(Math.round(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y)));
      });
      cuts.sort((a, b) => a - b);
      const row = new Map<string, GameObject>();
      for (let i = 0; i < cuts.length; i += 2) {
        const x = cuts[i],
          width = cuts[i + 1] - x;
        const key = `${x}:${width}`;
        let strip = above.get(key);
        if (strip) strip.height += step;
        else {
          strip = {
            id: `forest-${this.forest.length}`,
            type: 'furniture',
            x,
            y: top,
            width,
            height: step,
            color: '#173c32',
          };
          this.forest.push(strip);
        }
        row.set(key, strip);
      }
      above = row;
    }
  }

  // In screen coordinates the right-hand normal points into the clearing.
  // A signed nearest-edge distance also lets the camera lead ease back before
  // the player runs into the forest, even along diagonal banks.
  edge(x: number, y: number) {
    let best = Infinity,
      nx = 0,
      ny = 0,
      signed = 0;
    for (let i = 0; i < this.path.length; i++) {
      const a = this.path[i],
        b = this.path[(i + 1) % this.path.length];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        len2 = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2));
      const rx = x - a.x - t * dx,
        ry = y - a.y - t * dy;
      const d2 = rx * rx + ry * ry;
      if (d2 >= best) continue;
      best = d2;
      const len = Math.sqrt(len2);
      nx = -dy / len;
      ny = dx / len;
      signed = rx * nx + ry * ny;
    }
    return { distance: Math.sign(signed) * Math.sqrt(best), nx, ny };
  }
  inset(x: number, y: number, margin: number) {
    const { distance, nx, ny } = this.edge(x, y);
    const push = Math.max(0, margin - distance);
    return { x: x + push * nx, y: y + push * ny };
  }
}
