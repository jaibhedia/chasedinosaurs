import { test } from 'node:test';
import assert from 'node:assert/strict';
import { landmarks, ONLINE_SIZE, pickupLanes } from './plains';
import { Clearing } from '../../src/scene/clearing';
import { ruinsBanks } from '../../src/scene/ruins';
import { keepCoast, keepRuins, molten } from '../../src/scene/inferno';
import { crossings, fjordCoast, ridgeFirs, spires } from '../../src/scene/fjord';
import { readFileSync } from 'node:fs';

const { w, h } = ONLINE_SIZE;
for (const map of ['fjord', 'inferno'] as const) {
  test(`${map}: solid scenery and portal entrances match the baked artwork`, () => {
    const file = new URL(`../../src/scene/${map}Frames.json`, import.meta.url);
    const frames: number[][] = JSON.parse(readFileSync(file, 'utf8'));
    const anchors = frames.map(([, , , , x, y]) => `${x},${y}`).sort();
    const objects = map === 'fjord' ? spires(w, h) : keepRuins();
    const expected = objects
      .filter((o) => !o.id.startsWith('jamb-'))
      .map((o) => `${o.x + o.width / 2},${o.y + o.height / 2}`);
    if (map === 'fjord') {
      for (const [x, y] of ridgeFirs) expected.push(`${w / 2 + x},${h / 2 + y}`);
    }
    // Each gate is one sprite spanning two solid posts with an open entrance.
    for (const gate of landmarks(w, h, map).portals) {
      expected.push(`${gate.x},${gate.y}`);
      const posts = objects
        .filter((o) => o.id.startsWith('jamb-') && o.y + o.height / 2 === gate.y)
        .sort((a, b) => a.x - b.x);
      assert.equal(posts.length, 2);
      assert.ok(posts[0].x + posts[0].width <= gate.x - 42 && posts[1].x >= gate.x + 42);
    }
    const bake = map === 'fjord' ? 'bake_undertow' : 'bake_fire_ice';
    assert.deepEqual(anchors, expected.sort(), `Rebake with scripts/${bake}.py`);
  });
}

for (const [map, t, detour] of [
  ['fjord', 0],
  ['fjord', 0, true],
  ['inferno', 0],
  ['inferno', 8000],
] as const) {
  const condition = detour ? 'without using either bridge' : `at ${t}ms`;
  test(`${map}: both portals and all pickup lanes have a dry route ${condition}`, () => {
    const ice = map === 'fjord';
    const shelf = new Clearing(w, h, ice ? fjordCoast(w, h) : keepCoast);
    const obstacles = ruinsBanks(shelf.forest).concat(ice ? spires(w, h) : keepRuins());
    const visited = new Set<number>();
    const queue = [[w / 2, h / 2]];
    const key = (x: number, y: number) => y * w + x;
    for (const [x, y] of queue) {
      if (visited.has(key(x, y))) continue;
      if (
        detour &&
        crossings.some(
          (b) => Math.abs(x - w / 2 - b.x) <= b.width / 2 && Math.abs(y - h / 2 - b.y) <= b.height / 2,
        )
      )
        continue;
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
    for (const p of [...landmarks(w, h, map).portals, ...pickupLanes(w, h).flat()]) {
      assert.ok(visited.has(key(Math.round(p.x / 32) * 32, Math.round(p.y / 32) * 32)), JSON.stringify(p));
    }
  });
}
