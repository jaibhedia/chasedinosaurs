import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from './match';
import { drop, emptyField, eventAt, gateExit, landmarks, ONLINE_SIZE, planPlains } from './plains';

test('Ruins: only accepted trips change the pairings, and all four gates share a cooldown', () => {
  const m = new Match(100, 'ruins');
  const { portals } = landmarks(ONLINE_SIZE.w, ONLINE_SIZE.h, 'ruins');
  let now = m.playAt;
  for (const destination of [1, 2, 3]) {
    m.report('a', portals[0].x, portals[0].y, false, now);
    m.report('b', portals[3].x, portals[3].y, false, now);
    assert.equal(m.fieldAction('a', 'gate', 4, now), false);
    assert.equal(gateExit(0, m.field.route), destination);
    assert.equal(gateExit(destination, m.field.route), 0);
    assert.equal(m.fieldAction('a', 'gate', 0, now), true);
    assert.equal(m.fieldAction('b', 'gate', 3, now), false);
    now += 2000;
  }
  assert.equal(m.field.route, 0);
});

test('Ruins: extended gate range only applies to the player with an active feather', () => {
  const m = new Match(100, 'ruins');
  const { portals } = landmarks(ONLINE_SIZE.w, ONLINE_SIZE.h, 'ruins');
  const { x, y } = portals[2];
  m.field.bags.a = { active: 'feather', until: 7000 };
  for (const uid of ['a', 'b']) m.report(uid, x, y+145, false, m.playAt);
  assert.equal(m.fieldAction('b', 'gate', 2, m.playAt), false);
  assert.equal(m.fieldAction('a', 'gate', 2, m.playAt), true);
  m.report('a', x, y+145, false, m.playAt+7000);
  assert.equal(m.fieldAction('a', 'gate', 2, m.playAt+7000), false);
});

test('a contested drop has one winner, with no stockpiling during an effect', () => {
  const m = new Match(100);
  const points = m.plan.points;
  const t = m.playAt + 10000;
  const [first, second] = points.map((_, i) => i).filter((i) => drop(points[i], i, 10000, m.field));
  const { x, y } = points[first];
  m.report('a', x, y, false, t);
  m.report('b', x, y, false, t);
  assert.equal(m.fieldAction('a', 'collect', second, t), false);
  assert.equal(m.fieldAction('a', 'collect', first, t), true);
  assert.equal(m.fieldAction('b', 'collect', first, t), false);
  m.report('a', points[second].x, points[second].y, false, t);
  assert.equal(m.fieldAction('a', 'collect', second, t), false);
  assert.equal(m.fieldAction('a', 'use', 0, t), true);
  assert.equal(m.fieldAction('a', 'use', 0, t), false);
  assert.equal(m.fieldAction('a', 'collect', second, t + 10), false);
  m.report('a', points[second].x, points[second].y, false, t + 8000);
  assert.equal(m.fieldAction('a', 'collect', second, t + 8000), true);
  assert.equal(m.fieldAction('a', 'use', 0, m.endAt + 1), false);
});

test('magnet reach is temporary and cannot bypass a shield', () => {
  const m = new Match(100);
  const index = m.plan.points.findIndex((p) => p.spawns.some((s) => s.item === 'magnet'));
  const { x, y, spawns } = m.plan.points[index];
  const t = m.playAt + spawns.find((s) => s.item === 'magnet')!.start;
  m.report('owner', x + 145, y, false, t - 2000);
  assert.ok(m.claim('owner', x + 145, y, t - 2000));
  m.report('a', x, y, false, t);
  m.fieldAction('a', 'collect', index, t);
  assert.equal(m.field.bags.a.held, 'magnet');
  assert.equal(m.claim('a', null, null, t), null);
  m.fieldAction('a', 'use', 0, t);
  m.report('owner', x + 145, y, true, t);
  assert.equal(m.claim('a', null, null, t), null);
  m.report('owner', x + 145, y, false, t);
  assert.ok(m.claim('a', null, null, t));
  m.report('b', x, y, false, t + 2100);
  assert.ok(m.claim('b', null, null, t + 2100));
  m.report('b', x + 145, y, false, t + 4100);
  m.report('a', x, y, false, t + 4100);
  assert.equal(m.claim('a', null, null, t + 4100), null);
});

test('match plans cap events and appearances, including unclaimed and rush drops', () => {
  const counts = new Set<number>();
  const times = new Set<number>();
  for (const online of [false, true]) {
    const { w, h } = online ? ONLINE_SIZE : { w: 4672, h: 2752 };
    for (let seed = 0; seed < 100000; seed += 733) {
      const { schedule, points } = planPlains(seed, online, w, h);
      assert.ok(schedule.length <= (online ? 2 : 1));
      if (online) counts.add(schedule.length);
      if (schedule.length) times.add(schedule[0].start);
      assert.equal(new Set(schedule.map((e) => e.name)).size, schedule.length);
      for (const e of schedule) {
        assert.equal(eventAt(schedule, e.start - 3000)?.age, -3000);
        assert.ok(e.start + 9000 <= (online ? 105000 : 45000));
      }
      const field = emptyField();
      assert.equal(new Set(points.map((p) => `${p.x},${p.y}`)).size, points.length);
      for (const point of points) {
        assert.ok(point.spawns.length <= 2);
        for (const { start } of point.spawns) {
          const visible = points.filter((p, i) => drop(p, i, start, field));
          const event = eventAt(schedule, start);
          const rush = event?.name === 'Pickup rush' && event.age >= 0;
          assert.ok(visible.length <= (rush ? 4 : 3));
        }
      }
    }
  }
  assert.deepEqual(counts, new Set([0, 1, 2]));
  assert.ok(times.size > 20);
});

test('roughly three quarters of seeds have events, with the same plan on rejoin', () => {
  for (const online of [false, true]) {
    let played = 0;
    for (let i = 0; i < 4096; i++) {
      const seed = 1797700000000 + i * 173;
      const { schedule } = planPlains(seed, online, 5760, 3584);
      if (schedule.length) played++;
      if (i % 97 === 0) assert.deepEqual(planPlains(seed, online, 5760, 3584).schedule, schedule);
    }
    assert.ok(Math.abs(played / 4096 - 0.75) < 0.025);
  }
});

test('both portal mouths lock for the entire room for two seconds', () => {
  const m = new Match(400);
  const [west, east] = landmarks(ONLINE_SIZE.w, ONLINE_SIZE.h).portals;
  m.report('a', west.x, west.y, false, m.playAt);
  assert.equal(m.fieldAction('a', 'gate', 1, m.playAt), false);
  assert.equal(m.fieldAction('a', 'gate', 0, m.playAt), true);
  m.report('b', east.x, east.y, false, m.playAt + 1999);
  assert.equal(m.fieldAction('b', 'gate', 1, m.playAt + 1999), false);
  assert.equal(m.fieldAction('b', 'gate', 1, m.playAt + 2000), true);
});
