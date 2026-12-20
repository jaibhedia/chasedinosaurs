import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODY, overlaps, touching } from './contact';
import { clipStep, separate } from '../../src/scene/bodyCollision';

test('a fast approach stops at a stealable edge and allows sliding and retreat', () => {
  const runner = { x: 0, y: 0 };
  const holder = { x: 3 * BODY.x, y: 0 };
  const bodies = [runner, holder];
  runner.x += clipStep(runner, 'x', 320, bodies);
  assert.equal(runner.x, holder.x - BODY.x);
  assert.ok(!overlaps(runner, holder) && touching(runner, holder));
  runner.y += clipStep(runner, 'y', 36, bodies);
  assert.equal(runner.y, 36);
  assert.ok(touching(runner, holder));
  runner.x += clipStep(runner, 'x', -30, bodies);
  assert.ok(!touching(runner, holder));
  assert.ok(touching(runner, holder, 42));
});

test('vertical and diagonal approaches stop at the silhouette, not the transparent margin', () => {
  const holder = { x: 0, y: 0 };
  for (const x of [0, 56]) {
    const runner = { x, y: -150 };
    runner.y += clipStep(runner, 'y', 200, [holder]);
    assert.equal(runner.y, x === 0 ? -68 : -56);
    assert.ok(touching(runner, holder) && !overlaps(runner, holder));
    assert.ok(!touching({ x, y: runner.y - 4 }, holder));
  }
});

test('four dinos arriving at one point separate without crossing the wall', () => {
  const bodies = Array.from({ length: 4 }, () => ({ x: 0, y: 0 }));
  const wall = (x: number, y: number) => x < 0 || y < 0;
  for (const p of bodies) separate(p, bodies, wall);
  for (const p of bodies) {
    assert.ok(!wall(p.x, p.y));
    assert.ok(bodies.every(q => q === p || !overlaps(p, q)));
  }
});
