import type { GameObject } from './gameObject';
import { ONLINE_SIZE } from '../../server/src/plains';

const cx = ONLINE_SIZE.w / 2,
  cy = ONLINE_SIZE.h / 2;
const point = (x: number, y: number) => ({ x: cx + x, y: cy + y });

export const keepCoast = [
  [
    [-2304, -576],
    [-1792, -576],
    [-1792, -320],
    [-1536, -320],
    [-1536, -1024],
    [-1024, -1024],
    [-1024, -1216],
    [-576, -1216],
    [-576, -1408],
    [576, -1408],
    [576, -1216],
    [1024, -1216],
    [1024, -1024],
    [2304, -1024],
    [2304, -768],
    [2176, -768],
    [2176, -320],
    [2304, -320],
    [2304, 576],
    [1792, 576],
    [1792, 320],
    [1536, 320],
    [1536, 1024],
    [1024, 1024],
    [1024, 1216],
    [576, 1216],
    [576, 1408],
    [-576, 1408],
    [-576, 1216],
    [-1024, 1216],
    [-1024, 1024],
    [-2304, 1024],
    [-2304, 768],
    [-2176, 768],
    [-2176, 320],
    [-2304, 320],
  ].map(([x, y]) => point(x, y)),
];

export const bridges = [-800, 0, 800];
export const riverX = (y: number) => 630 - 175 * Math.sin(Math.abs(y) / 270) + 18 * Math.sin(y / 43);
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
  point(side * 1010, -side * 345),
  point(side * 1600, side * 150),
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
    add('idol', s * 305, -s * 310, 116, 88);
    add('idol', s * 1410, s * 492, 116, 88);
    add('idol', s * 1856, -s * 830, 116, 88);
    // Offset gatehouses, forge aisles and hooked outer galleries.
    add('bastion', s * 128, s * 624, 384, 160);
    add('bastion', s * 944, s * 606, 352, 160);
    add('bastion', s * 1224, -s * 152, 160, 544);
    add('bastion', s * 1504, -s * 504, 704, 160);
    add('bastion', s * 1760, s * 136, 160, 384);
    add('bastion', s * 1056, -s * 912, 448, 160);
    add('bastion', s * 1408, s * 864, 224, 320);
    add('bastion', s * 32, -s * 1232, 416, 160);
    add('pillar', s * 945, s * 180, 80, 84);
    add('pillar', s * 1480, -s * 738, 80, 84);
    add('pillar', s * 1920, -s * 100, 80, 84);
    add('pillar', s * 270, s * 1100, 80, 84);
  }
  return rocks;
}
