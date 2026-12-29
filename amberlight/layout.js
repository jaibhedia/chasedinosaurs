// Frostbite Fjord, Amberlight's own map (the 2D Undertow survey is separate).
// Units: x east, z south, 1 unit = 104 px of runner. Sprint is ~6.4 units/s.
//
// Layout rules, checked by match.test.js and the survey script:
// - No cul-de-sacs: every open area has two or more ways out.
// - Main routes at least 6 units wide, side routes 4; meeting areas 12+.
// - High ground is climbed by ramps but can be left anywhere: cliffs only
//   block from below, and a runner can leap off any edge.
// - Obstacles leave gaps of 3+ units so a chase can always slip between them.

export const bounds = { x: 90, z: 60 };

// Clockwise outline of the land, smoothed later. No lobes or long coves.
export const coast = [
  [-86, -40],
  [-80, -51],
  [-62, -57],
  [-36, -55],
  [-10, -58],
  [16, -56],
  [40, -58],
  [62, -56],
  [76, -53],
  [85, -45],
  [87, -34],
  [86, -20],
  [85, -6],
  [88, 14],
  [86, 32],
  [82, 47],
  [72, 55],
  [56, 57],
  [30, 55],
  [6, 58],
  [-18, 56],
  [-42, 58],
  [-64, 55],
  [-78, 50],
  [-86, 38],
  [-87, 24],
  [-85, 6],
  [-88, -14],
  [-87, -28],
];

// Open water: [x, z, radius x, radius z, rotation].
export const lakes = {
  west: [-60, -2, 6, 10, 0.1],
  east: [64, 4, 6.5, 15, -0.05],
  tarn: [-6, -36, 9, 5.5, 0.08],
  svart: [-14, 37, 6, 9, 0],
};

// Crossings. `level` pins the deck to high ground (the ridge road's span);
// otherwise the deck sits on the shore with a low arch, or `high` ramps up.
export const bridges = [
  { lake: 'west', x: -60, z: -3, width: 16, depth: 4.4 },
  { lake: 'east', x: 64, z: -2, width: 17, depth: 4.4 },
  { lake: 'east', x: 64, z: 11, width: 17, depth: 3.6, high: true },
  { lake: 'tarn', x: -6, z: -36, width: 4.2, depth: 15 },
  { lake: 'svart', x: -14, z: 37.5, width: 16, depth: 4.6, level: 'Skarvvegen' },
];

// Solid outcrops with firs on the crown: loops to run round. [x, z, rx, rz, rotation].
export const outcrops = [
  [24, -16, 6, 3.5, 0.3],
  [-36, -4, 5, 3.5, -0.2],
  [26, 17, 5.5, 3.5, -0.4],
  [-30, 17, 5, 3, 0.15],
  [57, 45, 5, 3.5, 0.5],
  [-70, 41, 5, 4, -0.3],
  [40, 9, 3.6, 2.4, -0.3],
  [-47, 19, 3.6, 2.5, 0.4],
  [-12, 23, 3.2, 2.2, 0.1],
  [33, -47, 3.4, 2.3, 0.2],
  [-62, 30, 3, 2.2, -0.5],
];

// Broad swells on top of the rolling ground: [x, z, rx, rz, height].
export const hills = [
  [36, -2, 8, 6, 0.8],
  [-42, 10, 7, 5, 0.7],
  [6, -26, 8, 5, 0.6],
  [72, 32, 9, 6, 0.9],
  [-60, 46, 7, 5, 0.6],
  [42, 47, 9, 4, 0.6],
  [78, -14, 6, 7, 0.7],
  [-78, -6, 5, 8, 0.6],
];

// The Fossil Basin: a level ice bowl round the egg.
export const basin = { x: 0, z: 0, rx: 18, rz: 12 };

// Varðhaug: a round hill topped by a ring-walled fort with four gates and a
// watchtower. Gates face the basin, the harbour, the north shore and the east.
export const fort = {
  name: 'Varðhaug',
  x: 50,
  z: -34,
  top: 3.2,
  flat: 13,
  foot: 23,
  wall: 11.5,
  gates: [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4],
  gateWidth: 6.5,
  tower: 2.2,
};

// Raised ground with a level top. `rise` is above the highest ground beneath
// (or above the parent's top). Edges are cliffs except where a ramp climbs:
// [foot, lip, width], foot on the ground below, lip just inside the edge.
export const plateaus = [
  {
    name: 'Isstigen I',
    rise: 1.7,
    icy: true,
    outline: [
      [-96, -23],
      [-60, -21],
      [-40, -26],
      [-30, -34],
      [-27, -46],
      [-32, -64],
      [-96, -64],
    ],
    ramps: [
      [[-84, -12], [-84, -21.8], 7],
      [[-47, -15.5], [-49.5, -23.8], 6],
      [[-19, -50], [-28.5, -49.5], 6],
      [[-20, -35], [-29.4, -37], 6],
    ],
  },
  {
    name: 'Isstigen II',
    rise: 1.7,
    parent: 'Isstigen I',
    icy: true,
    outline: [
      [-96, -33],
      [-66, -32],
      [-50, -37],
      [-42, -46],
      [-44, -64],
      [-96, -64],
    ],
    ramps: [
      [[-84, -24], [-84, -32.8], 6],
      [[-62, -23.5], [-60, -33], 5.5],
      [[-35, -50], [-42.6, -49], 5.5],
    ],
  },
  {
    name: 'Isstigen III',
    rise: 1.7,
    parent: 'Isstigen II',
    icy: true,
    outline: [
      [-96, -43],
      [-74, -43],
      [-62, -48],
      [-58, -64],
      [-96, -64],
    ],
    ramps: [
      [[-83, -34.5], [-83, -43.8], 6],
      [[-67, -36], [-67, -45], 5],
      [[-50, -51], [-59.4, -52], 5],
    ],
  },
];

// Skarvvegen: a basalt ridge road along the south, ramped at both ends and
// on alternate sides between, spanning Svarttjern on a timber bridge.
export const ridge = {
  name: 'Skarvvegen',
  rise: 3.6,
  width: 10,
  line: [
    [-72, 10],
    [-60, 24],
    [-44, 33],
    [-24, 37],
    [-4, 38],
    [16, 39],
    [32, 35],
    [38, 30],
  ],
  // [distance along the line, side (+1 north, -1 south), width, length, lean]
  ramps: [
    [26, 1, 6, 11, 0.25],
    [44, -1, 6, 10, -0.35],
    [82, 1, 6, 11, 0.3],
    [100, -1, 6, 10, 0.45],
  ],
  endRamp: 12,
};

// Portals link the fort yard and the ridge road. Positive local Z faces out.
export const gates = [
  { x: 50, z: -27, yaw: 0, scale: 0.5 },
  { x: -50, z: 30.2, yaw: 1.06, scale: 0.5 },
];

// Carved horns framing the basin's north rim.
export const horns = { x: 0, z: -15.5, half: 2.2 };

// Longhalls: [x, z, facing yaw].
export const halls = [
  [79, 25, -Math.PI / 2],
  [-22, -24, 0],
];

// Isklyfta: a field of glacier ice split by narrow crevices that branch and
// rejoin. Blocks are the cells of a stretched Voronoi pattern shrunk apart,
// so every crevice is 2 to 3 units wide and none ends blind.
export const crevasses = {
  name: 'Isklyfta',
  x: 17,
  z: -40,
  rx: 14,
  rz: 14.5,
  spacing: 5.4,
  stretch: 1.8,
  angle: 0.55,
  half: [0.95, 1.4],
  height: [1.7, 2.6],
  seed: 31,
};

// Pine stands: [x, z, rx, rz, spacing]. Trunks keep at least `spacing` apart.
export const stands = [
  [62, 36, 9, 10, 2.7],
  [80, 44, 5, 7, 2.8],
  [74, -36, 6, 7, 2.7],
  [-80, 26, 5, 12, 2.8],
  [-22, -50, 6, 5, 2.8],
  [-48, 50, 8, 4, 3],
  [10, 50, 10, 3, 3.2],
  [82, 0, 4, 9, 2.8],
  [-44, -7, 5, 4, 2.8],
  [30, 3, 5, 4, 2.8],
  [-21, 26, 6, 4, 2.8],
  [40, 22, 6, 5, 2.7],
  [-66, 20, 5, 5, 2.8],
  [62, -50, 6, 3, 2.9],
  [-78, -4, 4, 7, 2.8],
  [36, -42, 5, 5, 2.8],
  [64, -20, 5, 4, 2.8],
  [-6, 20, 4, 3, 3],
  [52, 28, 4, 4, 2.8],
  [-58, 10, 5, 3, 2.9],
];

// Ice: frozen streams lying in shallow valleys. Each point is [x, z, half-width];
// the line is smoothed into curves and its banks wander.
export const iceLanes = [
  [
    [-18, 2, 2.88],
    [-27, 6, 2.4],
    [-36, 6.5, 2.08],
    [-45, 2, 2.56],
    [-52, -3, 3.04],
  ],
  [
    [-12, -8, 2.72],
    [-20, -13, 2.08],
    [-30, -15, 1.76],
    [-40, -17, 2.4],
    [-48, -16, 2.88],
  ],
  [
    [18, -2, 2.88],
    [26, -5, 2.08],
    [34, -7, 1.92],
    [44, -6, 2.56],
    [56, -2, 2.88],
  ],
  [
    [-2, -12, 2.56],
    [1, -19, 1.92],
    [-3, -25, 2.08],
    [-5, -30, 2.72],
  ],
  [
    [6, 12, 2.56],
    [9, 18, 1.92],
    [7, 24, 2.08],
    [2, 30, 2.4],
  ],
  [
    [-64, 50, 2.4],
    [-50, 51, 1.92],
    [-34, 50, 2.56],
    [-18, 51, 2.08],
    [0, 50, 2.4],
    [16, 51, 1.92],
    [30, 48, 2.4],
    [46, 42, 2.72],
  ],
  [
    [70, 21, 2.24],
    [70, 30, 1.92],
    [69, 38, 2.24],
    [70, 49, 2.56],
  ],
  [
    [70, -12, 2.4],
    [78, -20, 1.92],
    [80, -30, 2.08],
    [76, -44, 2.4],
  ],
];

// Trodden paths in the snow between landmarks: [x, z] points, smoothed.
export const trails = [
  [
    [14, -8],
    [22, -11],
    [30, -18],
    [36, -22],
    [41.5, -25.5],
  ],
  [
    [-16, 9],
    [-27, 10],
    [-38, 11],
    [-50, 11],
  ],
  [
    [-9, -10],
    [-16, -20],
    [-14, -30],
    [-8, -28.5],
  ],
  [
    [52, -2],
    [48, 6],
    [46, 16],
    [48, 22],
  ],
  [
    [72, 0],
    [78, 6],
    [78, 16],
    [77, 22],
  ],
  [
    [-68, -3],
    [-74, -6],
    [-82, -10],
    [-84, -13],
  ],
  [
    [-44, -14],
    [-47, -15.5],
  ],
  [
    [58.5, -26.5],
    [66, -20],
    [70, -12],
  ],
  [
    [-6, -44],
    [-12, -50],
    [-19, -50],
  ],
];

// Buildings: [kind, x, z, yaw]. Huts are fishing and drying huts; the
// harbour hamlet sits round the longhall with lanes four or more wide.
export const huts = [
  [83, 17, -2.0],
  [74.5, 16, -2.5],
  [84.5, 31, -1.2],
  [75, 33, -0.7],
  [-12, -43, 0.3],
  [-51, -11, 2.5],
  [-27, 30, 0],
];

// A ring of standing stones out on the open snow north of the basin.
export const stones = { x: 37, z: -15, r: 4.8, count: 7 };

// Pickup sites, in planPlains lane order: centre 4, middle 4, outer 6, extra 2.
export const pickupSites = [
  [-10, 0],
  [10, 0],
  [0, -9],
  [0, 9],
  [50, -30],
  [-52, -29],
  [-30, 35.5],
  [78, 8],
  [-74, -50],
  [70, 30],
  [-6, -47],
  [6, 49],
  [-80, 14],
  [44, -8],
  [-34, -10],
  [36, 26],
];

// Spawns and Mort's escape targets, spread over every region.
export const spawns = [
  [-5.9, 15.3, 0.37],
  [13.9, -3.1, -1.88],
];
export const hideouts = [
  [-20, -2],
  [20, 4],
  [0, -24],
  [-2, 24],
  [44, -10],
  [50, -30],
  [76, 8],
  [70, 30],
  [30, 48],
  [-30, 48],
  [-30, 35.5],
  [-70, 0],
  [-52, -28],
  [-40, -48],
  [80, -30],
];
