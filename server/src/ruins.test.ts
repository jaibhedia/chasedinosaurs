import { test } from 'node:test';
import assert from 'node:assert/strict';
import { landmarks, ONLINE_SIZE, pickupLanes } from './plains';
import { Clearing } from '../../src/scene/clearing';
import { island, ruinsObjects } from '../../src/scene/ruins';
import { RuinsRoutes } from '../../src/scene/ruinsRoutes';

const { w, h } = ONLINE_SIZE;
const objects = ruinsObjects.concat(new Clearing(w, h, island).forest);
// Require a 30px passage, slightly wider than the game's 25px terrain probe.
const blocked = (x: number, y: number) => objects.some(o =>
  x+15 > o.x && x-15 < o.x+o.width && y+15 > o.y && y-15 < o.y+o.height);
const gates = landmarks(w, h, true).portals;

test('Ruins: no spawn, item or gate is stranded on an isolated platform', () => {
  const open = new Set<number>();
  const queue = [[w / 2, h / 2]];
  for (const [x, y] of queue) {
    if (open.has(y * w + x) || blocked(x, y)) continue;
    open.add(y * w + x);
    queue.push([x + 32, y], [x - 32, y], [x, y + 32], [x, y - 32]);
  }
  const starts = [
    [96, 0],
    [-96, 0],
    [0, 96],
    [0, -96],
  ].map(([dx, dy]) => ({ x: w / 2 + dx, y: h / 2 + dy }));
  for (const p of [...starts, ...gates, ...pickupLanes(w, h).flat()]) {
    assert.ok(!blocked(p.x, p.y), JSON.stringify(p));
    assert.ok(open.has(Math.round(p.y / 32) * 32 * w + Math.round(p.x / 32) * 32), JSON.stringify(p));
  }
});

test('Ruins: solid trunks and stone, walkable stairs and altar floors', () => {
  for (const o of ruinsObjects) assert.ok(blocked(o.x + o.width / 2, o.y + o.height / 2), o.id);
  for (const [dx, dy] of [
    [0, 0],
    [-1540, -828],
    [1590, -900],
    [1750, 976],
  ]) {
    for (let y = -80; y <= 245; y += 10)
      assert.ok(!blocked(w / 2 + dx, h / 2 + dy + y), `dais at ${dx},${dy} blocked at ${y}`);
  }
  for (const p of gates) {
    assert.ok(blocked(p.x - 100, p.y) && blocked(p.x + 100, p.y));
    for (let y = 0; y <= 100; y += 10) assert.ok(!blocked(p.x, p.y + y));
  }
});

test('Ruins: the east bridge can be cut off and bots route around its canal', () => {
  const routes = new RuinsRoutes(w, h, blocked);
  const bot = { id: 'hunter', x: w / 2 + 640, y: h / 2 };
  const target = { x: bot.x, y: h / 2 - 512 };
  assert.ok(blocked(bot.x, h / 2 - 192));
  for (let t = 0; t < 10000 && Math.hypot(bot.x - target.x, bot.y - target.y) > 32; t += 40) {
    const next = routes.steer(bot, target, t);
    const scale = Math.min(1, 16 / Math.hypot(next.x - bot.x, next.y - bot.y));
    bot.x += (next.x - bot.x) * scale;
    bot.y += (next.y - bot.y) * scale;
    assert.ok(!blocked(bot.x, bot.y));
  }
  assert.ok(Math.hypot(bot.x - target.x, bot.y - target.y) <= 32);
});
