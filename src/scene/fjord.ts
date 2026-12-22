import type { GameObject } from './gameObject';

// Clockwise: Clearing uses inward normals for the camera and bot targets.
export function fjordCoast(w: number, h: number) {
  return [
    [
      [-2336, -520],
      [-2020, -820],
      [-1650, -820],
      [-1490, -1120],
      [-1160, -1360],
      [-512, -1360],
      [-300, -1152],
      [-300, -736],
      [-104, -508],
      [120, -550],
      [480, -1000],
      [1180, -1080],
      [1640, -880],
      [1792, -690],
      [2180, -690],
      [2320, -520],
      [2320, 520],
      [2016, 620],
      [1830, 560],
      [1540, 940],
      [1120, 1130],
      [860, 1130],
      [670, 1380],
      [380, 1380],
      [210, 1200],
      [210, 680],
      [0, 520],
      [-420, 914],
      [-1112, 1080],
      [-1540, 920],
      [-1880, 572],
      [-2250, 560],
      [-2336, 416],
    ].map(([x, y]) => ({ x: w / 2 + x, y: h / 2 + y })),
  ];
}

// Two intersecting circuits. Negative inside the ice. Coordinates relative
// to the egg so physics, ground pixels and the minimap agree at every zoom.
export function iceDistance(x: number, y: number) {
  const u = (Math.abs(x) - 915) / 1.18;
  const circuit = Math.abs(Math.sqrt(u * u + y * y) - 770) - 164 + 12 * Math.sin(x / 65 + y / 49);
  // A straight run through the west woods and a diagonal return in the east.
  const chute = Math.max(Math.abs(y + 18 + 20 * Math.sin(x / 171)) - 87, Math.abs(x + 930) - 770);
  const slalom = Math.max(
    Math.abs(y - (x - 910) * 0.47 + 40 * Math.sin(x / 169)) - 98,
    Math.abs(x - 910) - 880,
  );
  return Math.min(circuit, chute, slalom);
}

// Snowbound woods form the inside banks of the racing lines. Leave gaps
// between stands for slower, high-grip cuts from one bend to another.
export function groves(w: number, h: number): GameObject[] {
  return [
    [-1392, -372, 4, 2],
    [-864, -344, 4, 2],
    [-384, -304, 2, 2],
    [-1472, 160, 3, 2],
    [-1072, 172, 5, 2],
    [-444, 152, 2, 3],
    [-1136, -1280, 6, 2],
    [-2192, -152, 2, 3],
    [328, -508, 3, 2],
    [824, -488, 4, 3],
    [1300, -360, 3, 4],
    [364, 84, 3, 2],
    [824, 228, 3, 3],
    [1192, 396, 2, 2],
    [2056, -140, 2, 3],
    [856, 896, 3, 2],
    [-1324, -564, 2, 2],
    [-968, 364, 2, 2],
    [1016, -584, 2, 1],
    [1396, -456, 2, 1],
    [408, 276, 1, 2],
    [300, 992, 1, 2],
    [-1840, -724, 2, 1],
    [1740, -636, 2, 1],
    [-2232, 168, 2, 1],
  ].map(([dx, dy, cols, rows], i) => ({
    id: `woods-${i}`,
    type: 'furniture',
    color: '#195065',
    x: w / 2 + dx,
    y: h / 2 + dy,
    width: cols * 96,
    height: rows * 96,
  }));
}

export function spires(w: number, h: number): GameObject[] {
  const rocks: GameObject[] = [];
  for (const side of [-1, 1]) {
    for (const [dx, dy, width, height] of [
      [150, 408, 100, 72],
      [1670, 660, 124, 80],
      [1500, -724, 128, 84],
      [2160, -465, 112, 80],
    ]) {
      rocks.push({
        id: `spire-${rocks.length}`,
        type: 'furniture',
        color: '#4853a0',
        x: w / 2 + side * dx - width / 2,
        y: h / 2 + side * dy - height / 2,
        width,
        height,
      });
    }
  }
  return rocks.concat(groves(w, h));
}
