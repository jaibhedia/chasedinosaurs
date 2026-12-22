import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ONLINE_SIZE, landmarks, pickupLanes } from './plains';
import { Clearing } from '../../src/scene/clearing';
import { fjordCoast, iceDistance, spires } from '../../src/scene/fjord';
import { caughtInIce, eruptionMs, freezeMs, planIcequake, warningMs } from '../../src/scene/icequake';

test('Icequake: peers see the same fractures, confined to playable ice on both circuits', () => {
  const { w, h } = ONLINE_SIZE;
  const shelf = new Clearing(w, h, fjordCoast(w, h));
  const playable = (p: { x: number; y: number }) => shelf.edge(p.x, p.y).distance > 85;
  for (const seed of [1, 749, 0xffffffff]) {
    const faults = planIcequake(seed, playable);
    assert.deepEqual(faults, planIcequake(seed, playable));
    assert.ok(faults.some((f) => f.line[3].x < w / 2 - 900));
    assert.ok(faults.some((f) => f.line[3].x > w / 2 + 900));
    for (const f of faults) {
      assert.ok(f.at >= warningMs && f.at + eruptionMs < 9000);
      for (const p of f.line) {
        assert.ok(playable(p));
        assert.ok(iceDistance(p.x - w / 2, p.y - h / 2) < 0);
      }
    }
  }
});

test('Icequake: warning and thaw are safe, with only one freeze per eruption', () => {
  const fault = { at: 1800, line: [{ x: 420, y: 600 }] };
  const feet = { x: 440, y: 620 };
  assert.equal(caughtInIce(fault, fault.at - 1, feet), false);
  assert.equal(caughtInIce(fault, fault.at, feet), true);
  assert.equal(caughtInIce(fault, fault.at, { x: 500, y: 600 }), false);
  assert.equal(caughtInIce(fault, fault.at + eruptionMs - 1, feet), true);
  assert.equal(caughtInIce(fault, fault.at + eruptionMs, feet), false);
  assert.equal(caughtInIce(fault, fault.at + freezeMs, feet), false);
});

test('Fjord: every starting slot has ice, and the shared pickup and portal sites are clear', () => {
  const { w, h } = ONLINE_SIZE;
  const shelf = new Clearing(w, h, fjordCoast(w, h));
  const rocks = spires(w, h);
  for (const r of rocks) {
    const x = r.x + r.width / 2 - w / 2,
      y = r.y + r.height / 2 - h / 2;
    assert.ok(iceDistance(x, y) > 0, `${r.id} on the skating lane`);
  }
  for (const [x, y] of [
    [96, 0],
    [-96, 0],
    [0, 96],
    [0, -96],
  ]) {
    assert.ok(iceDistance(x, y + 22) < 0);
  }
  for (const p of [...pickupLanes(w, h).flat(), ...landmarks(w, h, 'fjord').portals]) {
    assert.ok(shelf.edge(p.x, p.y).distance > 70);
    for (const r of rocks) {
      assert.ok(
        p.x < r.x - 50 || p.x > r.x + r.width + 50 || p.y < r.y - 50 || p.y > r.y + r.height + 50,
        `${r.id} blocks ${p.x},${p.y}`,
      );
    }
  }
});
