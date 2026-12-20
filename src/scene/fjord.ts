import type { GameObject } from './gameObject';

// Clockwise: Clearing uses inward normals for the camera and bot targets.
export function fjordCoast(w: number, h: number) {
  return [
    [
      [-2320, -480],
      [-2050, -930],
      [-1480, -1250],
      [-480, -1280],
      [0, -950],
      [700, -1240],
      [1590, -1200],
      [2170, -800],
      [2320, -390],
      [2320, 480],
      [2050, 930],
      [1480, 1250],
      [480, 1280],
      [0, 950],
      [-700, 1240],
      [-1590, 1200],
      [-2170, 800],
      [-2320, 390],
    ].map(([x, y]) => ({ x: w / 2 + x, y: h / 2 + y })),
  ];
}

// Two intersecting circuits. Negative inside the ice. Coordinates relative
// to the egg so physics, ground pixels and the minimap agree at every zoom.
export function iceDistance(x: number, y: number) {
  const u = (Math.abs(x) - 915) / 1.18;
  return Math.abs(Math.sqrt(u * u + y * y) - 770) - 182 + 12 * Math.sin(x / 65 + y / 49);
}

export function spires(w: number, h: number): GameObject[] {
  const rocks: GameObject[] = [];
  for (const side of [-1, 1]) {
    for (const [dx, dy, width, height] of [
      [395, 345, 128, 84],
      [460, -365, 112, 80],
      [1120, -230, 176, 112],
      [1250, 260, 144, 88],
      [1550, -80, 100, 72],
      [165, 760, 136, 88],
      [1720, 680, 148, 96],
      [1860, -590, 132, 84],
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
  return rocks;
}
