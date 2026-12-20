import type { GameObject } from './gameObject';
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

function smooth(points: Point[]): Point[] {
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

// Use the same pixel grid for the painted bank, bridge decks and foot contact.
export function creek(w: number, h: number) {
  const unit = Math.max(3, Math.ceil(Math.max(w, h) / 2048));
  const bridges = [-325, 430].map((offset) => Math.round((h / 2 + offset) / unit));
  const river = (row: number) => Math.round(creekX(w, h, row * unit) / unit);
  const span = (row: number) =>
    Math.round((57 + 10 * Math.sin((row * unit) / 83) + 7 * Math.cos((row * unit) / 46)) / unit);
  function wet(x: number, y: number) {
    const row = Math.floor(y / unit);
    if (bridges.some((b) => row >= b - 14 && row < b + 17 && Math.abs(x / unit - river(b)) < 46)) return false;
    return Math.abs(x / unit - river(row)) < span(row) - 1;
  }
  return { unit, bridges, river, span, wet };
}

export function contours(w: number, h: number) {
  const outer = survey.map(([x, y]) => ({ x: (x * w) / 100, y: (y * h) / 100 }));
  const local = ([x, y]: number[]) => ({ x: w / 2 + x, y: h / 2 + y });
  // The northern spur and its detached tip share a sinuous seam. Reverse
  // the island winding so normals on both banks point into playable grass.
  const seam = [
    [335, -525],
    [440, -615],
    [535, -664],
    [615, -625],
    [700, -540],
    [800, -445],
    [890, -420],
    [975, -472],
    [1080, -590],
  ];
  const halfWidth = 72;
  outer.splice(8, 1, local([310, -835]), ...seam.map(([x, y]) => local([x, y - halfWidth])), local([1130, -890]));
  const tip = [
    ...seam.map(([x, y]) => local([x, y + halfWidth])),
    ...[
      [1150, -310],
      [930, -175],
      [820, -205],
      [605, -185],
      [455, -315],
      [300, -340],
    ].map(local),
  ];
  return [smooth(outer), smooth(tip.reverse())];
}

// Use the existing spatial hash for every route into the trees (including
// blink, knockback, AI steering and safe spawns). Fill the exterior, not
// just a thin fence that can be jumped. Merge adjacent identical spans.
export class Clearing {
  readonly paths: Point[][];
  readonly forest: GameObject[] = [];
  constructor(w: number, h: number, paths = contours(w, h)) {
    this.paths = paths;
    const step = 8;
    let above = new Map<string, GameObject>();
    for (let top = 0; top < h; top += step) {
      const y = top + step / 2;
      const cuts = [0, w];
      for (const path of this.paths)
        path.forEach((a, i) => {
          const b = path[(i + 1) % path.length];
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
    for (const path of this.paths)
      for (let i = 0; i < path.length; i++) {
        const a = path[i],
          b = path[(i + 1) % path.length];
        const dx = b.x - a.x,
          dy = b.y - a.y,
          len2 = dx * dx + dy * dy;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2));
        const rx = x - a.x - t * dx,
          ry = y - a.y - t * dy;
        const d2 = rx * rx + ry * ry;
        // At a recessed corner the first edge may be collinear with the
        // query. Let the adjoining edge supply the missing inward sign.
        if (d2 > best || (d2 === best && signed !== 0)) continue;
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
