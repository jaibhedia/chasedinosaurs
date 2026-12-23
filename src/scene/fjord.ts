import { fjordGate, landmarks, pickupLanes } from '../../server/src/plains';
import { Clearing } from './clearing';
import type { GameObject } from './gameObject';

// The long western inlet pinches the river into a fast inside bend.
// The eastern split wraps the tarn; the uphill bank is a slower snow cut.
function roundBank(points: number[][]) {
  for (let i = 0; i < 2; i++)
    points = points.flatMap(([x, y], j) => {
      const [u, v] = points[(j + 1) % points.length];
      return [0.2, 0.8].map((k) => [x + k * (u - x), y + k * (v - y)]);
    });
  return points;
}
export function fjordCoast(w: number, h: number) {
  return [
    roundBank([
      [-2410, -300],
      [-2180, -920],
      [-1520, -930],
      [-1220, -1380],
      [-340, -1350],
      [-120, -1140],
      [-310, -730],
      [-30, -396],
      [392, -616],
      [680, -1130],
      [1440, -1260],
      [1910, -940],
      [1970, -646],
      [2340, -552],
      [2450, 110],
      [2140, 688],
      [1760, 620],
      [1370, 966],
      [810, 980],
      [632, 1340],
      [112, 1320],
      [-88, 1020],
      [80, 598],
      [-334, 404],
      [-880, 824],
      [-1080, 1170],
      [-1750, 1110],
      [-1850, 636],
      [-2390, 548],
    ]),
    roundBank([
      [730, 30],
      [836, 302],
      [1140, 354],
      [1300, 82],
      [1130, -134],
      [916, -148],
    ]),
    roundBank([
      [-1460, -300],
      [-1272, -140],
      [-916, -302],
      [-962, -548],
      [-1230, -570],
    ]),
  ].map((path) => path.map(([x, y]) => ({ x: w / 2 + x, y: h / 2 + y })));
}

// A matched pair of glacial ridges frames the fossil. The outer shoulders
// leave a second path behind each ridge for skaters avoiding the junction.
const ridge = [
  [504, 171],
  [394, 234],
  [284, 286],
];
const crossing = { x: 341, y: -170, halfSpan: 92 };

// Smooth unions keep the fork between two skate runs free of square joins.
export function iceDistance(x: number, y: number) {
  const west = Math.hypot((x + 1110) * 0.7, y + 111) - 676;
  const east = Math.hypot((x - 1020) * 0.78, y + 18) - 708;
  const bend = 185 * Math.sin(x / 373) + 62 * Math.sin(x / 202);
  const river = Math.max(Math.abs(y - bend) - 172, Math.abs(x + 796) - 1140);
  // An inside line below the rune stones joins the outside bend beyond
  // the eastern gate. The outer route is longer but has room to drift.
  const fork = Math.max(Math.abs(y + 285 + ((x - 976) / 51) ** 2) - 104, Math.abs(x - 960) - 786);
  const a = Math.min(Math.abs(west) - 135, Math.abs(east) - 159);
  const basin = Math.hypot(x * 0.37, y + x * 0.04) - 274;
  const b = Math.min(river, fork, basin);
  // The gates sit on snow shelves so a skater can brake before entering.
  const shelf = 206 - Math.hypot(Math.abs(x) - fjordGate.x, (y - Math.sign(x) * fjordGate.y) * 1.6);
  const outcrop = 107 - Math.hypot((Math.abs(x) - 399) * 0.45, y * Math.sign(x) + Math.abs(x) * 0.5 - 431);
  const pass = 80 - Math.hypot((x - crossing.x) * 0.45, (y - crossing.y) * 1.25);
  return (
    Math.max(shelf, outcrop, pass, Math.min(a, b) - Math.max(0, 100 - Math.abs(a - b)) ** 2 / 400) +
    10 * Math.sin(x / 51 + y / 42) +
    6 * Math.sin(x / 25 - y / 36)
  );
}

// A stand is a set of individual rooted trees. Only trunks collide. Keep
// the drift lines, pickup sites and the approaches to both arches clear.
export function spires(w: number, h: number, shelf = new Clearing(w, h, fjordCoast(w, h))): GameObject[] {
  const gates = landmarks(w, h, 'fjord').portals;
  const sites = pickupLanes(w, h).flat().concat(gates);
  const objects: GameObject[] = [];
  function put(kind: string, x: number, y: number, width: number, height: number) {
    objects.push({
      id: `${kind}-${objects.length}`,
      type: 'furniture',
      color: '#1d4b62',
      x: x - width / 2,
      y: y - height / 2,
      width,
      height,
    });
  }
  for (const p of gates) for (const side of [-1, 1]) put('jamb', p.x + side * 104, p.y, 72, 64);
  for (const sign of [-1, 1]) {
    for (const [x, y] of ridge) put('bluff', w / 2 + sign * x, h / 2 + sign * y, 124, 100);
    put('horn', w / 2 + crossing.x + sign * crossing.halfSpan, h / 2 + crossing.y, 54, 54);
  }
  put('hall', w / 2 - 1440, h / 2 + 917, 258, 105);
  put('hall', w / 2 + 1000, h / 2 - 1020, 258, 105);
  for (const [x, y] of [
    [860, -464],
    [976, -480],
    [1080, -460],
  ]) {
    put('spire', w / 2 + x, h / 2 + y, 88, 64);
  }
  let seed = 1709;
  const roll = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (const [cx, cy, rx, ry] of [
    [-2040, -464, 446, 520],
    [-2096, 388, 352, 204],
    [-1480, 920, 426, 272],
    [-916, -1090, 740, 340],
    [-564, -298, 264, 174],
    [-868, 254, 324, 140],
    [-1280, 54, 258, 144],
    [-286, 250, 134, 137],
    [55, -296, 160, 152],
    [478, 268, 230, 134],
    [940, 446, 382, 150],
    [980, -948, 536, 286],
    [1220, -212, 144, 106],
    [1750, -732, 282, 354],
    [2110, -20, 262, 572],
    [1440, 762, 356, 212],
    [344, 1160, 325, 196],
  ]) {
    for (let i = 0; i < 180; i++) {
      const a = roll() * Math.PI * 2,
        r = Math.sqrt(roll());
      const dx = Math.round((cx + rx * r * Math.cos(a)) / 4) * 4,
        dy = Math.round((cy + ry * r * Math.sin(a)) / 4) * 4;
      const x = w / 2 + dx,
        y = h / 2 + dy;
      if (Math.abs(dx + 912 + dy * 0.35) < 100 && dy > 0 && dy < 510) continue;
      if (iceDistance(dx, dy) < 48 || shelf.edge(x, y).distance < 56) continue;
      if (
        sites.some((p) => Math.hypot(x - p.x, y - p.y) < 110) ||
        gates.some((p) => Math.hypot(x - p.x, y - p.y) < 222)
      )
        continue;
      if (
        objects.some((o) => {
          const u = Math.abs(x - o.x - o.width / 2);
          const v = Math.abs(y - o.y - o.height / 2);
          return o.width > 100
            ? u < o.width / 2 + 86 && v < o.height / 2 + 84
            : Math.hypot(u, v * 1.25) < 108;
        })
      )
        continue;
      const rock = roll() < 0.16;
      put(rock ? 'spire' : 'pine', x, y, rock ? 88 : 60, rock ? 64 : 48);
    }
  }
  return objects;
}
