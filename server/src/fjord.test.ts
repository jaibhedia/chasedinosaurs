import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ONLINE_SIZE, landmarks, pickupLanes } from './plains';
import { Clearing } from '../../src/scene/clearing';
import { fjordCoast, iceDistance, spires } from '../../src/scene/fjord';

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
