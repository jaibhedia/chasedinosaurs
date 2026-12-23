import { fjordGate, landmarks, pickupLanes } from '../../server/src/plains';
import { Clearing } from './clearing';
import type { GameObject } from './gameObject';

// All surveys are in world units relative to the egg.
function roundBank(points: number[][]) {
  for (let i = 0; i < 2; i++)
    points = points.flatMap(([x, y], j) => {
      const [u, v] = points[(j + 1) % points.length];
      return [0.2, 0.8].map((k) => [x + k * (u - x), y + k * (v - y)]);
    });
  return points;
}
// The gaps in the two sounds are solid timber crossings. The shoreline
// continues underneath the decks; both the bake and the ice probe use these spans.
export const crossings = [
  { x: -1760, y: -38, width: 208, height: 392 },
  { x: 1060, y: 552, width: 568, height: 192 },
];
const [west, east] = crossings;
const westLip = west.x - west.width / 2;
const westHead = west.x + west.width / 2;
const eastLip = east.y + east.height / 2;
const eastHead = east.y - east.height / 2;

export function fjordWater(w: number, h: number) {
  return [
    roundBank([
      [-2480, -385],
      [-2370, -744],
      [-1900, -903],
      [-1500, -843],
      [-1170, -1100],
      [-1280, -1350],
      [-730, -1530],
      [-68, -1370],
      [270, -1120],
      [654, -1220],
      [950, -1110],
      [1130, -833],
      [1480, -891],
      [1800, -1300],
      [2270, -1170],
      [2330, -846],
      [1900, -651],
      [1730, -534],
      [2350, -498],
      [2510, -94],
      [2210, 238],
      [2230, 606],
      [1740, 943],
      [1370, 845],
      [1255, eastLip],
      [885, eastLip],
      [934, 820],
      [1240, 1150],
      [800, 1450],
      [182, 1440],
      [-196, 1150],
      [-328, 788],
      [-570, 706],
      [-995, 1090],
      [-1540, 1240],
      [-1910, 864],
      [-1780, 669],
      [-2320, 651],
      [-2420, 230],
      [-2110, 98],
      [westLip, 82],
      [westLip, -154],
      [-2160, -125],
    ]),
    roundBank([
      [735, -100],
      [820, 199],
      [902, eastHead],
      [1230, eastHead],
      [1320, 165],
      [1150, -60],
      [940, -190],
    ]),
    roundBank([
      [westHead, -156],
      [westHead, 92],
      [-1210, 102],
      [-920, -61],
      [-786, -340],
      [-1040, -295],
      [-1250, -167],
    ]),
  ].map((path) => path.map(([x, y]) => ({ x: w / 2 + x, y: h / 2 + y })));
}

// Counterclockwise cutouts, like the inlets. Each ridge is one continuous
// solid shelf. The bake exposes its south face and plants trees on its crown.
export function fjordRidges(w: number, h: number) {
  return [
    [
      [-751, -220],
      [-612, -55],
      [-439, -115],
      [-311, -189],
      [-156, -236],
      [-99, -436],
      [-369, -496],
      [-495, -350],
    ],
    [
      [205, 463],
      [415, 499],
      [466, 335],
      [721, 248],
      [677, 92],
      [522, 130],
      [414, 230],
      [282, 287],
    ],
    [
      [-1742, -548],
      [-1565, -372],
      [-1258, -453],
      [-947, -658],
      [-1012, -814],
      [-1324, -690],
    ],
    [
      [-1258, 532],
      [-1010, 755],
      [-796, 643],
      [-844, 382],
      [-978, 281],
      [-1172, 334],
    ],
    [
      [-42, -853],
      [61, -650],
      [327, -622],
      [520, -755],
      [266, -901],
    ],
    [
      [1410, 205],
      [1610, 423],
      [1924, 33],
      [1853, -117],
      [1554, 30],
    ],
    [
      [-6, 729],
      [124, 1037],
      [324, 896],
      [570, 743],
      [330, 624],
      [164, 682],
    ],
  ].map((path) => roundBank(path).map(([x, y]) => ({ x: w / 2 + x, y: h / 2 + y })));
}

export function fjordCoast(w: number, h: number) {
  return [...fjordWater(w, h), ...fjordRidges(w, h)];
}

// These firs grow on top of the solid shelves. They occlude runners behind
// the ridge, but never add a second, invisible obstacle at its foot.
export const ridgeFirs = [
  [-639, -203],
  [-550, -162],
  [-431, -229],
  [-350, -368],
  [-286, -281],
  [-195, -326],
  [259, 390],
  [349, 371],
  [438, 294],
  [557, 220],
  [643, 191],
  [-1588, -533],
  [-1468, -521],
  [-1399, -583],
  [-1290, -566],
  [-1175, -695],
  [-1096, -679],
  [-1175, 472],
  [-1059, 438],
  [-996, 581],
  [-932, 502],
  [-887, 442],
  [69, -786],
  [174, -729],
  [260, -804],
  [361, -742],
  [1539, 201],
  [1632, 227],
  [1740, 84],
  [1810, 42],
  [96, 786],
  [158, 889],
  [242, 751],
  [323, 803],
  [411, 742],
];

const hornPass = { x: 359, y: -181, halfSpan: 92 };

// Swept channels, not laps. Third coordinate is half-width. A skater can
// carry momentum from the western beach to the high eastern pass; the other
// branches leave and rejoin it at different angles for interceptions.
const courses = [
  [
    [-2160, 403, 163],
    [-1690, 536, 151],
    [-1380, 488, 125],
    [-1150, 203, 104],
    [-847, 166, 123],
    [-449, 151, 180],
    [47, 0, 208],
    [529, -87, 136],
    [797, -362, 139],
    [1180, -578, 151],
    [1566, -663, 118],
    [1915, -993, 150],
  ],
  [
    [-2190, -390, 188],
    [-1920, -535, 143],
    [-1720, -710, 123],
    [-1445, -763, 104],
    [-888, -980, 158],
    [-469, -962, 154],
    [-181, -753, 137],
    [18, -470, 111],
    [31, -148, 151],
  ],
  [
    [-522, -1025, 110],
    [-94, -1124, 113],
    [371, -1002, 102],
    [719, -898, 149],
    [760, -540, 108],
    [817, -293, 108],
  ],
  [
    [-1560, -256, 94],
    [-1172, -353, 93],
    [-880, -515, 108],
    [-476, -635, 97],
    [-167, -595, 101],
  ],
  [
    [-1235, 850, 133],
    [-862, 852, 115],
    [-614, 591, 120],
    [-473, 248, 156],
  ],
  [
    [-129, 149, 157],
    [-254, 463, 157],
    [-58, 586, 106],
    [339, 517, 87],
    [731, 492, 114],
    [729, 799, 138],
    [475, 1167, 155],
    [85, 1191, 117],
  ],
  [
    [1456, -544, 99],
    [1778, -310, 111],
    [2106, -233, 143],
    [2145, 143, 122],
    [1975, 378, 127],
    [1585, 637, 151],
    [1333, 546, 104],
  ],
].flatMap((points) =>
  points.slice(1).map(([x, y, width], i) => {
    const [u, v, start] = points[i];
    const dx = x - u,
      dy = y - v;
    return {
      u,
      v,
      dx,
      dy,
      start,
      delta: width - start,
      inv: 1 / (dx * dx + dy * dy),
      left: Math.min(x, u) - 290,
      right: Math.max(x, u) + 290,
      top: Math.min(y, v) - 290,
      bottom: Math.max(y, v) + 290,
    };
  }),
);

export function iceDistance(x: number, y: number) {
  let distance = Math.hypot(x * 0.39, y + x * 0.09) - 305;
  for (const s of courses) {
    if (x < s.left || x > s.right || y < s.top || y > s.bottom) continue;
    const t = Math.min(1, Math.max(0, ((x - s.u) * s.dx + (y - s.v) * s.dy) * s.inv));
    const d = Math.hypot(x - s.u - t * s.dx, y - s.v - t * s.dy) - s.start - s.delta * t;
    distance = Math.min(distance, d) - Math.max(0, 58 - Math.abs(distance - d)) ** 2 / 232;
  }
  for (const bridge of crossings) {
    if (Math.abs(x - bridge.x) <= bridge.width / 2 && Math.abs(y - bridge.y) <= bridge.height / 2) return 64;
  }
  const shelf = 206 - Math.hypot(Math.abs(x) - fjordGate.x, (y - Math.sign(x) * fjordGate.y) * 1.6);
  // Extend the snow behind the horns into the rune field, keeping a clean
  // braking line rather than a sliver of ice across the back of the pass.
  const pass = 96 - Math.hypot((x - hornPass.x) * 0.45, (y - hornPass.y + 63) * 0.74);
  return Math.max(shelf, pass, distance) + 8 * Math.sin(x / 65 + y / 48) + 4 * Math.sin(x / 35 - y / 46);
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
    put('horn', w / 2 + hornPass.x + sign * hornPass.halfSpan, h / 2 + hornPass.y, 54, 54);
  }
  put('hall', w / 2 - 849, h / 2 - 1264, 258, 105);
  put('hall', w / 2 + 885, h / 2 + 1155, 258, 105);
  for (const [x, y] of [
    [208, -499],
    [358, -471],
    [498, -412],
  ]) {
    put('spire', w / 2 + x, h / 2 + y, 88, 64);
  }
  let seed = 1709;
  const roll = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (const [cx, cy, rx, ry] of [
    [-2120, -730, 425, 182],
    [-2180, 201, 244, 116],
    [-1445, 1040, 398, 229],
    [-885, -1320, 714, 165],
    [-295, -530, 155, 111],
    [-447, 572, 190, 110],
    [751, -1056, 341, 228],
    [1093, -801, 146, 223],
    [1625, -126, 250, 98],
    [2051, -932, 277, 260],
    [2223, -56, 188, 488],
    [1712, 778, 336, 115],
    [763, 1259, 304, 160],
    [-87, 1012, 110, 210],
  ]) {
    for (let i = 0; i < 180; i++) {
      const a = roll() * Math.PI * 2,
        r = Math.sqrt(roll());
      const dx = Math.round((cx + rx * r * Math.cos(a)) / 4) * 4,
        dy = Math.round((cy + ry * r * Math.sin(a)) / 4) * 4;
      const x = w / 2 + dx,
        y = h / 2 + dy;
      if (
        crossings.some((b) => Math.abs(dx - b.x) < b.width / 2 + 90 && Math.abs(dy - b.y) < b.height / 2 + 90)
      )
        continue;
      if (iceDistance(dx, dy) < 48 || shelf.edge(x, y).distance < 56) continue;
      if (
        sites.some((p) => Math.hypot(x - p.x, y - p.y) < 110) ||
        gates.some(
          (p) => Math.hypot(x - p.x, y - p.y) < 222 || (Math.abs(x - p.x) < 184 && y > p.y && y < p.y + 370),
        )
      )
        continue;
      if (
        objects.some((o) => {
          const u = Math.abs(x - o.x - o.width / 2);
          const v = Math.abs(y - o.y - o.height / 2);
          if (o.id.startsWith('hall-') && u < 175 && y > o.y && v < 275) return true;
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
