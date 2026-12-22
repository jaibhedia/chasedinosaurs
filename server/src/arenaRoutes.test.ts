import { test } from 'node:test';
import assert from 'node:assert/strict';
import { landmarks, ONLINE_SIZE, pickupLanes } from './plains';
import { Clearing } from '../../src/scene/clearing';
import { ruinsBanks } from '../../src/scene/ruins';
import { keepCoast, keepRuins, molten } from '../../src/scene/inferno';
import { fjordCoast, spires } from '../../src/scene/fjord';

const { w, h } = ONLINE_SIZE;
for (const [map, t] of [
  ['fjord', 0],
  ['inferno', 0],
  ['inferno', 8000],
] as const) {
  test(`${map}: both portals and all pickup lanes have a dry route at ${t}ms`, () => {
    const ice = map === 'fjord';
    const shelf = new Clearing(w, h, ice ? fjordCoast(w, h) : keepCoast);
    const obstacles = ruinsBanks(shelf.forest).concat(ice ? spires(w, h) : keepRuins());
    const visited = new Set<number>();
    const queue = [[w / 2, h / 2]];
    const key = (x: number, y: number) => y * w + x;
    for (const [x, y] of queue) {
      if (visited.has(key(x, y))) continue;
      if (!ice && molten(x, y + 22, t)) continue;
      if (
        obstacles.some(
          (o) => x > o.x - 16 && x < o.x + o.width + 16 && y > o.y - 16 && y < o.y + o.height + 16,
        )
      )
        continue;
      visited.add(key(x, y));
      queue.push([x - 32, y], [x + 32, y], [x, y - 32], [x, y + 32]);
    }
    for (const p of [...landmarks(w, h).portals, ...pickupLanes(w, h).flat()]) {
      assert.ok(visited.has(key(Math.round(p.x / 32) * 32, Math.round(p.y / 32) * 32)), JSON.stringify(p));
    }
  });
}
