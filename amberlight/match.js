// Ground-plane coordinates match the art, +Y up and north along -Z.
export const radius = 0.56,
  limit = 13.5,
  duration = 45;
const speed = 5.75,
  stride = 3.25;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function arena({ banks, trees, posts, drifts }) {
  const walls = [...banks, ...trees, ...posts];
  function ground({ x, z }) {
    let height = 0;
    for (const d of drifts) {
      const q = 1 - ((x - d.x) / d.w) ** 2 - ((z - d.z) / d.d) ** 2;
      if (q > 0) height = Math.max(height, (d.h + 0.28) * Math.sqrt(q) - 0.28);
    }
    for (const [gx, gz, a] of [
      [-2.5, -10.05, 0.13],
      [-5.2, 12.6, Math.PI],
    ]) {
      const dx = x - gx,
        dz = z - gz;
      const u = Math.abs(dx * Math.cos(a) - dz * Math.sin(a));
      const v = Math.abs(dx * Math.sin(a) + dz * Math.cos(a));
      height = Math.max(height, clamp(Math.min((3.84 - u) * 0.61, (1.92 - v) * 0.43), 0, 0.5));
    }
    return height;
  }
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
        if (Math.abs(p[k]) > limit - radius) {
          p[k] = Math.sign(p[k]) * (limit - radius);
          p[v] = 0;
        }
      }
    }
  }
  // First circle hit on a segment, shared by camera pull-in and pursuit.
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
  for (let z = -12; z <= 12; z += 1.5)
    for (let x = -12; x <= 12; x += 1.5) {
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
    if (clearance(a, b, radius) === 1) return b;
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
    players: [racer(-2.01, 5.58, 0.405), racer(3.63, -0.58, -2.125)],
    think: 0.85,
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
      const lead = Math.min(0.32, distance(player, mort) * 0.04);
      target = { x: player.x + player.vx * lead, z: player.z + player.vz * lead };
      if (world.clearance(player, target, radius) < 1) target = player;
    } else if (round.owner === 1) {
      if (!round.escape || distance(mort, round.escape) < 1.65 || distance(player, round.escape) < 3) {
        const spots = [
          [-5, -2],
          [1, -8],
          [7, 1],
          [3, 8],
          [-5, 6],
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
  return w
    ? { x: w.x - mort.x, z: w.z - mort.z, sprint: round.owner === 0 && distance(player, mort) > 5 }
    : { x: 0, z: 0 };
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
    const ice = world.ground(p) < 0.01;
    if (p.energy > 0.3) p.tired = false;
    p.boost = !!(sprint && mag > 0.1 && !p.tired);
    p.energy = clamp(p.energy + dt * (p.boost ? -0.45 : 0.21), 0, 1);
    if (!p.energy) p.tired = true;
    const pace = speed * (i === 1 ? 0.935 : 1) * (round.owner === i ? 0.91 : 1) * (p.boost ? 1.58 : 1);
    const scale = pace / Math.max(mag, 1);
    const grip = 1 - Math.exp(-dt * (ice ? (mag ? 4.9 : 2.45) : 15));
    p.vx += (x * scale - p.vx) * grip;
    p.vz += (z * scale - p.vz) * grip;
    const oldX = p.x,
      oldZ = p.z;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    world.resolve(p);
    p.speed = Math.hypot(p.x - oldX, p.z - oldZ) / dt;
    const target = p.speed > 0.16 ? Math.atan2(p.vx, -p.vz) : p.angle;
    const da = clamp(wrap(target - p.angle), -dt * 10, dt * 10);
    p.angle = wrap(p.angle + da);
    p.turn += (da / dt - p.turn) * (1 - Math.exp(-dt * 10));
    if (!ice || mag > 0.1) p.phase = (p.phase + (p.speed * dt) / stride) % 1;
  });
  const d = distance(you, bot);
  let next = round.owner;
  if (next < 0) {
    const a = distance(you, round.egg),
      b = distance(bot, round.egg);
    if (Math.min(a, b) <= 1.14) next = a <= b ? 0 : 1;
  } else if (d <= radius * 2 + 0.07 && round.lock <= 0 && round.separated) next = 1 - next;
  if (next !== round.owner) {
    round.owner = next;
    round.think = 0;
    round.escape = null;
    round.lock = 1.25;
    round.separated = false;
    const loser = round.players[1 - next];
    if (d < 1.6 && d > 0) {
      const winner = round.players[next];
      loser.vx = (7 * (loser.x - winner.x)) / d;
      loser.vz = (7 * (loser.z - winner.z)) / d;
    }
  }
  if (d > 1.47) round.separated = true;
  if (d < 2 * radius) {
    const push = radius - d / 2;
    const x = d ? (bot.x - you.x) / d : 1,
      z = d ? (bot.z - you.z) / d : 0;
    you.x -= push * x;
    you.z -= push * z;
    bot.x += push * x;
    bot.z += push * z;
    world.resolve(you);
    world.resolve(bot);
  }
  if (next >= 0) round.players[next].score += dt;
}
