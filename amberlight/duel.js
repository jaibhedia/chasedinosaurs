import { MAGNET_REACH } from '../server/src/plains';
import { pixelsPerUnit } from './terrain.js';

export const swipeTime = 0.32,
  recovery = 0.38,
  tailTime = 0.4;
const reach = 2.65;
const magnet = (p) => (p.active === 'magnet' ? MAGNET_REACH / pixelsPerUnit : 0);
// Nobody grabs, or is grabbed, while up on a wall or in the air.
const ready = (p) => !p.freeze && !p.knock && !p.entering && !p.stumble && !(p.air > 0.25);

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
  return { tail: 0, tailCooldown: 0, guard: 0, guardCooldown: 0, stumble: 0, pushX: 0, pushZ: 0, side: 1 };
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
  chaser.stumble = tail ? 0.31 : 0.24;
  chaser.pushX = c * side;
  chaser.pushZ = s * side;
  chaser.dashLeft = 0;
}

// A press starts a visible reach, not an immediate transfer. Both competitors
// have the same save window. Mort reacts to some visible attacks after 220 ms.
export function challenge(game, world, input, dt) {
  const { players, owner } = game;
  for (const p of players)
    for (const key of ['tail', 'tailCooldown', 'guard', 'guardCooldown', 'stumble'])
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
  game.canGrab = level && d <= range && !duel && game.lock <= 0 && ready(chaser) && !(holder.air > 0.25);
  game.closeTime = game.canGrab ? game.closeTime + dt : 0;
  if (game.rear && (owner === 0 ? input.tail : game.closeTime > 0.19 && game.defenses % 3 === 1)) {
    holder.tail = tailTime;
    holder.tailCooldown = 4.5;
    game.rear = false;
    shove(holder, chaser, true);
    game.canGrab = game.canGrab && ready(chaser);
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
