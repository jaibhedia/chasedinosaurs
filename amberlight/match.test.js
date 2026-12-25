import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arena, duration, newRound, pixelsPerUnit, radius, tick } from './match.js';
import { terrain } from './terrain.js';

const dt = 1 / 90;
const idle = { x: 0, z: 0 };
const ice = { banks: [], trees: [], posts: [], ground: () => 0 };
const { ground } = terrain([]);

test('a direct run wins the pickup, Mort pursues, scores and stops at the buzzer', () => {
  const game = newRound();
  const world = arena({ ...ice, ground });
  const forward = { x: Math.sin(0.37), z: -Math.cos(0.37) };
  for (let i = 0; i < 150; i++) tick(game, world, forward, dt);
  assert.equal(game.owner, 0);
  for (let i = 0; i < duration * 90; i++) tick(game, world, idle, dt);
  assert.equal(game.time, 0);
  const [doux, mort] = game.players;
  assert.ok(doux.score > 1 && mort.score > 1);
  assert.ok(Math.abs(doux.score + mort.score - (duration - 1.48)) < 0.1);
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
  function glide(z) {
    const game = newRound();
    const world = arena({ ...ice, ground });
    const player = game.players[0];
    player.vx = 5;
    player.z = z;
    const start = player.x;
    for (let i = 0; i < 36; i++) tick(game, world, idle, dt);
    return player.x - start;
  }
  assert.ok(glide(0) > 0.9);
  assert.ok(glide(9) < 0.13);
});

test('snow matches Doux’s 2D pace, reverses quickly and stops within a foot length', () => {
  const game = newRound(),
    world = arena({ ...ice, ground });
  const [p] = game.players;
  for (let i = 0; i < 45; i++) tick(game, world, { x: 1, z: 0 }, dt);
  assert.ok(Math.abs(p.vx * pixelsPerUnit - 504) < 1);
  for (let i = 0; i < 5; i++) tick(game, world, { x: -1, z: 0 }, dt);
  assert.ok(p.vx * pixelsPerUnit < -460);
  const x = p.x;
  for (let i = 0; i < 12; i++) tick(game, world, idle, dt);
  assert.ok(x - p.x < 0.11);
  assert.equal(p.speed, 0);
});

test('sprint taps cannot stack speed on ice', () => {
  const game = newRound(),
    world = arena(ice);
  for (let i = 0; i < 100; i++) {
    tick(game, world, { x: 1, z: 0, sprint: i % 2 === 0 }, dt);
    assert.ok(game.players[0].speed * pixelsPerUnit <= 504 * 1.3 * 1.6 + 0.01);
  }
});

test('Mort can tag a sprinting carrier pinned between the north bank and boundary', () => {
  const game = newRound();
  const world = arena({
    ...ice,
    ground,
    banks: [
      { x: 13, z: -13, r: 5.123 },
      { x: 3.9, z: -19, r: 4.251 },
    ],
  });
  const forward = { x: Math.sin(0.37), z: -Math.cos(0.37), sprint: true };
  for (let i = 0; i < 120; i++) tick(game, world, forward, 1 / 120);
  assert.equal(game.owner, 0);
  for (let i = 0; i < 720; i++) tick(game, world, forward, 1 / 120);
  assert.equal(game.owner, 1);
});
