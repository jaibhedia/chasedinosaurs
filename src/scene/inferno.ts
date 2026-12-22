import type { GameObject } from './gameObject';
import { landmarks, ONLINE_SIZE } from '../../server/src/plains';

const cx = ONLINE_SIZE.w / 2,
  cy = ONLINE_SIZE.h / 2;
const point = (x: number, y: number) => ({ x: cx + x, y: cy + y });

const spillway = 1216;
export const keepCoast = [
  [
    // West furnace, narrow link to the high road, then the crown.
    [-2384, -368],
    [-2216, -536],
    [-1816, -536],
    [-1648, -368],
    [-1648, -144],
    [-1344, -144],
    [-1344, -584],
    [-1552, -584],
    [-1552, -874],
    [-1408, -1018],
    [-1016, -1018],
    [-1016, -1216],
    [-504, -1216],
    [-336, -1384],
    [336, -1384],
    [504, -1216],
    [1016, -1216],
    [1016, -968],
    [1376, -968],
    [1536, -1128],
    // The east vault overlooks the slag pit. Two exits, one to each bridge.
    [2016, -1128],
    [2296, -848],
    [2296, -596],
    [2224, -524],
    [2224, -168],
    [2384, -8],
    [2384, 384],
    [2184, 584],
    [1792, 584],
    [1624, 416],
    [1624, 160],
    [1344, 160],
    [1344, 584],
    [1552, 584],
    [1552, 874],
    [1408, 1018],
    [1016, 1018],
    [1016, spillway],
    [504, spillway],
    [336, 1384],
    [-336, 1384],
    [-504, spillway],
    [-1016, spillway],
    [-1016, 968],
    [-1376, 968],
    [-1536, 1128],
    [-2016, 1128],
    [-2296, 848],
    [-2296, 596],
    [-2224, 524],
    [-2224, 168],
    [-2384, 8],
  ].map(([x, y]) => point(x, y)),
  ...[-1, 1].map((s) =>
    [
      [1256, -256],
      [1360, -152],
      [1704, -152],
      [1808, -256],
      [1808, -420],
      [1704, -524],
      [1360, -524],
      [1256, -420],
    ].map(([x, y]) => point(s * x, s * y)),
  ),
];

export const bridges = [-800, 0, 800];
export const riverX = (y: number) => 630 - 175 * Math.sin(Math.abs(y) / 270) + 18 * Math.sin(y / 43);
export const falls = [-1, 1].map((s) => point(s * riverX(spillway), spillway));
export const bank = (x: number, y: number) => Math.abs(Math.abs(x - cx) - riverX(y - cy)) - 91;
// The center decks split from the middle. Match time drives both the
// exposed strip of lava and how far the two halves have slid back.
export function deckGap(t: number) {
  const phase = t % 12000;
  return Math.max(0, Math.min(1, (phase - 6000) / 800, (12000 - phase) / 800)) * 216;
}
export const onBridge = (y: number) => bridges.some((row) => Math.abs(y - cy - row) < 90);
export const crossings = [-1, 1].flatMap((side) => [-410, 410].map((y) => point(side * riverX(y), y)));
export const vents = [-1, 1].flatMap((side) => [
  point(side * 260, side * 205),
  point(side * 1010, -side * 466),
  point(side * 1500, 0),
  point(side * 180, -side * 950),
]);
// Everything runs off elapsed match time, including on reconnect.
export function crust(t: number) {
  const phase = t % 12000;
  return phase < 6000 ? 'hot' : phase < 10500 ? 'cool' : 'breaking';
}
export function molten(x: number, y: number, t: number) {
  if (bank(x, y) > 0) return false;
  if (onBridge(y)) return Math.abs(y - cy) < 90 && Math.abs(Math.abs(x - cx) - riverX(0)) < deckGap(t);
  return Math.abs(Math.abs(y - cy) - 410) > 88 || crust(t) === 'hot';
}
export function ventPhase(t: number, i: number) {
  const age = (t + (i % 4) * 2400) % 9600;
  return age < 7000 ? 'idle' : age < 8800 ? 'warning' : 'eruption';
}

export function keepRuins(): GameObject[] {
  const rocks: GameObject[] = [];
  function add(kind: string, x: number, y: number, width: number, height: number) {
    rocks.push({
      id: `${kind}-${rocks.length}`,
      type: 'furniture',
      color: '#322337',
      ...point(x - width / 2, y - height / 2),
      width,
      height,
    });
  }
  for (const s of [-1, 1]) {
    add('idol', s * 260, -s * 324, 116, 88);
    add('idol', s * 1840, s * 332, 116, 88);
    // Offset gatehouses, forge aisles and hooked outer galleries.
    add('bastion', s * 128, s * 600, 352, 112);
    add('bastion', s * 1040, s * 596, 384, 112);
    add('bastion', s * 984, -s * 176, 352, 96);
    add('bastion', s * 1224, -s * 916, 304, 96);
    add('bastion', s * 1168, s * 232, 112, 304);
    add('bastion', s * 2016, s * 80, 320, 112);
    add('bastion', s * 16, -s * 1248, 352, 112);
    add('pillar', s * 896, s * 220, 80, 84);
    add('pillar', s * 1288, -s * 648, 80, 84);
    add('pillar', s * 1984, -s * 128, 80, 84);
    add('pillar', s * 296, s * 1060, 80, 84);
  }
  for (const p of landmarks(cx * 2, cy * 2, 'inferno').portals)
    for (const side of [-1, 1]) add('jamb', p.x - cx + side * 104, p.y - cy, 72, 64);
  return rocks;
}
