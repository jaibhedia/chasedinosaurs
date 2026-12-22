import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ONLINE_SIZE, landmarks, pickupLanes } from './plains';
import { Clearing } from '../../src/scene/clearing';
import {
  bridges,
  crossings,
  crust,
  keepCoast,
  keepRuins,
  molten,
  riverX,
  ventPhase,
  vents,
} from '../../src/scene/inferno';

const { w, h } = ONLINE_SIZE;

test('Keep: spawns, items and both gate mouths stay accessible when the lava is hot', () => {
  const shelf = new Clearing(w, h, keepCoast);
  const rocks = keepRuins();
  for (const vent of vents) {
    assert.ok(shelf.edge(vent.x, vent.y).distance > 65, 'Grate overhangs a cliff');
    for (const r of rocks) {
      assert.ok(
        vent.x < r.x - 60 || vent.x > r.x + r.width + 60 || vent.y < r.y - 55 || vent.y > r.y + r.height + 55,
        `Grate overlaps ${r.id}`,
      );
    }
  }
  const starts = [
    [0, 0],
    [96, 0],
    [-96, 0],
    [0, 96],
    [0, -96],
  ].map(([x, y]) => ({ x: w / 2 + x, y: h / 2 + y }));
  for (const p of [...starts, ...pickupLanes(w, h).flat(), ...landmarks(w, h, 'inferno').portals]) {
    assert.ok(shelf.edge(p.x, p.y).distance > 70);
    assert.ok(!molten(p.x, p.y + 22, 0), JSON.stringify(p));
    for (const vent of vents) assert.ok(Math.hypot(vent.x - p.x, vent.y - p.y) > 80);
    for (const r of rocks) {
      assert.ok(p.x < r.x - 40 || p.x > r.x + r.width + 40 || p.y < r.y - 40 || p.y > r.y + r.height + 40);
    }
  }
});

test('Keep: center decks retract while the outer bridges stay safe and the stones cool', () => {
  for (const row of bridges)
    for (const side of [-1, 1]) {
      assert.equal(molten(w / 2 + side * riverX(row), h / 2 + row, 0), false);
      assert.equal(molten(w / 2 + side * riverX(row), h / 2 + row, 7000), row === 0);
      assert.equal(molten(w / 2 + side * riverX(row), h / 2 + row, 12000), false);
    }
  for (const p of crossings) {
    assert.ok(molten(p.x, p.y, 5999));
    assert.ok(!molten(p.x, p.y, 6000));
    assert.equal(crust(10500), 'breaking');
    assert.ok(!molten(p.x, p.y, 11999));
    assert.ok(molten(p.x, p.y, 12000));
  }
});

test('Keep: every eruption has a warning, including after a cycle wraps', () => {
  for (let i = 0; i < vents.length; i++) {
    const start = 9600 + 8800 - (i % 4) * 2400;
    assert.equal(ventPhase(start - 1800, i), 'warning');
    assert.equal(ventPhase(start - 1, i), 'warning');
    assert.equal(ventPhase(start, i), 'eruption');
    assert.equal(ventPhase(start + 800, i), 'idle');
  }
});
