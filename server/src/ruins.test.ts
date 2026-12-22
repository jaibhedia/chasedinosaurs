import { test } from 'node:test';
import assert from 'node:assert/strict';
import { landmarks, ONLINE_SIZE, pickupLanes } from './plains';
import { Clearing } from '../../src/scene/clearing';
import { island, ruinsBanks, ruinsObjects, shutters } from '../../src/scene/ruins';
import { Match } from './match';
import { closedDoors, cuts, fountains, guardians, wallCycle, wallHeight } from './ruins';
import layout from '../../src/scene/ruinsLayout.json';
import { RuinsRoutes } from '../../src/scene/ruinsRoutes';

const { w, h } = ONLINE_SIZE;
const objects = ruinsObjects.concat(ruinsBanks(new Clearing(w, h, island).forest));
// Require a 30px passage, slightly wider than the game's 25px terrain probe.
const blocked = (x: number, y: number) =>
  objects.some((o) => x + 15 > o.x && x - 15 < o.x + o.width && y + 15 > o.y && y - 15 < o.y + o.height);
const gates = landmarks(w, h, 'ruins').portals;

test('Ruins: feet stop on the south lip of bridges and terraces, not on the wall face', () => {
  for (const [dx, lip] of [
    [640, 64],
    [0, 1344],
    [1750, 1344],
  ]) {
    const x = w / 2 + dx,
      y = h / 2 + lip;
    assert.equal(blocked(x, y - 35), false);
    assert.equal(blocked(x, y - 29), true);
  }
  assert.equal(blocked(w / 2 + 640, h / 2 - 48), false);
});

test('Ruins: only the carrier wakes a guardian, and only on this map', () => {
  for (const map of ['ruins', 'map-1']) {
    const m = new Match(100, map);
    const { x, y } = guardians[0];
    m.report('a', x, y, false, m.playAt);
    assert.equal(m.fieldAction('a', 'guardian', 0, m.playAt), false);
    assert.equal(m.claim('a', x, y, m.playAt)?.ownerUserId, 'a');
    assert.equal(m.fieldAction('a', 'guardian', 1, m.playAt), false);
    assert.equal(m.fieldAction('a', 'guardian', 0, m.playAt), map === 'ruins');
    assert.equal(m.fieldAction('a', 'guardian', 0, m.playAt + 1), false);
  }
});

test('Ruins: simultaneous fountain claims have one winner until the full 20 seconds elapse', () => {
  assert.deepEqual(
    fountains.map((p) => [p.x, p.y]),
    layout.lights,
  );
  const m = new Match(0, 'ruins');
  const { x, y } = fountains[0];
  for (const [uid, elapsed, success] of [
    ['a', 0, true],
    ['b', 0, false],
    ['b', 19999, false],
    ['b', 20000, true],
  ] as const) {
    const now = m.playAt + elapsed;
    m.report(uid, x, y + 110, false, now);
    assert.equal(m.fieldAction(uid, 'fountain', 0, now), success);
  }
});

test('Ruins: plates control independent crossings and the cracked walls are passable', () => {
  const m = new Match(0, 'ruins');
  assert.equal(closedDoors(m.field.ruins, 0, []), 3);
  cuts.forEach(({ plate, door, blocks }, i) => {
    assert.ok(!blocked(plate.x, plate.y));
    m.report('a', plate.x, plate.y, false, m.playAt);
    assert.equal(m.fieldAction('a', 'plate', i, m.playAt), true);
    assert.equal(m.fieldAction('a', 'plate', i, m.playAt + 1), false);
    assert.equal(shutters[i].x + shutters[i].width / 2, door.x);
    for (let d = -120; d <= 120; d += 8)
      assert.ok(!blocked(door.x + (blocks ? d : 0), door.y + (blocks ? 0 : d)));
  });
  assert.equal(closedDoors(m.field.ruins, 0, []), 15);
  assert.equal(closedDoors(m.field.ruins, 1, [cuts[2].door]), 11);
  const approach = { ...cuts[3].door, x: cuts[3].door.x + 30 };
  assert.equal(closedDoors(m.field.ruins, 1500, [approach], 15), 12);
  assert.equal(closedDoors(m.field.ruins, 5999, []), 12);
  assert.equal(closedDoors(m.field.ruins, 6000, []), 15);
  assert.equal(closedDoors(m.field.ruins, 8499, []), 15);
  assert.equal(closedDoors(m.field.ruins, 8500, []), 3);
  assert.ok(wallHeight(true, 500) < wallHeight(true, 2000));
  assert.equal(wallHeight(true, 4000), 1);
  assert.ok(wallHeight(true, wallCycle - 500) < wallHeight(true, 7000));
  m.report('a', cuts[3].plate.x, cuts[3].plate.y, false, m.playAt + 8200);
  assert.equal(m.fieldAction('a', 'plate', 3, m.playAt + 8200), false);
  for (const [dx, dy] of [
    [-1280, 320],
    [1280, 768],
  ]) {
    for (let y = -160; y <= 160; y += 8) assert.ok(!blocked(w / 2 + dx, h / 2 + dy + y));
  }
});

test('Ruins: all spawns, plates, items and gates are reachable even with all four crossings barred', () => {
  const open = new Set<number>();
  const queue = [[w / 2, h / 2]];
  for (const [x, y] of queue) {
    if (open.has(y * w + x) || blocked(x, y)) continue;
    if (shutters.some((o) => x >= o.x && x <= o.x + o.width && y >= o.y && y <= o.y + o.height)) continue;
    open.add(y * w + x);
    queue.push([x + 32, y], [x - 32, y], [x, y + 32], [x, y - 32]);
  }
  const starts = [
    [96, 0],
    [-96, 0],
    [0, 96],
    [0, -96],
  ].map(([dx, dy]) => ({ x: w / 2 + dx, y: h / 2 + dy }));
  for (const p of [...starts, ...gates, ...cuts.map((c) => c.plate), ...pickupLanes(w, h).flat()]) {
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
