import { bounds } from './terrain.js';
import { collide } from './contact.js';

// Match the 2D Fjord's 64px body, 504px/s Doux and 1280px reference view.
// The foot radius is for terrain navigation; runners use their oriented outlines.
export const pixelsPerUnit = 104;
export const radius = 32 / pixelsPerUnit;
export { modelScale } from './contact.js';
export const duration = 45;
const speed = (4.2 * 120) / pixelsPerUnit;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function arena({ banks, trees, posts, ground }) {
  const walls = [...banks, ...trees, ...posts];
  function resolve(p) {
    for (let i = 0; i < 3; i++) {
      for (const o of walls) {
        const d = distance(o, p),
          r = o.r + radius;
        if (d >= r) continue;
        if (d === 0) p.x += r;
        else {
          p.x += ((p.x - o.x) * (r - d)) / d;
          p.z += ((p.z - o.z) * (r - d)) / d;
        }
        const toward = ((p.x - o.x) * p.vx + (p.z - o.z) * p.vz) / (r * r);
        if (toward < 0) {
          p.vx -= toward * (p.x - o.x);
          p.vz -= toward * (p.z - o.z);
        }
      }
      for (const [k, v] of [
        ['x', 'vx'],
        ['z', 'vz'],
      ]) {
        if (Math.abs(p[k]) > bounds[k] - radius) {
          p[k] = Math.sign(p[k]) * (bounds[k] - radius);
          p[v] = 0;
        }
      }
    }
  }
  // First circle hit on a segment for line-of-sight pursuit.
  function clearance(a, b, width) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz);
    if (!len) return 1;
    let stop = len;
    for (const o of walls) {
      const x = o.x - a.x,
        z = o.z - a.z;
      const along = (x * dx + z * dz) / len;
      if (along <= 0) continue;
      const across = (x * dz - z * dx) / len;
      const q = (o.r + width) ** 2 - across ** 2;
      if (q > 0) stop = Math.min(stop, Math.max(0, along - Math.sqrt(q)));
    }
    return stop / len;
  }
  // A small visibility graph gives Mort routes around both horns and the trees.
  const nodes = [];
  for (let z = -bounds.z + 0.75; z <= bounds.z - radius; z += 1.5)
    for (let x = -bounds.x + 1; x <= bounds.x - radius; x += 1.5) {
      const node = { x, z, edges: [] };
      if (walls.every((o) => distance(o, node) > o.r + radius + 0.14)) {
        for (const b of nodes)
          if (distance(b, node) < 2.2 && clearance(node, b, radius) === 1) {
            b.edges.push(node);
            node.edges.push(b);
          }
        nodes.push(node);
      }
    }
  function path(a, b) {
    // A target pressed against a wall can be a few millimetres inside
    // the clearance margin. Don't stop at the last node before a tag.
    if (clearance(a, b, radius - 0.01) === 1) return b;
    let start,
      goal,
      sa = Infinity,
      sb = Infinity;
    for (const n of nodes) {
      n.prev = null;
      if (distance(a, n) < sa && clearance(a, n, radius) === 1) {
        start = n;
        sa = distance(a, n);
      }
      if (distance(b, n) < sb && clearance(b, n, radius) === 1) {
        goal = n;
        sb = distance(b, n);
      }
    }
    if (!start || !goal) return b;
    const queue = [goal];
    goal.prev = goal;
    for (const n of queue) {
      if (n === start) break;
      for (const e of n.edges)
        if (!e.prev) {
          e.prev = n;
          queue.push(e);
        }
    }
    if (!start.prev) return b;
    let next = start;
    while (next !== goal && clearance(a, next.prev, radius) === 1) next = next.prev;
    return next;
  }
  return { walls, resolve, ground, clearance, path };
}

function racer(x, z, angle) {
  return {
    x,
    z,
    angle,
    vx: 0,
    vz: 0,
    score: 0,
    phase: 0,
    stride: 1.85,
    ice: false,
    driving: false,
    speed: 0,
    turn: 0,
    energy: 1,
    boost: false,
    tired: false,
  };
}
export function newRound() {
  return {
    time: duration,
    owner: -1,
    lock: 0,
    egg: { x: 0.04, z: 0.63 },
    players: [racer(-3.28, 9.2, 0.37), racer(6.41, -1.42, -1.88)],
    think: 0.98,
    waypoint: null,
    escape: null,
  };
}
function steer(round, world, dt) {
  const [player, mort] = round.players;
  round.think -= dt;
  if (round.think <= 0) {
    round.think = 0.14;
    let target = round.egg;
    if (round.owner === 0) {
      const lead = clamp((distance(player, mort) - 1) * 0.04, 0, 0.32);
      target = { x: player.x + player.vx * lead, z: player.z + player.vz * lead };
      if (world.clearance(player, target, radius) < 1) target = player;
    } else if (round.owner === 1) {
      if (!round.escape || distance(mort, round.escape) < 1.65 || distance(player, round.escape) < 3) {
        const spots = [
          [-12, -4],
          [2, -12],
          [12, 1],
          [5, 11],
          [-10, 9],
          [0, 0],
          [-7, 2],
        ];
        let best = -Infinity;
        for (const [x, z] of spots) {
          const s = { x, z },
            d = distance(s, mort);
          if (d < 4) continue;
          const score =
            distance(s, player) -
            0.37 * d -
            (3 * ((player.x - mort.x) * (x - mort.x) + (player.z - mort.z) * (z - mort.z))) /
              (d * distance(player, mort));
          if (score > best) {
            best = score;
            round.escape = s;
          }
        }
      }
      target = round.escape;
    }
    round.waypoint = world.path(mort, target);
  }
  const w = round.waypoint;
  if (!w) return { x: 0, z: 0 };
  const range = Math.max(0.16, distance(mort, w));
  return {
    x: (w.x - mort.x) / range,
    z: (w.z - mort.z) / range,
    sprint: round.owner === 0 && distance(player, mort) > 5,
  };
}

export function tick(round, world, input, dt) {
  if (round.time <= 0) return;
  dt = Math.min(dt, round.time);
  round.time -= dt;
  round.lock -= dt;
  const [you, bot] = round.players;
  const commands = [input, steer(round, world, dt)];
  round.players.forEach((p, i) => {
    const { x, z, sprint } = commands[i],
      mag = Math.hypot(x, z);
    const ice = world.ground(p) === 0;
    p.driving = mag > 0.001;
    if (p.energy > 0.3) p.tired = false;
    const wasBoosting = p.boost;
    p.boost = !!(sprint && p.driving && !p.tired);
    p.energy = clamp(p.energy + dt * (p.boost ? -0.45 : 0.21), 0, 1);
    if (!p.energy) p.tired = true;
    const pace =
      (i === 1 ? (4 * 118) / pixelsPerUnit : speed) *
      (round.owner === i ? 0.9 : 1) *
      (p.boost ? 1.6 : 1) *
      (ice ? 1.3 : 1);
    const scale = pace / Math.max(mag, 1);
    // Same response curves as gameScene's human move. Apply the burst on
    // the first tick instead of waiting for acceleration to catch up.
    const reversing = p.vx * x + p.vz * z < 0;
    const response = ice ? (i === 0 ? 10 : 6) : i === 0 ? 64 : reversing ? 40 : 32;
    const grip = 1 - Math.exp(-dt * (p.driving ? response : ice ? 4 : 40));
    if (!wasBoosting && p.boost && !reversing) {
      // Repeated sprint taps must not compound the previous burst.
      const burst = Math.min(1.6, pace / Math.max(0.01, Math.hypot(p.vx, p.vz)));
      p.vx *= burst;
      p.vz *= burst;
    }
    p.vx += (x * scale - p.vx) * grip;
    p.vz += (z * scale - p.vz) * grip;
    if (!p.driving && Math.hypot(p.vx, p.vz) < 0.045) p.vx = p.vz = 0;
    p.oldX = p.x;
    p.oldZ = p.z;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    world.resolve(p);
    // Face the intended travel before testing the outlines. A collision
    // correction must not turn a stopped runner around on the next frame.
    const dx = p.x - p.oldX,
      dz = p.z - p.oldZ;
    const target = Math.hypot(dx, dz) > dt * 0.09 ? Math.atan2(dx, -dz) : p.angle;
    p.oldAngle = p.angle;
    p.angle += clamp(wrap(target - p.angle), -dt * 34, dt * 34);
  });
  const hit = collide(you, bot, world, dt);
  let next = round.owner;
  if (next < 0) {
    const a = distance(you, round.egg),
      b = distance(bot, round.egg);
    if (Math.min(a, b) <= radius + 0.4) next = a <= b ? 0 : 1;
  } else if (hit.gap <= 1e-6 && round.lock <= 0 && round.separated) next = 1 - next;
  if (next !== round.owner) {
    round.owner = next;
    round.think = 0;
    round.escape = null;
    round.lock = 1.8;
    round.separated = false;
    const loser = round.players[1 - next];
    if (hit.gap <= 1e-6) {
      const push = next === 0 ? 7 : -7;
      loser.vx = hit.x * push;
      loser.vz = hit.z * push;
    }
  }
  if (hit.gap > 0.16) round.separated = true;
  // Animate the resolved travel, including wall slides and player separation.
  for (const p of round.players) {
    const dx = p.x - p.oldX,
      dz = p.z - p.oldZ;
    const travel = Math.hypot(dx, dz);
    const da = p.angle - p.oldAngle;
    p.angle = wrap(p.angle);
    p.turn += (clamp(da / dt, -8, 8) - p.turn) * (1 - Math.exp(-dt * 14));
    p.speed = travel / dt;
    p.ice = world.ground(p) === 0;
    const length = clamp(1.23 + p.speed * 0.13, 1.28, 2.62);
    p.stride += (length - p.stride) * (1 - Math.exp(-dt * 22));
    if (p.driving || !p.ice) p.phase = (p.phase + travel / p.stride) % 1;
  }
  if (next >= 0) round.players[next].score += dt;
}
