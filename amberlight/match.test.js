import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arena, duration, newRound, pixelsPerUnit, radius, tick } from './match.js';
import {
  terrain,
  bridges,
  gates,
  pixels,
  tablelands,
  onRamp,
  ledges,
  pickupSites,
  fences,
  iceBlocks,
  inField,
} from './terrain.js';
import { contact } from './contact.js';
import { reel } from './duel.js';

const dt = 1 / 90;
const idle = { x: 0, z: 0 };
const ice = { banks: [], trees: [], posts: [], ground: () => 0, icy: () => true };
const field = terrain();
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const { ground } = field;

// Drive Doux like the controls do: camera yaw, throttle and a steering tilt.
function carve(game, world, ticks, control) {
  const p = game.players[0];
  for (let i = 0; i < ticks; i++) {
    tick(game, world, { yaw: control.yaw, forward: 1, ...control.at?.(i) }, dt);
    control.yaw += p.viewTurn;
  }
  return p;
}

test('steering banks into a gradual arc instead of snapping to a new heading', () => {
  const game = newRound(12),
    world = arena(ice),
    control = { yaw: 0 };
  game.think = 10;
  Object.assign(game.players[0], { x: 0, z: 15, angle: 0 });
  const p = carve(game, world, 60, control);
  assert.ok(p.speed > 8);
  control.at = () => ({ steer: 1 });
  carve(game, world, 9, control);
  assert.ok(p.angle > 0.02 && p.angle < 0.3);
  assert.ok(p.bank > 0.3 && p.bank < 0.9);
  carve(game, world, 23, control);
  const settled = control.yaw;
  control.at = undefined;
  carve(game, world, 90, control);
  assert.ok(Math.abs(p.bank) < 0.01);
  assert.ok(Math.abs(control.yaw - settled) < 0.15);
  assert.ok(p.speed > 8);
});

// Run north at full pace on open snow, then hold the drift for `hold` seconds.
function drift(hold, icy = false) {
  const game = newRound(12),
    world = arena({ ...ice, icy: () => icy }),
    control = { yaw: 0 };
  game.think = 10;
  const p = game.players[0];
  Object.assign(p, { x: 0, z: 15, angle: 0 });
  carve(game, world, 60, control);
  const top = p.speed;
  const ticks = Math.round(hold * 90);
  let n = 0;
  control.at = () => {
    const i = n++;
    return { steer: i < ticks ? 1 : 0, drift: i < ticks, cut: i === 0 };
  };
  return { game, world, control, p, top, ticks };
}

test('a drift arcs on the old momentum while the legs scramble toward the new heading', () => {
  const finals = [],
    kept = [];
  for (const hold of [0.15, 0.35, 0.7]) {
    const { game, world, control, p, top, ticks } = drift(hold);
    carve(game, world, ticks, control);
    assert.ok(p.cut && !p.cut.kick && p.cut.holding);
    // Still carrying the old slide: travel lags the body by a wide angle.
    if (hold > 0.3) assert.ok(p.angle - Math.atan2(p.vx, -p.vz) > 0.4);
    assert.ok(p.spin > 0.9 && p.skid === 1);
    kept.push(p.speed / top);
    carve(game, world, 40, control);
    finals.push(control.yaw);
  }
  assert.ok(finals[0] < finals[1] && finals[1] < finals[2]);
  assert.ok(kept[0] > kept[1] && kept[1] > kept[2]);
  // Half a second of drift keeps most of the pace instead of stalling.
  assert.ok(kept[1] > 0.8 && kept[2] > 0.5);
});

test('releasing a drift drives on at once and is back to full pace within two seconds', () => {
  const { game, world, control, p, top, ticks } = drift(0.5);
  carve(game, world, ticks, control);
  const facing = p.angle,
    released = p.speed;
  // Facing the new heading throughout; the travel catches up within ~0.35 s.
  carve(game, world, 8, control);
  assert.ok(Math.abs(wrapAngle(p.angle - facing)) < 0.05);
  assert.ok(p.speed > released * 0.75);
  carve(game, world, 24, control);
  assert.ok(Math.cos(Math.atan2(p.vx, -p.vz) - p.angle) > 0.97);
  carve(game, world, 160, control);
  assert.equal(p.cut, null);
  assert.ok(p.speed > top * 0.97);
});

test('holding a drift too long scrubs to a dead stop after at most a U-turn', () => {
  for (const { icy, seconds } of [
    { icy: false, seconds: 2 },
    { icy: true, seconds: 2.7 },
  ]) {
    const { game, world, control, p } = drift(4, icy);
    carve(game, world, Math.round(seconds * 90), control);
    assert.ok(p.cut.holding);
    assert.equal(Math.hypot(p.vx, p.vz), 0);
    assert.ok(control.yaw < 3.35);
  }
});

// Put Doux just off an outcrop's shore with a given velocity.
function approach(vx, vz, gap = 0.45) {
  const game = newRound(12),
    world = arena(field),
    control = { yaw: Math.atan2(vx, -vz) };
  game.think = 10;
  const p = game.players[0];
  // The south shore of the outcrop between the basin and the ridge road, on snow.
  const face = field.iceFace({ x: -29.5, z: 21 });
  Object.assign(p, { x: face.x + face.nx * gap, z: face.z + face.nz * gap, vx, vz, angle: control.yaw });
  p.speed = Math.hypot(vx, vz);
  p.driving = true;
  return { game, world, control, p, face };
}
// Counts its own ticks, so it works however many ticks each carve() runs.
function wallJump(hold) {
  let n = 0;
  return () => {
    const i = n++;
    return { steer: 1, drift: i < hold, cut: i === 0 };
  };
}
// Follow a wall jump from the press to the landing, recording each phase.
function wallRun(vx, vz, hold) {
  const { game, world, control, p, face } = approach(vx, vz);
  control.at = wallJump(hold);
  /** @type {Record<string, number>} */
  const seen = {};
  const track = { air: 0, roll: 0, start: null, along: 0, speed: 0, away: 0, crouchAir: 0 };
  for (let i = 0; i < 200; i++) {
    carve(game, world, 1, control);
    const w = p.cut?.wall;
    if (!w) break;
    seen[w.phase] ??= i / 90;
    track.air = Math.max(track.air, p.air);
    track.roll = Math.max(track.roll, Math.abs(p.roll));
    track.start ??= { x: p.x, z: p.z };
    if (w.phase !== 'air' && w.phase !== 'landed')
      track.along = Math.hypot(p.x - track.start.x, p.z - track.start.z);
    if (w.phase === 'crouch') track.crouchAir = Math.max(track.crouchAir, p.air);
    if (w.phase === 'landed') {
      // Measure against the face where the feet left it; walls curve.
      const off = w.jumped ?? face;
      track.speed = Math.hypot(p.vx, p.vz);
      track.away = (p.vx * off.nx + p.vz * off.nz) / track.speed;
      break;
    }
  }
  return { seen, ...track, p, game };
}

test('a wall jump only starts on contact; short of the wall the input drifts into it, then climbs', () => {
  {
    const { game, world, control, p } = approach(0, -7, 1.3);
    control.at = (i) => ({ steer: 1, drift: true, cut: i === 0 });
    carve(game, world, 1, control);
    assert.ok(p.cut && !p.cut.wall);
    carve(game, world, 30, control);
    assert.ok(p.cut?.wall);
  }
  // Without a direction, a press at the wall only drifts.
  const { game, world, control, p } = approach(0, -7);
  control.at = (i) => ({ drift: true, cut: i === 0 });
  carve(game, world, 1, control);
  assert.ok(p.cut && !p.cut.wall);
});

test('crouch, leap onto the face, a split second planted, a one-step jump, then running at speed', () => {
  const { seen, air, roll, speed, away, crouchAir } = wallRun(5.66, -5.66, 2);
  const near = (a, b) => Math.abs(a - b) < 0.012;
  assert.equal(seen.crouch, 0);
  assert.equal(crouchAir, 0);
  assert.ok(near(seen.leap, 0.1));
  assert.ok(near(seen.plant, 0.24));
  assert.ok(near(seen.air - seen.plant, 0.12));
  assert.ok(near(seen.landed - seen.air, 0.22));
  assert.ok(air > 0.38 && air < 0.6);
  assert.ok(roll > 0.95);
  assert.ok(speed > 8 * 0.95);
  assert.ok(away > 0.4);
});

test('holding the key does not lengthen the wall run or the jump', () => {
  const tap = wallRun(5.66, -5.66, 2),
    hold = wallRun(5.66, -5.66, 200);
  assert.equal(hold.seen.air, tap.seen.air);
  assert.equal(hold.seen.landed, tap.seen.landed);
  assert.ok(Math.abs(hold.along - tap.along) < 0.01);
});

test('the approach decides the run: a square hit runs slower along the wall than a glancing one', () => {
  const glancing = wallRun(5.66, -5.66, 200),
    square = wallRun(0, -7.5, 200);
  assert.ok(square.along < glancing.along);
  assert.ok(square.speed > 6);
});

test('the direction held to trigger a wall jump is ignored after landing until it is let go', () => {
  const { game, world, control, p } = approach(5.66, -5.66);
  control.at = wallJump(2);
  for (let i = 0; i < 120 && p.cut?.wall?.phase !== 'landed'; i++) carve(game, world, 1, control);
  const landing = Math.atan2(p.vx, -p.vz);
  // Still holding the same direction: runs straight on.
  carve(game, world, 40, control);
  assert.ok(Math.abs(wrapAngle(Math.atan2(p.vx, -p.vz) - landing)) < 0.1);
  // Let go, then steer again: it turns.
  control.at = () => ({ steer: 0 });
  carve(game, world, 3, control);
  control.at = () => ({ steer: 1 });
  carve(game, world, 30, control);
  assert.ok(wrapAngle(Math.atan2(p.vx, -p.vz) - landing) > 0.3);
});

test('up on a wall or in the air the runner cannot be grabbed', () => {
  const { game, world, control, p } = approach(5.66, -5.66);
  const mort = game.players[1];
  Object.assign(game, { owner: 0, lock: 0, think: 10 });
  mort.cooldown = 9;
  control.at = wallJump(200);
  carve(game, world, 20, control);
  assert.ok(p.cut?.wall && p.air > 0.25);
  Object.assign(mort, { x: p.x + 1.2 * p.cut.wall.nx, z: p.z + 1.2 * p.cut.wall.nz, vx: 0, vz: 0 });
  carve(game, world, 1, control);
  assert.equal(game.canGrab, false);
});

test('pillars, trunks and halls can be run on too', () => {
  const game = newRound(12),
    world = arena(field),
    control = { yaw: 0 };
  game.think = 10;
  const p = game.players[0];
  const post = field.walls.find((o) => field.edge(o.x, o.z + o.r + 1).distance > 1.2 && o.r < 0.6);
  Object.assign(p, { x: post.x + post.r + 0.3, z: post.z + 0.25, vz: -7, angle: 0, speed: 7, driving: true });
  assert.equal(field.iceFace(p).ice, false);
  control.at = wallJump(2);
  carve(game, world, 1, control);
  assert.ok(p.cut?.wall);
  carve(game, world, 80, control);
  assert.ok(p.speed > 5);
});

test('a direct run wins the pickup, Mort pursues, scores and stops at the buzzer', () => {
  const game = newRound(12);
  const world = arena(field);
  const forward = { x: Math.sin(0.37), z: -Math.cos(0.37) };
  let reached = 0;
  for (let i = 0; i < 400 && game.owner < 0; i++) {
    tick(game, world, forward, dt);
    reached = duration - game.time;
  }
  assert.equal(game.owner, 0);
  assert.ok(reached < 2.6);
  for (let i = 0; i < duration * 90; i++) tick(game, world, idle, dt);
  assert.equal(game.time, 0);
  const [doux, mort] = game.players;
  assert.ok(doux.score > 1 && mort.score > 1);
  assert.ok(Math.abs(doux.score + mort.score - (duration - reached)) < 0.1);
  const finished = structuredClone(game);
  tick(game, world, forward, dt);
  assert.deepEqual(structuredClone(game), finished);
});

test('a blocked line of sight routes around a pillar and a gallop cannot tunnel through it', () => {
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
    tick(game, world, { x: 0, z: -1 }, dt);
    assert.ok(p.z >= post.r + radius - 1e-6);
  }
});

test('releasing movement carries a runner farther on ice than on snow', () => {
  function glide(z) {
    const game = newRound();
    const world = arena(field);
    const player = game.players[0];
    player.vx = 5;
    player.z = z;
    const start = player.x;
    for (let i = 0; i < 36; i++) tick(game, world, idle, dt);
    return player.x - start;
  }
  assert.ok(glide(0) > 0.9);
  assert.ok(glide(15) < 0.13);
});

test('snow defaults to a gallop, reverses quickly and stops within a foot length', () => {
  const game = newRound(),
    world = arena({ ...ice, icy: () => false });
  const [p] = game.players;
  for (let i = 0; i < 45; i++) tick(game, world, { x: 1, z: 0 }, dt);
  assert.ok(Math.abs(p.vx * pixelsPerUnit - 504 * 1.32) < 1);
  for (let i = 0; i < 5; i++) tick(game, world, { x: -1, z: 0 }, dt);
  assert.ok(p.vx * pixelsPerUnit < -460);
  const x = p.x;
  for (let i = 0; i < 12; i++) tick(game, world, idle, dt);
  assert.ok(x - p.x < 0.14);
  assert.equal(p.speed, 0);
});

test('a sustained gallop keeps the same pace and drive on ice', () => {
  const game = newRound(),
    world = arena(ice);
  for (let i = 0; i < 400; i++) {
    tick(game, world, { x: 1, z: 0 }, dt);
    if (i > 70) assert.ok(Math.abs(game.players[0].speed * pixelsPerUnit - 504 * 1.3 * 1.32) < 0.1);
  }
  assert.ok(game.players[0].effort > 0.99);
});

test('Mort can grab a galloping carrier pinned against a bank', () => {
  const game = newRound();
  const world = arena({
    ...ice,
    ground,
    icy: field.icy,
    banks: [
      { x: 9.2, z: -24, r: 5.1 },
      { x: 2.5, z: -28, r: 4.25 },
    ],
  });
  const forward = { x: Math.sin(0.37), z: -Math.cos(0.37) };
  for (let i = 0; i < 400 && game.owner < 0; i++) tick(game, world, forward, 1 / 120);
  assert.equal(game.owner, 0);
  for (let i = 0; i < 1100 && game.owner === 0; i++) tick(game, world, forward, 1 / 120);
  assert.equal(game.owner, 1);
});

test('a gallop stops nose to nose, even while the egg is protected', () => {
  const game = newRound(),
    world = arena(ice);
  const [doux, mort] = game.players;
  Object.assign(doux, { x: 0, z: 3, angle: 0 });
  Object.assign(mort, { x: 0, z: 0, angle: Math.PI, cooldown: 7 });
  Object.assign(game, { think: 10, owner: 1, lock: 2 });
  const rush = { x: 0, z: -1 };
  for (let i = 0; i < 90; i++) {
    tick(game, world, rush, dt);
    assert.ok(doux.z > 2.2 && Math.abs(mort.z) < 1e-6);
  }
  assert.equal(game.owner, 1);
  assert.ok(doux.speed < 0.001);
  tick(game, world, { x: 0, z: 1 }, dt);
  assert.ok(doux.vz > 0);
});

test('bumping a flank only blocks, a deliberate grab takes time and starts protection', () => {
  const game = newRound(12),
    world = arena(ice);
  const [doux, mort] = game.players;
  Object.assign(doux, { x: 0, z: 1.46, angle: 0, vz: -6 });
  Object.assign(mort, { x: 0, z: 0, angle: Math.PI / 2 });
  Object.assign(game, { think: 10, owner: 1 });
  tick(game, world, { x: 0, z: -1 }, dt);
  assert.equal(game.owner, 1);
  assert.ok(doux.z > 1.4);
  assert.ok(Math.abs(contact(doux, mort).gap) < 1e-6);
  assert.ok(game.canGrab);
  tick(game, world, { ...idle, grab: true }, dt);
  for (let i = 0; i < 27; i++) tick(game, world, idle, dt);
  assert.equal(game.owner, 1);
  for (let i = 0; i < 4; i++) tick(game, world, idle, dt);
  assert.equal(game.owner, 0);
  assert.ok(game.lock > 1.5);
});

function pursuit(offsetX = 0, offsetZ = 2) {
  const game = newRound(12);
  Object.assign(game, { think: 10, owner: 0 });
  Object.assign(game.players[0], { x: 0, z: 0, angle: 0 });
  Object.assign(game.players[1], { x: offsetX, z: offsetZ, angle: 0, cooldown: 9 });
  return game;
}

test('a timed save keeps the egg and deflects Mort, an early or late tap fails', () => {
  const world = arena(ice);
  for (const tap of [0, 18, 19, 38, 54]) {
    const game = pursuit();
    for (let i = 0; i < 62; i++) {
      tick(game, world, { ...idle, grab: i === tap }, dt);
      if (i === 8) assert.ok(game.near);
    }
    const saved = tap >= 18 && tap <= 38;
    assert.equal(game.owner, saved ? 0 : 1);
    assert.equal(game.duel.result, saved ? 'save' : 'taken');
    if (saved) assert.ok(game.players[1].x > 0.08);
  }
});

test('a wall prevents a grab and breaking range mid-swipe makes it miss', () => {
  const game = pursuit();
  const blocked = arena({ ...ice, posts: [{ x: 0, z: 1, r: 0.2 }] });
  for (let i = 0; i < 70; i++) tick(game, blocked, idle, dt);
  assert.ok(!game.near && !game.duel);
  const world = arena(ice);
  for (let i = 0; i < 23; i++) tick(game, world, idle, dt);
  assert.ok(game.duel);
  for (let i = 0; i < 32; i++) tick(game, world, { x: 0, z: -1, power: i === 0 }, dt);
  assert.equal(game.duel.result, 'miss');
  assert.equal(game.owner, 0);
});

test('the tail is soft; only a close rear target triggers a swipe, which lands on the strike and staggers', () => {
  const world = arena(ice);
  for (const [x, z] of [
    [0, -2],
    [2, 0],
    [0, 3.4],
    [0, 2],
  ]) {
    const game = pursuit(x, z),
      [d, m] = game.players;
    assert.ok(contact(d, m).gap > 0.1);
    tick(game, world, { ...idle, tail: true }, dt);
    if (z !== 2) {
      assert.equal(d.tailCooldown, 0);
      assert.equal(m.stumble, 0);
      continue;
    }
    assert.equal(d.tailCooldown, 4.5);
    // The press starts the whip; the blow lands as the tail sweeps through.
    assert.equal(m.reel, 0);
    for (let i = 0; i < 12; i++) tick(game, world, idle, dt);
    assert.ok(m.stumble > 0 && m.reel > 0.5);
    for (let i = 0; i < 30; i++) tick(game, world, { ...idle, tail: true }, dt);
    assert.equal(m.stumble, 0);
    assert.ok(m.x > 0.25 && m.x < 1.6);
    assert.ok(d.tailCooldown > 3.9 && d.tailCooldown < 4.1);
  }
});

test('a hit staggers the runner off its line without stopping it, then pace returns', () => {
  const game = newRound(12),
    world = arena({ ...ice, icy: () => false }),
    control = { yaw: 0 };
  game.think = 10;
  const p = game.players[0];
  Object.assign(p, { x: 0, z: 15, angle: 0 });
  carve(game, world, 60, control);
  const top = p.speed,
    x = p.x;
  reel(p, 1, 0, 0.62, 3.4);
  carve(game, world, 18, control);
  // Thrown to the right while still running on.
  assert.ok(p.x - x > 0.3);
  assert.ok(p.speed > top * 0.55);
  assert.ok(-p.vz > top * 0.4);
  carve(game, world, 60, control);
  assert.equal(p.reel, 0);
  assert.ok(p.speed > top * 0.97);
});

test('a pivot alongside another runner leaves room to slide without a tail launch', () => {
  const game = newRound(),
    world = arena(ice);
  const [doux, mort] = game.players;
  Object.assign(doux, { x: 0, z: 5, angle: 0, vz: -5 });
  Object.assign(mort, { x: 0.59, z: 5, angle: 0 });
  game.think = 10;
  for (let i = 0; i < 18; i++) {
    tick(game, world, { x: 1, z: -1 }, dt);
    assert.ok(contact(doux, mort).gap >= -1e-5);
    assert.ok(Math.max(doux.speed, mort.speed) < 9);
  }
  assert.ok(doux.z < 4.5);
});

test('the full Fjord connects every bridge, gate and pickup site', () => {
  const world = arena(field);
  assert.equal(bridges.length, 5);
  for (const b of bridges) {
    const horizontal = b.width > b.depth,
      half = Math.max(b.width, b.depth) / 2;
    for (const lane of [-0.34, 0.34]) {
      for (let t = -half + 0.01; t < half; t += 0.1) {
        const p = { x: b.x + (horizontal ? t : lane), z: b.z + (horizontal ? lane : t) };
        assert.ok(ground(p) > 0);
        assert.ok(!field.icy(p));
        assert.ok(field.edge(p.x, p.z).distance > radius);
        assert.ok(field.walls.every((w) => Math.hypot(w.x - p.x, w.z - p.z) > w.r + radius));
        if (b.high || b.level) {
          const foot = { x: p.x + (horizontal ? 0.1 : 0), z: p.z + (horizontal ? 0 : 0.1) };
          assert.ok(Math.abs(ground(foot) - ground(p)) < 0.1);
        }
      }
    }
    const end = { x: b.x + (horizontal ? half : 0), z: b.z + (horizontal ? 0 : half) };
    if (b.high) assert.ok(ground(b) - ground(end) > 0.8);
  }
  for (const goal of [...bridges, ...gates, ...pickupSites]) {
    let from = { x: 0, z: 0 };
    for (let i = 0; i < 80 && from !== goal; i++) {
      const via = world.path(from, goal);
      assert.equal(world.clearance(from, via, radius - 0.01), 1);
      from = via;
    }
    assert.equal(from, goal);
  }
});

test('crossing a portal does not add a huge stride or bounce back on cooldown expiry', () => {
  const game = newRound(12),
    world = arena(field),
    [p] = game.players;
  Object.assign(p, gates[0]);
  game.think = 10;
  for (let i = 0; i < 9; i++) tick(game, world, idle, dt);
  assert.ok(p.entering > 0 && p.entering < 1);
  assert.equal(p.x, gates[0].x);
  for (let i = 0; i < 12; i++) tick(game, world, idle, dt);
  assert.ok(p.warp > 0 && !p.entering);
  assert.equal(p.x, gates[1].x);
  for (let i = 0; i < 230; i++) tick(game, world, idle, dt);
  assert.equal(p.x, gates[1].x);
  assert.equal(p.z, gates[1].z);
  assert.equal(p.phase, 0);
});

test('both angled portals carry momentum through the opening, and cancel if an exit becomes occupied', () => {
  const world = arena(field);
  for (const [index, g] of gates.entries()) {
    const game = newRound(12),
      [d, m] = game.players;
    game.think = 10;
    const exit = gates[1 - index];
    const x = -Math.sin(g.yaw),
      z = -Math.cos(g.yaw);
    Object.assign(d, { x: g.x - 1.3 * x, z: g.z - 1.3 * z, angle: -g.yaw });
    for (let i = 0; i < 50 && !d.warp; i++) tick(game, world, { x, z }, dt);
    assert.ok(d.warp > 0);
    assert.ok(Math.abs(d.vx * Math.cos(exit.yaw) - d.vz * Math.sin(exit.yaw)) < 1e-5);
    assert.ok(Math.hypot(d.vx, d.vz) > 4);
    assert.equal(d.speed, 0);
    Object.assign(d, { x: g.x, z: g.z, vx: 0, vz: 0, exit: -1, warp: 0 });
    game.field.state.gateUntil = 0;
    tick(game, world, idle, dt);
    assert.ok(d.entering > 0);
    game.think = 10;
    game.waypoint = null;
    Object.assign(m, { x: exit.x, z: exit.z, vx: 0, vz: 0 });
    for (let i = 0; i < 25; i++) tick(game, world, idle, dt);
    assert.equal(d.x, g.x);
    assert.equal(d.warp, 0);
  }
});

test('the egg sits in a level ice basin below every high route', () => {
  const world = arena(field);
  assert.ok(Math.abs(ground({ x: 0, z: 0 })) < 0.1 && world.icy({ x: 0, z: 0 }));
  for (const x of [-15, 0, 15]) assert.ok(Math.abs(ground({ x, z: 0 })) < 0.25);
  for (const t of tablelands) assert.ok(t.top > 1.5);
  assert.ok(tablelands.filter((t) => t.icy).every((t) => t.ramps.length >= 3));
  assert.ok(fences.length > 10);
});

test('Super Speed lengthens the stride and respects cooldown', () => {
  const game = newRound(12),
    world = arena(ice),
    [p] = game.players;
  for (let i = 0; i < 60; i++) tick(game, world, { x: 1, z: 0, power: true }, dt);
  assert.ok(p.speed > 9.8 && p.speed / p.stride < 2.9);
  for (let i = 0; i < 100; i++) tick(game, world, { x: 1, z: 0, power: true }, dt);
  assert.equal(p.power, 0);
  assert.ok(p.cooldown > 7 && p.cooldown < 7.5);
});

test('Mort’s forward blast knocks back and slows; shell blocks the effect', () => {
  const world = arena(ice);
  for (const protectedRunner of [false, true]) {
    const game = newRound(12),
      [d, m] = game.players;
    game.owner = 1;
    Object.assign(d, { x: 0, z: 2.4, angle: 0 });
    Object.assign(m, { x: 0, z: 0, angle: Math.PI });
    if (protectedRunner) game.field.state.bags[0] = { held: 'shell', until: 0 };
    tick(game, world, { ...idle, item: true }, dt);
    assert.equal(m.cooldown, 7.5);
    assert.equal(d.slow > 0, !protectedRunner);
    assert.equal(d.vz > 0, !protectedRunner);
  }
});

test('feather grips ice, pepper boosts the gallop, and hourglass triples recharge', () => {
  const world = arena(ice);
  const choices = /** @type {const} */ (['feather', 'pepper', 'hourglass']);
  for (const item of choices) {
    const game = newRound(12),
      [p] = game.players;
    game.field.state.bags[0] = { held: item, until: 0 };
    p.cooldown = 9;
    for (let i = 0; i < 45; i++) tick(game, world, { x: 1, z: 0, item: i === 0 }, dt);
    assert.equal(p.active, item);
    assert.ok(Math.abs(p.cooldown - (item === 'hourglass' ? 7.5 : 8.5)) < 1e-6);
    assert.ok(Math.abs(p.speed * pixelsPerUnit - 504 * 1.32 * 1.3 * (item === 'pepper' ? 1.32 : 1)) < 7);
    const start = p.x;
    for (let i = 0; i < 24; i++) tick(game, world, idle, dt);
    assert.equal(p.x - start < 0.2, item === 'feather');
  }
});

test('magnet extends deliberate grabs but cannot bypass egg protection', () => {
  const game = newRound(12),
    world = arena(ice),
    [d, m] = game.players;
  Object.assign(game, { think: 10, owner: 1, lock: 0.1 });
  Object.assign(d, { x: 0, z: 2.91, angle: 0 });
  Object.assign(m, { x: 0, z: 0, angle: Math.PI / 2 });
  game.field.state.bags[0] = { held: 'magnet', until: 0 };
  tick(game, world, { ...idle, item: true, grab: true }, dt);
  assert.ok(contact(d, m).gap > 0);
  assert.equal(game.owner, 1);
  for (let i = 0; i < 10; i++) tick(game, world, idle, dt);
  assert.ok(game.canGrab && !game.duel);
  tick(game, world, { ...idle, grab: true }, dt);
  for (let i = 0; i < 30; i++) tick(game, world, idle, dt);
  assert.equal(game.owner, 0);
});

test('collect and use a dash once, stopping at ten tiles or the first obstacle', () => {
  for (const blocked of [false, true]) {
    const game = newRound(12),
      [p] = game.players;
    Object.assign(p, { x: 0, z: 5, angle: 0 });
    game.field.points[0] = { ...pixels(p), spawns: [{ start: 0, end: 1500, item: 'dash' }] };
    const world = arena({ ...ice, posts: blocked ? [{ x: 0, z: 3, r: 0.4 }] : [] });
    tick(game, world, idle, dt);
    assert.equal(p.held, 'dash');
    for (let i = 0; i < 45; i++) tick(game, world, { ...idle, item: i === 0 }, dt);
    assert.equal(p.held, '');
    assert.ok(Math.abs(p.z - (blocked ? 3.4 + radius : 5 - 320 / pixelsPerUnit)) < 1e-6);
  }
});

test('Icequake warns, freezes only on the eruption and thaws', () => {
  const game = newRound(12),
    world = arena(ice),
    [p] = game.players;
  game.field.schedule = [{ name: 'Meteor shower', start: 0 }];
  game.field.faults = [{ at: 1500, line: [pixels(p)] }];
  for (let i = 0; i < 130; i++) tick(game, world, idle, dt);
  assert.equal(p.freeze, 0);
  for (let i = 0; i < 10; i++) tick(game, world, idle, dt);
  assert.ok(p.freeze > 0);
  for (let i = 0; i < 70; i++) tick(game, world, idle, dt);
  assert.equal(p.freeze, 0);
});

test('every ramp climbs to its top, and no cliff can be climbed from below', () => {
  const world = arena(field);
  for (const t of tablelands)
    for (const r of t.ramps) {
      const game = newRound(12);
      game.think = 10;
      const p = game.players[0];
      Object.assign(p, {
        x: r.foot.x - r.ax * 0.5,
        z: r.foot.z - r.az * 0.5,
        angle: Math.atan2(r.ax, -r.az),
      });
      for (let i = 0; i < 260 && onRamp(r, p.x, p.z).along < 1.15; i++)
        tick(game, world, { x: r.ax, z: r.az }, dt);
      assert.ok(onRamp(r, p.x, p.z).along >= 1.15, `${t.name} ramp at ${r.foot.x},${r.foot.z}`);
      // Tops swell and dip a little, never more than a fifth of a unit.
      assert.ok(ground(p) > t.top - 0.25);
    }
  let faces = 0;
  for (const l of ledges) {
    const len = Math.hypot(l.bx - l.ax, l.bz - l.az);
    if (len < 1.2) continue;
    const mx = (l.ax + l.bx) / 2,
      mz = (l.az + l.bz) / 2;
    if (field.edge(mx + l.nx * 3, mz + l.nz * 3).distance < 0.5) continue;
    const game = newRound(12);
    game.think = 10;
    const p = game.players[0];
    Object.assign(p, { x: mx + l.nx * 3, z: mz + l.nz * 3, angle: Math.atan2(-l.nx, l.nz) });
    const below = ground(p);
    for (let i = 0; i < 200; i++) {
      tick(game, world, { x: -l.nx, z: -l.nz }, dt);
      assert.ok(ground(p) < below + 0.45 || (p.x - l.ax) * l.nx + (p.z - l.az) * l.nz > 0);
    }
    assert.ok((p.x - l.ax) * l.nx + (p.z - l.az) * l.nz > 0.2);
    // Mort's routes may drop off the same edge but never climb it.
    const top = { x: mx - l.nx * 1.5, z: mz - l.nz * 1.5 },
      foot = { x: mx + l.nx * 1.5, z: mz + l.nz * 1.5 };
    assert.ok(world.clearance(foot, top, radius) < 1);
    faces++;
  }
  assert.ok(faces >= 40);
});

test('a runner leaps off a cliff edge, falls under gravity and lands running', () => {
  const world = arena(field);
  // The tallest stretch of basalt cliff.
  const drop = (l) => l.top - ground({ x: (l.ax + l.bx) / 2 + l.nx * 3, z: (l.az + l.bz) / 2 + l.nz * 3 });
  const l = ledges
    .filter((l) => !l.ice && Math.hypot(l.bx - l.ax, l.bz - l.az) > 1.2)
    .sort((a, b) => drop(b) - drop(a))[0];
  const mx = (l.ax + l.bx) / 2,
    mz = (l.az + l.bz) / 2;
  const game = newRound(12);
  game.think = 10;
  const p = game.players[0];
  Object.assign(p, { x: mx - l.nx * 2.5, z: mz - l.nz * 2.5, angle: Math.atan2(l.nx, -l.nz) });
  const high = ground(p);
  let peak = 0,
    landed = 0;
  for (let i = 0; i < 120; i++) {
    tick(game, world, { x: l.nx, z: l.nz }, dt);
    peak = Math.max(peak, p.fall);
    landed = Math.max(landed, p.landing);
    // The body never sinks into the ground, never snaps below its last height.
    assert.ok(p.y >= ground(p) - 1e-6);
  }
  assert.ok(high - ground(p) > 2.5);
  assert.ok(peak > 1.5);
  assert.ok(landed > 0.3);
  assert.equal(p.fall, 0);
  assert.ok(p.speed > 4);
});

test('no spot on the map is a dead end: every 10-unit neighbourhood has two ways out', () => {
  const world = arena(field);
  const out = new Map();
  for (const n of world.nodes) for (const m of n.into) out.set(m, [...(out.get(m) ?? []), n]);
  const traps = [];
  for (const c of world.nodes) {
    if (Math.round(c.x) % 2 || Math.round(c.z) % 2) continue;
    const seen = new Set([c]),
      queue = [c],
      angles = [];
    for (const n of queue) {
      const d = Math.hypot(n.x - c.x, n.z - c.z);
      if (d >= 8.5) angles.push(Math.atan2(n.z - c.z, n.x - c.x));
      if (d >= 10) continue;
      for (const m of out.get(n) ?? [])
        if (!seen.has(m)) {
          seen.add(m);
          queue.push(m);
        }
    }
    angles.sort((a, b) => a - b);
    const gaps = angles
      .map((a, i) => (i + 1 < angles.length ? angles[i + 1] : angles[0] + 2 * Math.PI) - a)
      .filter((g) => g > 0.45);
    const cover = angles.length ? 2 * Math.PI - gaps.reduce((s, g) => s + g, 0) : 0;
    // A single way out narrower than 130 degrees is a cove; a coastal bend is wider.
    if (gaps.length <= 1 && cover < 2.27) traps.push(`${c.x},${c.z}`);
  }
  assert.deepEqual(traps, []);
});

test('Isklyfta is a field of narrow, interleaved crevices, every one of them reachable', () => {
  const world = arena(field);
  assert.ok(iceBlocks.length >= 12);
  const open = [];
  for (let x = -5; x < 40; x += 1.5)
    for (let z = -60; z < -20; z += 1.5)
      if (inField(x, z) < 0.8 && field.edge(x, z).distance > radius + 0.1) open.push({ x, z });
  // Mostly tight: the typical spot has a wall within a body length or two.
  const room = open.map((p) => field.edge(p.x, p.z).distance).sort((a, b) => a - b);
  assert.ok(room[Math.floor(room.length / 2)] < 1.3);
  // And all of it is reachable from the open snow south of the field.
  for (const goal of open) {
    let from = { x: 17, z: -22 };
    for (let i = 0; i < 60 && from !== goal; i++) from = world.path(from, goal);
    assert.equal(from, goal, `${goal.x},${goal.z}`);
  }
});
