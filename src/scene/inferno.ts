import type { GameObject } from './gameObject';
import { ONLINE_SIZE } from '../../server/src/plains';

const cx = ONLINE_SIZE.w / 2,
  cy = ONLINE_SIZE.h / 2;
const point = (x: number, y: number) => ({ x: cx + x, y: cy + y });

export const keepCoast = [
  [
    [-2250, -640],
    [-1920, -640],
    [-1920, -1030],
    [-1270, -1030],
    [-1110, -1240],
    [-300, -1240],
    [-300, -1390],
    [300, -1390],
    [300, -1240],
    [1110, -1240],
    [1270, -1030],
    [1920, -1030],
    [1920, -640],
    [2250, -640],
    [2250, 640],
    [1920, 640],
    [1920, 1030],
    [1270, 1030],
    [1110, 1240],
    [300, 1240],
    [300, 1390],
    [-300, 1390],
    [-300, 1240],
    [-1110, 1240],
    [-1270, 1030],
    [-1920, 1030],
    [-1920, 640],
    [-2250, 640],
  ].map(([x, y]) => point(x, y)),
];

export const bridges = [-800, 0, 800];
export const riverX = (y: number) => 630 - 175 * Math.sin(Math.abs(y) / 270) + 18 * Math.sin(y / 43);
export const bank = (x: number, y: number) => Math.abs(Math.abs(x - cx) - riverX(y - cy)) - 91;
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
  if (onBridge(y) || bank(x, y) > 0) return false;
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
    add('idol', s * 1410, s * 470, 116, 88);
    add('idol', s * 1680, -s * 740, 116, 88);
    add('wall', s * 120, s * 650, 240, 72);
    add('wall', s * 940, s * 620, 208, 80);
    add('wall', s * 1190, -s * 160, 84, 260);
    add('wall', s * 1530, -s * 405, 276, 76);
    add('wall', s * 1780, s * 300, 84, 224);
    add('wall', s * 1020, -s * 920, 196, 80);
    add('wall', s * 1570, s * 835, 256, 76);
    add('pillar', s * 945, s * 180, 80, 84);
    add('pillar', s * 1290, -s * 660, 80, 84);
    add('pillar', s * 1920, -s * 100, 80, 84);
    add('pillar', s * 270, s * 1100, 80, 84);
  }
  return rocks;
}
