import { bounds, pixelsPerUnit, spread } from './terrain.js';
import { collide } from './contact.js';
import { actions, crossGate, fieldState, usePowers } from './powers.js';
import { items } from '../server/src/plains';
import { contest, defense, challenge } from './duel.js';
import { steering, steerRunner, cutMotion } from './turn.js';

// Match the 2D Fjord's 64px body, 504px/s Doux and 1280px reference view.
// The foot radius is for terrain navigation; runners use their oriented outlines.
export { pixelsPerUnit };
export const radius = 32 / pixelsPerUnit;
export { modelScale } from './contact.js';
export const duration = 45;
const speed = (4.2 * 120) / pixelsPerUnit;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth01 = (t) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function arena({
  banks = [],
  trees = [],
  posts = [],
  ground,
  icy,
  walls = [...banks, ...trees, ...posts],
  edge = null,
  iceFace = null,
  paths = [],
}) {
  function resolve(p) {
    for (let i = 0; i < 3; i++) {
      if (edge) {
        const { distance, nx, nz } = edge(p.x, p.z);
        if (distance < radius) {
          p.x += (radius - distance) * nx;
          p.z += (radius - distance) * nz;
          const inward = Math.min(0, p.vx * nx + p.vz * nz);
          p.vx -= inward * nx;
          p.vz -= inward * nz;
        }
      }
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
    // The signed distance to the closest shoreline bounds each safe step.
    if (edge)
      for (let t = 0; t < stop; ) {
        const free = edge(a.x + (t * dx) / len, a.z + (t * dz) / len).distance - width;
        if (free < -0.001) return t / len;
        t += Math.max(0.09, free);
      }
    return stop / len;
  }
  // A small visibility graph gives Mort routes around both horns and the trees.
  const nodes = [],
    grid = new Map();
  const cell = edge ? 0.75 : 1.5;
  for (let z = -Math.floor((bounds.z - radius) / cell) * cell; z <= bounds.z - radius; z += cell)
    for (let x = -Math.floor((bounds.x - radius) / cell) * cell; x <= bounds.x - radius; x += cell) {
      const node = { x, z, edges: [] };
      if (
        (!edge || edge(x, z).distance > radius + 0.055) &&
        walls.every((o) => distance(o, node) > o.r + radius + 0.06)
      ) {
        for (const [dx, dz] of [
          [-1, 0],
          [-1, -1],
          [0, -1],
          [1, -1],
        ]) {
          const b = grid.get(`${x + dx * cell},${z + dz * cell}`);
          if (b && clearance(node, b, radius) === 1) {
            b.edges.push(node);
            node.edges.push(b);
          }
        }
        grid.set(`${x},${z}`, node);
        nodes.push(node);
      }
    }
  function path(a, b) {
    // A target pressed against a wall can be a few millimetres inside
    // the clearance margin. Don't stop at the last node before a grab.
    if (clearance(a, b, radius - 0.01) === 1) return b;
    let start,
      goal,
      sa = 3,
      sb = 3;
    for (const n of nodes) {
      n.prev = null;
      if (distance(a, n) < sa && clearance(a, n, radius - 0.01) === 1) {
        start = n;
        sa = distance(a, n);
      }
      if (distance(b, n) < sb && clearance(b, n, radius - 0.01) === 1) {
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
  return { walls, resolve, ground, icy, clearance, path, paths, edge, iceFace };
}

function racer(x, z, angle) {
  return {
    ...actions(),
    ...defense(),
    ...steering(),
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
    effort: 0,
  };
}
export function newRound(seed = Math.floor(Math.random() * 2 ** 32)) {
  return {
    ...contest(seed),
    field: fieldState(seed),
    time: duration,
    owner: -1,
    lock: 0,
    egg: { x: 0, z: 0 },
    players: [
      racer(-Math.sin(0.37) * 7.55 * spread, Math.cos(0.37) * 7.55 * spread, 0.37),
      racer(6.41 * spread, -1.42 * spread, -1.88),
    ],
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
          [-20, -4],
          [-4, -10],
          [20, 3],
          [8, -6],
          [-17, 4],
          [5, 11],
          [-10, 9],
          [0, 0],
          [-7, 2],
        ];
        let best = -Infinity;
        for (const [u, v] of spots) {
          const x = u * spread,
            z = v * spread;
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
    const { x, z } = world.path(mort, target);
    round.waypoint = { x, z };
  }
  const w = round.waypoint;
  if (!w) return { x: 0, z: 0 };
  const range = Math.max(0.16, distance(mort, w));
  return {
    x: (w.x - mort.x) / range,
    z: (w.z - mort.z) / range,
  };
}

export function tick(round, world, input, dt) {
  if (round.time <= 0) return;
  dt = Math.min(dt, round.time);
  round.time -= dt;
  round.lock -= dt;
  const [you, bot] = round.players;
  const command = input.yaw === undefined ? input : steerRunner(you, input, world, dt);
  const commands = [command, steer(round, world, dt)];
  usePowers(round, world, commands, dt);
  round.players.forEach((p, i) => {
    const { x, z } = commands[i],
      mag = Math.hypot(x, z);
    p.oldX = p.x;
    p.oldZ = p.z;
    p.oldAngle = p.angle;
    p.dashStep = 0;
    if (p.entering) return;
    const skating = world.icy(p);
    const ice = skating && p.active !== 'feather';
    p.driving = mag > 0.001;
    const powered = i === 0 && p.power > 0;
    const pepper = p.active === 'pepper';
    const pace =
      (i === 1 ? (4 * 118) / pixelsPerUnit : speed) *
      1.32 *
      p.cutPace *
      (round.owner === i ? 0.86 : 1) *
      (powered ? 1.48 : pepper ? 1.32 : 1) *
      // Pace returns gradually after a blast instead of snapping back.
      (p.slow ? 1 - 0.6 * smooth01(p.slow / 1.2) : 1) *
      (skating ? 1.3 : 1);
    const length = Math.max(mag, 1);
    const rise =
      mag > 0
        ? world.ground({ x: p.x + (x / length) * 0.75, z: p.z + (z / length) * 0.75 }) - world.ground(p)
        : 0;
    const scale = (pace * (1 - clamp(rise * 0.38, -0.11, 0.11))) / length;
    // Keep the 2D response curves even at the faster gallop.
    const reversing = p.vx * x + p.vz * z < 0;
    const response = ice ? (i === 0 ? (reversing ? 19 : 13) : 7) : i === 0 ? 64 : reversing ? 40 : 32;
    const cutting = i === 0 && cutMotion(p, pace, ice, dt, world);
    const traction = p.skid ? response + ((ice ? 5 : 7) - response) * p.skid : response;
    // A stagger owns the velocity below; normal grip would erase the blow.
    const staggered = p.reel > 0 && p.reelPush > 0 && !p.knock && !p.freeze;
    const grip = cutting || staggered ? 0 : 1 - Math.exp(-dt * (p.driving ? traction : ice ? 4 : 40));
    const before = Math.hypot(p.vx, p.vz);
    p.vx += (x * scale - p.vx) * grip;
    p.vz += (z * scale - p.vz) * grip;
    // Running from ice onto snow (or out of a boost) eases down to the new
    // pace instead of braking in a frame. Stops and reversals stay sharp.
    const after = Math.hypot(p.vx, p.vz);
    if (i === 0 && p.driving && !reversing && !cutting && after < before - 8 * dt) {
      const keep = (before - 8 * dt) / after;
      p.vx *= keep;
      p.vz *= keep;
    }
    if (p.freeze || p.knock || p.stumble) p.dashLeft = 0;
    if (p.freeze) p.vx = p.vz = 0;
    else if (p.knock) {
      p.vx = (p.knockX * p.force * p.knock) / 0.32;
      p.vz = (p.knockZ * p.force * p.knock) / 0.32;
    } else if (p.dashLeft > 0) {
      const dash = Math.min(p.dashLeft / dt, ((320 / pixelsPerUnit) * 1000) / items.dash.ms);
      p.dashStep = dash * dt;
      p.vx = p.dashX * dash;
      p.vz = p.dashZ * dash;
      p.driving = true;
    } else if (p.reel > 0 && p.reelPush) {
      // A stagger: thrown sideways first, then catching the balance. The push
      // fades, grip and pace come back, and the old momentum is never zeroed.
      const u = 1 - p.reel / p.reelTime;
      const shove = p.reelPush * (1 - smooth01(u / 0.55));
      const footing = 0.62 + 0.38 * smooth01((u - 0.3) / 0.7);
      const response = 1 - Math.exp(-dt * (5 + 27 * smooth01((u - 0.15) / 0.7)));
      p.vx += (x * scale * footing + shove * p.reelX - p.vx) * response;
      p.vz += (z * scale * footing + shove * p.reelZ - p.vz) * response;
      p.driving = true;
    }
    if (!p.driving && Math.hypot(p.vx, p.vz) < 0.045) p.vx = p.vz = 0;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    world.resolve(p);
    // Face the intended travel before testing the outlines. A collision
    // correction must not turn a stopped runner around on the next frame.
    const dx = p.x - p.oldX,
      dz = p.z - p.oldZ;
    let target = Math.hypot(dx, dz) > dt * 0.09 ? Math.atan2(dx, -dz) : p.angle;
    // While drifting the body swings to the new heading ahead of the travel.
    // Coming out of a drift it keeps facing the new heading while the old
    // momentum is still being bled off.
    if (cutting || (i === 0 && p.cut && !p.cut.wall && p.skid > 0)) target = p.cut.target;
    // Turn the body to a new heading over several frames, gentler in a wall jump.
    const pivot = dt * (cutting ? (p.cut?.wall ? 9 : 15) : p.skid ? 10 : 34);
    p.angle += clamp(wrap(target - p.angle), -pivot, pivot);
  });
  crossGate(round, world);
  if (you.gateTurn) you.course = null;
  // Up on a wall or in the air, the runner passes over the other one.
  if (you.air < 0.25) collide(you, bot, world, dt);
  challenge(round, world, input, dt);
  // Animate the resolved travel, including wall slides and player separation.
  for (const p of round.players) {
    const dx = p.x - p.oldX,
      dz = p.z - p.oldZ;
    const travel = Math.hypot(dx, dz);
    if (p.dashStep) {
      const forward = dx * p.dashX + dz * p.dashZ;
      p.dashLeft = forward < p.dashStep - 1e-6 ? 0 : Math.max(0, p.dashLeft - p.dashStep);
      if (p.dashLeft < 1e-6) {
        p.dashLeft = 0;
        p.vx = p.vz = 0;
      }
    }
    const da = p.angle - p.oldAngle;
    p.angle = wrap(p.angle);
    p.turn += (clamp(da / dt, -8, 8) - p.turn) * (1 - Math.exp(-dt * 14));
    p.speed = travel / dt;
    p.ice = world.icy(p);
    const heavy = p === bot;
    const bound = p.driving ? clamp((p.speed - 1.6) / 3.35, 0, 1) * (1 - p.skid) : 0;
    p.effort += (bound - p.effort) * (1 - Math.exp(-dt * 11));
    // At speed add airborne distance, rather than accelerating the foot cycle.
    const cadence = (heavy ? 2.04 : 2.52) - 0.23 * p.effort;
    const length = Math.max(heavy ? 1.6 : 1.34, p.speed / cadence);
    p.stride = Math.max(
      p.speed / (cadence + 0.15),
      p.stride + (length - p.stride) * (1 - Math.exp(-dt * 18)),
    );
    // Coast with shorter catch steps instead of locking both feet in place.
    const jog = (travel / p.stride) * (!p.driving && p.ice ? 0.65 : 1);
    // Braced feet hold still through the slide, then spin in place.
    // A stagger stumbles through quick, short catch-steps.
    const fumble = p.reel > 0 ? Math.min(1, (2 * p.reel) / p.reelTime) : 0;
    p.phase = (p.phase + jog * (1 - p.skid) + dt * (7.5 * p.spin + 3.5 * fumble)) % 1;
  }
  if (round.owner >= 0) round.players[round.owner].score += dt;
}
