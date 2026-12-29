import { bounds, pixelsPerUnit, spawns, hideouts } from './terrain.js';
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
const gravity = 26;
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
  ledges = [],
  fences = [],
}) {
  // Bucket every solid thing so a query only sees what is nearby.
  const size = 4,
    buckets = new Map();
  const key = (i, j) => i * 4096 + j;
  function file(item, x0, z0, x1, z1) {
    for (let i = Math.floor(x0 / size); i <= Math.floor(x1 / size); i++)
      for (let j = Math.floor(z0 / size); j <= Math.floor(z1 / size); j++) {
        const k = key(i, j);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(item);
      }
  }
  for (const o of walls) file({ circle: o }, o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r);
  for (const f of fences) {
    const len = Math.hypot(f.bx - f.ax, f.bz - f.az);
    const seg = { fence: f, dx: (f.bx - f.ax) / len, dz: (f.bz - f.az) / len, len };
    file(
      seg,
      Math.min(f.ax, f.bx) - f.r,
      Math.min(f.az, f.bz) - f.r,
      Math.max(f.ax, f.bx) + f.r,
      Math.max(f.az, f.bz) + f.r,
    );
  }
  for (const l of ledges) {
    const len = Math.hypot(l.bx - l.ax, l.bz - l.az);
    const seg = { ledge: l, dx: (l.bx - l.ax) / len, dz: (l.bz - l.az) / len, len };
    file(seg, Math.min(l.ax, l.bx), Math.min(l.az, l.bz), Math.max(l.ax, l.bx), Math.max(l.az, l.bz));
  }
  let stamp = 0;
  function nearby(x0, z0, x1, z1) {
    stamp++;
    const found = [];
    const m = 1;
    for (let i = Math.floor((x0 - m) / size); i <= Math.floor((x1 + m) / size); i++)
      for (let j = Math.floor((z0 - m) / size); j <= Math.floor((z1 + m) / size); j++)
        for (const item of buckets.get(key(i, j)) ?? [])
          if (item.seen !== stamp) {
            item.seen = stamp;
            found.push(item);
          }
    return found;
  }
  // Signed distance off a cliff line, positive on the low side.
  const low = (l, x, z) => (x - l.ax) * l.nx + (z - l.az) * l.nz;
  function resolve(p) {
    const fromX = p.oldX ?? p.x,
      fromZ = p.oldZ ?? p.z;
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
      for (const item of nearby(p.x - radius, p.z - radius, p.x + radius, p.z + radius)) {
        let ox, oz, r;
        if (item.circle) {
          ({ x: ox, z: oz, r } = item.circle);
        } else {
          const f = item.fence ?? item.ledge;
          const t = clamp((p.x - f.ax) * item.dx + (p.z - f.az) * item.dz, 0, item.len);
          ox = f.ax + item.dx * t;
          oz = f.az + item.dz * t;
          r = item.fence ? item.fence.r : 0;
          if (item.ledge) {
            // A cliff only stops a runner who came from below it.
            const l = item.ledge,
              s = low(l, p.x, p.z);
            if (low(l, fromX, fromZ) < -0.05 || s < -0.45) continue;
            if (t > 0 && t < item.len) {
              if (s >= radius) continue;
              p.x += (radius - s) * l.nx;
              p.z += (radius - s) * l.nz;
              const inward = Math.min(0, p.vx * l.nx + p.vz * l.nz);
              p.vx -= inward * l.nx;
              p.vz -= inward * l.nz;
              continue;
            }
            if (s < 0) continue;
          }
        }
        const d = Math.hypot(p.x - ox, p.z - oz),
          reach = r + radius;
        if (d >= reach) continue;
        if (d === 0) p.x += reach;
        else {
          p.x += ((p.x - ox) * (reach - d)) / d;
          p.z += ((p.z - oz) * (reach - d)) / d;
        }
        const toward = ((p.x - ox) * p.vx + (p.z - oz) * p.vz) / (reach * reach);
        if (toward < 0) {
          p.vx -= toward * (p.x - ox);
          p.vz -= toward * (p.z - oz);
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
  // How far along a -> b a body of `width` gets, as a fraction. Cliffs are
  // one-way: they stop a path climbing them, never one leaping off.
  function clearance(a, b, width) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz);
    if (!len) return 1;
    const ux = dx / len,
      uz = dz / len;
    let stop = len;
    const ray = (ox, oz, r) => {
      const x = ox - a.x,
        z = oz - a.z;
      const along = x * ux + z * uz;
      if (along <= 0) return;
      const across = x * uz - z * ux;
      const q = (r + width) ** 2 - across ** 2;
      if (q > 0) stop = Math.min(stop, Math.max(0, along - Math.sqrt(q)));
    };
    for (const item of nearby(
      Math.min(a.x, b.x) - width,
      Math.min(a.z, b.z) - width,
      Math.max(a.x, b.x) + width,
      Math.max(a.z, b.z) + width,
    )) {
      if (item.circle) {
        ray(item.circle.x, item.circle.z, item.circle.r);
        continue;
      }
      const f = item.fence ?? item.ledge,
        r = item.fence ? item.fence.r : 0;
      // The segment's own normal, and the ray's approach to it.
      const nx = -item.dz,
        nz = item.dx;
      let s0 = (a.x - f.ax) * nx + (a.z - f.az) * nz,
        ds = ux * nx + uz * nz;
      if (item.ledge) {
        const l = item.ledge;
        s0 = low(l, a.x, a.z);
        ds = ux * l.nx + uz * l.nz;
        if (s0 < -0.05 || ds >= 0) continue;
        const t = Math.max(0, (width - s0) / ds);
        if (t >= stop) continue;
        const u = (a.x + ux * t - l.ax) * item.dx + (a.z + uz * t - l.az) * item.dz;
        if (u > -width && u < item.len + width) stop = t;
        continue;
      }
      const reach = r + width;
      ray(f.ax, f.az, r);
      ray(f.bx, f.bz, r);
      const side = Math.sign(s0) || 1;
      if (Math.abs(s0) < reach) {
        const u = (a.x - f.ax) * item.dx + (a.z - f.az) * item.dz;
        if (u >= 0 && u <= item.len && s0 * ds < 0) stop = 0;
        continue;
      }
      if (ds * side >= 0) continue;
      const t = (side * reach - s0) / ds;
      const u = (a.x + ux * t - f.ax) * item.dx + (a.z + uz * t - f.az) * item.dz;
      if (t > 0 && u >= 0 && u <= item.len) stop = Math.min(stop, t);
    }
    // The signed distance to the closest shoreline bounds each safe step.
    if (edge)
      for (let t = 0; t < stop;) {
        const free = edge(a.x + t * ux, a.z + t * uz).distance - width;
        if (free < -0.001) return t / len;
        t += Math.max(0.09, free);
      }
    return stop / len;
  }
  // Did a step from a to b go over a cliff edge from the top?
  function leapt(a, b) {
    for (const item of nearby(
      Math.min(a.x, b.x),
      Math.min(a.z, b.z),
      Math.max(a.x, b.x),
      Math.max(a.z, b.z),
    )) {
      const l = item.ledge;
      if (!l) continue;
      const s0 = low(l, a.x, a.z),
        s1 = low(l, b.x, b.z);
      if (s0 > 0.02 || s1 <= 0.02) continue;
      const t = s0 / (s0 - s1);
      const u = (a.x + (b.x - a.x) * t - l.ax) * item.dx + (a.z + (b.z - a.z) * t - l.az) * item.dz;
      if (u > -0.3 && u < item.len + 0.3) return true;
    }
    return false;
  }
  // A directed route graph: Mort can drop off a cliff but never climb one.
  const nodes = [],
    grid = new Map();
  // Fine enough to thread the narrowest crevice.
  const cell = edge ? 0.75 : 1.5;
  const open = (node) =>
    (!edge || edge(node.x, node.z).distance > radius + 0.055) &&
    nearby(node.x - radius, node.z - radius, node.x + radius, node.z + radius).every((item) => {
      if (item.circle) return distance(item.circle, node) > item.circle.r + radius + 0.06;
      const f = item.fence ?? item.ledge;
      const t = clamp((node.x - f.ax) * item.dx + (node.z - f.az) * item.dz, 0, item.len);
      const d = Math.hypot(node.x - f.ax - item.dx * t, node.z - f.az - item.dz * t);
      if (item.fence) return d > item.fence.r + radius + 0.06;
      return low(item.ledge, node.x, node.z) < 0 || d > radius + 0.06;
    });
  for (let z = -Math.floor((bounds.z - radius) / cell) * cell; z <= bounds.z - radius; z += cell)
    for (let x = -Math.floor((bounds.x - radius) / cell) * cell; x <= bounds.x - radius; x += cell) {
      const node = { x, z, into: [], prev: null };
      if (!open(node)) continue;
      for (const [dx, dz] of [
        [-1, 0],
        [-1, -1],
        [0, -1],
        [1, -1],
      ]) {
        const b = grid.get(`${x + dx * cell},${z + dz * cell}`);
        if (!b) continue;
        if (clearance(node, b, radius) === 1) b.into.push(node);
        if (clearance(b, node, radius) === 1) node.into.push(b);
      }
      grid.set(`${x},${z}`, node);
      nodes.push(node);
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
      if (Math.abs(n.x - a.x) < 3 && Math.abs(n.z - a.z) < 3) {
        const d = distance(a, n);
        if (d < sa && clearance(a, n, radius - 0.01) === 1) {
          start = n;
          sa = d;
        }
      }
      if (Math.abs(n.x - b.x) < 3 && Math.abs(n.z - b.z) < 3) {
        const d = distance(b, n);
        if (d < sb && clearance(n, b, radius - 0.01) === 1) {
          goal = n;
          sb = d;
        }
      }
    }
    if (!start || !goal) return b;
    const queue = [goal];
    goal.prev = goal;
    for (const n of queue) {
      if (n === start) break;
      for (const e of n.into)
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
  return { walls, ledges, fences, resolve, ground, icy, clearance, leapt, path, paths, edge, iceFace, nodes };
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
    // Height of the feet while leaping off an edge (undefined: on the ground).
    y: undefined,
    vy: 0,
    fall: 0,
    landing: 0,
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
    players: [...spawns.map((s) => racer(s.x, s.z, s.angle))],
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
        let best = -Infinity;
        for (const { x, z } of hideouts) {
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
    // Off a cliff edge the runner carries its height and falls; ground that
    // merely slopes away is followed. A wall jump owns the height itself.
    const g = world.ground(p);
    p.landing = Math.max(0, p.landing - dt * 3.5);
    if (p.y === undefined || p.air > 0 || p.y < g) {
      p.y = g;
      p.vy = 0;
    } else if (p.vy || p.y - g > 0.35 || (p.y - g > 0.04 && world.leapt?.({ x: p.oldX, z: p.oldZ }, p))) {
      p.vy -= gravity * dt;
      p.y += p.vy * dt;
      if (p.y <= g) {
        p.landing = Math.min(1, -p.vy / 9);
        p.y = g;
        p.vy = 0;
      }
    } else p.y = g;
    p.fall = p.y - g;
  }
  if (round.owner >= 0) round.players[round.owner].score += dt;
}
