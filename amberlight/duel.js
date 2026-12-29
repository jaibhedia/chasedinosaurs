import { MAGNET_REACH } from '../server/src/plains';
import { pixelsPerUnit } from './terrain.js';

export const swipeTime = 0.32,
  recovery = 0.38,
  tailTime = 0.4,
  // When the whip passes through the space behind the runner.
  strikeAt = 0.13;
const reach = 2.65;
const magnet = (p) => (p.active === 'magnet' ? MAGNET_REACH / pixelsPerUnit : 0);
// Nobody grabs, or is grabbed, while up on a wall or in the air.
const ready = (p) =>
  !p.freeze && !p.knock && !p.entering && !p.stumble && !(p.air > 0.25) && !(p.fall > 0.25);

export function contest(seed) {
  return {
    duel: null,
    near: false,
    threat: 0,
    canGrab: false,
    rear: false,
    closeTime: 0,
    defenses: 0,
    pattern: seed % 3,
  };
}
export function defense() {
  return {
    tail: 0,
    tailCooldown: 0,
    tailPending: false,
    guard: 0,
    guardCooldown: 0,
    stumble: 0,
    pushX: 0,
    pushZ: 0,
    side: 1,
    // A reel is the visible stagger after a hit: thrown off balance in a
    // direction, then catching it over reelTime seconds.
    reel: 0,
    reelTime: 1,
    reelX: 0,
    reelZ: 0,
    reelPush: 0,
  };
}
export function canSave(game) {
  const holder = game.players[game.owner];
  return (
    !!holder &&
    ready(holder) &&
    !holder.guardCooldown &&
    game.lock <= 0 &&
    (game.duel ? !game.duel.result : game.near && ready(game.players[1 - game.owner]))
  );
}
function possess(game, index) {
  game.owner = index;
  game.lock = 1.65;
  game.think = game.closeTime = 0;
  game.escape = null;
  game.near = game.canGrab = game.rear = false;
  game.threat = 0;
}
function shove(holder, chaser, tail) {
  const c = Math.cos(holder.angle),
    s = Math.sin(holder.angle);
  const side = (chaser.x - holder.x) * c + (chaser.z - holder.z) * s < 0 ? -1 : 1;
  holder.side = side;
  if (chaser.active === 'shell') return;
  // A short loss of control (no grab, no dash), inside a longer stagger
  // that bends the runner off its line without stopping it.
  chaser.stumble = tail ? 0.22 : 0.16;
  chaser.pushX = c * side;
  chaser.pushZ = s * side;
  reel(chaser, c * side, s * side, tail ? 0.62 : 0.48, tail ? 3.4 : 2.6);
  chaser.dashLeft = 0;
}
// Tail angle across the swipe, v from 0 to 1: cock away, whip through toward
// the pursuer, overshoot and settle. Positive swings toward the pursuer.
export function tailWhip(v) {
  const step = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return (
    -0.85 * step(0, 0.22, v) * (1 - step(0.22, 0.36, v)) + 1.75 * step(0.22, 0.48, v) * (1 - step(0.55, 1, v))
  );
}
export function reel(p, x, z, time, push) {
  p.reel = p.reelTime = time;
  p.reelX = x;
  p.reelZ = z;
  p.reelPush = push;
  // The blow itself: an instant sideways shove on top of the momentum, which
  // the stagger then carries and bleeds off.
  p.vx += x * push * 0.8;
  p.vz += z * push * 0.8;
}

// A press starts a visible reach, not an immediate transfer. Both competitors
// have the same save window. Mort reacts to some visible attacks after 220 ms.
export function challenge(game, world, input, dt) {
  const { players, owner } = game;
  for (const p of players)
    for (const key of ['tail', 'tailCooldown', 'guard', 'guardCooldown', 'stumble', 'reel'])
      p[key] = Math.max(0, p[key] - dt);
  if (owner < 0) {
    let best = Infinity;
    for (const [i, p] of players.entries()) {
      const d = Math.hypot(p.x - game.egg.x, p.z - game.egg.z);
      if (d < best && d <= 32 / pixelsPerUnit + 0.4 + magnet(p) && ready(p)) {
        best = d;
        possess(game, i);
      }
    }
    return;
  }
  const holder = players[owner],
    chaser = players[1 - owner];
  const x = chaser.x - holder.x,
    z = chaser.z - holder.z,
    d = Math.hypot(x, z);
  const visible = d < 6.5 && !holder.entering && !chaser.entering && world.clearance(holder, chaser, 0) === 1;
  const range = reach + magnet(chaser);
  let duel = game.duel;
  if (duel) {
    duel.age += dt;
    if (duel.age >= swipeTime + recovery) game.duel = duel = null;
  }
  const level = visible && Math.abs(world.ground(holder) - world.ground(chaser)) < 1.55;
  game.threat = owner === 0 && visible && game.lock <= 0 ? Math.min(1, (6.5 - d) / (6.5 - range)) : 0;
  game.near = level && d < range + 0.91;
  game.rear =
    level &&
    d < 3.05 &&
    -x * Math.sin(holder.angle) + z * Math.cos(holder.angle) > d * 0.72 &&
    ready(holder) &&
    ready(chaser) &&
    !holder.tailCooldown &&
    !duel;
  game.canGrab =
    level &&
    d <= range &&
    !duel &&
    game.lock <= 0 &&
    ready(chaser) &&
    !(holder.air > 0.25) &&
    !(holder.fall > 0.25);
  game.closeTime = game.canGrab ? game.closeTime + dt : 0;
  if (game.rear && (owner === 0 ? input.tail : game.closeTime > 0.19 && game.defenses % 3 === 1)) {
    holder.tail = tailTime;
    holder.tailCooldown = 4.5;
    holder.tailPending = true;
    game.rear = false;
  }
  // The blow lands as the tail sweeps through, not on the press. A pursuer
  // that has already dropped out of reach by then is missed.
  if (holder.tailPending && holder.tail <= tailTime - strikeAt) {
    holder.tailPending = false;
    if (visible && d < 3.4) {
      shove(holder, chaser, true);
      game.canGrab = game.canGrab && ready(chaser);
    }
  }
  if (game.canGrab && (owner === 1 ? input.grab : game.closeTime >= 0.22)) {
    const side = x * Math.cos(holder.angle) + z * Math.sin(holder.angle) < 0 ? -1 : 1;
    game.duel = duel = {
      from: owner,
      age: 0,
      side,
      result: '',
      saved: holder.guard > 0,
      defend: owner === 1 && (game.defenses + game.pattern) % 3 === 2,
    };
    if (owner === 1) game.defenses++;
    game.canGrab = false;
    game.rear = false;
  }
  const saving = owner === 0 ? input.grab : duel?.defend && duel.age >= 0.22;
  if (saving && canSave(game)) {
    holder.guard = 0.14;
    holder.guardCooldown = 0.92;
    if (duel) duel.saved = true;
  }
  if (!duel || duel.result || duel.age < swipeTime) return;
  if (!level || d > range + 0.88 || !ready(chaser)) {
    duel.result = 'miss';
    game.lock = 0.43;
  } else if (duel.saved) {
    duel.result = 'save';
    game.lock = 0.95;
    shove(holder, chaser, false);
  } else {
    duel.result = 'taken';
    possess(game, 1 - owner);
  }
}
