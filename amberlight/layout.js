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
  [15, -43, 4.5, 3, 0.2],
  [66, 44, 5, 3.5, 0.5],
  [-70, 41, 5, 4, -0.3],
];

// Gentle rolling ground away from the basin: [x, z, rx, rz, height].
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
export const basin = { x: 0, z: 0, rx: 20, rz: 13 };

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

// Pine stands: [x, z, rx, rz, spacing]. Trunks keep at least `spacing` apart.
export const stands = [
  [68, 40, 15, 11, 3.4],
  [74, -36, 6, 7, 3.6],
  [-80, 26, 5, 12, 3.6],
  [-22, -50, 6, 5, 3.4],
  [32, -50, 7, 4, 3.6],
  [-48, 50, 8, 4, 3.8],
  [10, 50, 10, 3, 4],
  [80, 2, 4, 10, 3.6],
];

// Ice: glide lanes as polylines with a half-width.
export const iceLanes = [
  [
    [-18, 2],
    [-36, 6],
    [-52, -3],
  ],
  [
    [-12, -8],
    [-30, -15],
    [-46, -18],
  ],
  [
    [18, -2],
    [36, -6],
    [56, -2],
  ],
  [
    [-2, -12],
    [-4, -28],
  ],
  [
    [6, 12],
    [10, 24],
    [4, 30],
  ],
  [
    [-64, 50],
    [-32, 50],
    [0, 50],
    [28, 49],
    [48, 42],
  ],
  [
    [72, 18],
    [78, 32],
    [70, 50],
  ],
  [
    [70, -12],
    [80, -24],
    [76, -46],
  ],
].map((line) => ({ line, half: 3.2 }));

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
  [16, -32],
  [80, -30],
];
