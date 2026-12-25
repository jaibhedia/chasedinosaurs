import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arena, duration, newRound, radius, tick } from './match.js';

const dt = 1 / 90;
const idle = { x: 0, z: 0 };
const ice = { banks: [], trees: [], posts: [], drifts: [] };

test('a direct run wins the pickup, Mort pursues, scores and stops at the buzzer', () => {
  const game = newRound();
  const world = arena(ice);
  const forward = { x: Math.sin(0.37), z: -Math.cos(0.37) };
  for (let i = 0; i < 90; i++) tick(game, world, forward, dt);
  assert.equal(game.owner, 0);
  for (let i = 0; i < duration * 90; i++) tick(game, world, idle, dt);
  assert.equal(game.time, 0);
  const [doux, mort] = game.players;
  assert.ok(doux.score > 1 && mort.score > 1);
  assert.ok(Math.abs(doux.score + mort.score - (duration - 0.92)) < 0.1);
  const finished = structuredClone(game);
  tick(game, world, forward, dt);
  assert.deepEqual(game, finished);
});

test('a blocked line of sight routes around a pillar and sprint cannot tunnel through it', () => {
  const post = { x: 0, z: 0, r: 1.1 };
  const world = arena({ ...ice, posts: [post] });
  const game = newRound();
  const [p] = game.players;
  Object.assign(p, { x: 0, z: 5 });
  const target = { x: 0, z: -5 };
  const via = world.path(p, target);
  assert.notEqual(via.x, 0);
  assert.equal(world.clearance(p, via, radius), 1);
  for (let i = 0; i < 90; i++) {
    tick(game, world, { x: 0, z: -1, sprint: true }, dt);
    assert.ok(p.z >= post.r + radius - 1e-6);
  }
});

test('releasing movement carries a runner farther on ice than on snow', () => {
  function glide(drifts) {
    const game = newRound();
    const world = arena({ ...ice, drifts });
    const player = game.players[0];
    player.vx = 5;
    const start = player.x;
    for (let i = 0; i < 36; i++) tick(game, world, idle, dt);
    return player.x - start;
  }
  assert.ok(glide([]) > 2 * glide([{ x: 0, z: 5, w: 6, d: 5, h: 0.5 }]));
});
