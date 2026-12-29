import {
  collect,
  consume,
  drop,
  emptyField,
  enterGate,
  eventAt,
  planPlains,
  pickupLanes,
  gateReach,
} from '../server/src/plains';
import { caughtInIce, freezeMs, warningMs } from '../src/scene/icequake';
import {
  edge,
  frame,
  gates,
  iceDistance,
  local,
  pickupSites,
  pixels,
  pixelsPerUnit,
  portals,
  survey,
} from './terrain.js';
import { contact } from './contact.js';
import { reel } from './duel.js';

export const blastReach = 260 / pixelsPerUnit;
export const entryTime = 0.18,
  exitTime = 0.38;
export function fieldState(seed) {
  const { points, schedule } = planPlains(seed, false, frame.w, frame.h);
  // The shared schedule picks which site and when; the Fjord places them.
  const lanes = pickupLanes(frame.w, frame.h).flat();
  for (const p of points) {
    const at = lanes.findIndex((q) => q.x === p.x && q.y === p.y);
    Object.assign(p, pixels(pickupSites[at]));
  }
  const faults = schedule.some((e) => e.name === 'Meteor shower') ? planFaults(seed) : [];
  return {
    points,
    schedule,
    faults,
    state: emptyField(),
    sites: points.map((p) => ({ ...local(p), item: null })),
    event: null,
    elapsed: 0,
    blast: null,
  };
}

// Icequake fault lines across this map's ice, timed and spaced like the 2D
// game's (46 px between cracks).
const faultReach = 46;
function planFaults(seed) {
  const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const span = faultReach / survey;
  const faults = [];
  for (let wave = 0; wave < 4; wave++) {
    const centers = [];
    for (let attempt = 0; attempt < 600 && centers.length < 10; attempt++) {
      const x = (roll() - 0.5) * (centers.length ? 150 : 12),
        z = (roll() - 0.5) * (centers.length ? 90 : 9);
      if (iceDistance(x, z) > -1.9 || centers.some((p) => Math.hypot(x - p.x, z - p.z) < 11)) continue;
      const angle = roll() * Math.PI,
        dx = Math.cos(angle),
        dz = Math.sin(angle);
      const line = [];
      for (let j = -3; j <= 3; j++) {
        const offset = (roll() - 0.5) * 0.83;
        const u = x + j * span * dx - offset * dz,
          v = z + j * span * dz + offset * dx;
        if (iceDistance(u, v) > -span || edge(u, v).distance < 85 / pixelsPerUnit) break;
        line.push(pixels({ x: u, z: v }));
      }
      if (line.length !== 7) continue;
      centers.push({ x, z });
      faults.push({ at: warningMs + wave * 2090 + Math.floor(roll() * 500), line });
    }
  }
  return faults;
}

export function actions() {
  return {
    cooldown: 0,
    power: 0,
    active: '',
    held: '',
    remaining: 0,
    slow: 0,
    freeze: 0,
    knock: 0,
    force: 0,
    dashX: 0,
    dashZ: 0,
    dashLeft: 0,
    warp: 0,
    entering: 0,
    gateTurn: 0,
    exit: -1,
  };
}

export function usePowers(round, world, commands, dt) {
  const { field, players } = round;
  const t = (field.elapsed += dt * 1000);
  const event = (field.event = eventAt(field.schedule, t));
  const surge = event?.name === 'Power surge' && event.age >= 0;
  for (const [i, p] of players.entries()) {
    const uid = String(i);
    const input = commands[i];
    const pos = pixels(p);
    for (const key of ['power', 'knock', 'freeze', 'slow', 'warp']) p[key] = Math.max(0, p[key] - dt);
    const state = field.state;
    if (!p.freeze && !state.bags[uid]?.held && !(state.bags[uid]?.until > t)) {
      for (let j = 0; j < field.points.length; j++) {
        if (collect(state, uid, j, t, pos, field.points)) break;
      }
    }
    if (
      !p.freeze &&
      !p.entering &&
      !p.stumble &&
      !p.knock &&
      (i === 1 || input.item) &&
      consume(state, uid, t) &&
      state.bags[uid].active === 'dash'
    ) {
      const length = Math.hypot(input.x, input.z);
      p.dashX = length ? input.x / length : Math.sin(p.angle);
      p.dashZ = length ? input.z / length : -Math.cos(p.angle);
      p.dashLeft = 320 / pixelsPerUnit;
    }
    const bag = state.bags[uid];
    p.held = bag?.held ?? '';
    p.remaining = Math.max(0, ((bag?.until ?? 0) - t) / 1000);
    p.active = p.remaining ? bag.active : '';
    p.cooldown = Math.max(0, p.cooldown - dt * (p.active === 'hourglass' ? 3 : surge ? 2 : 1));
    if (
      event?.name === 'Meteor shower' &&
      p.active !== 'shell' &&
      !p.freeze &&
      world.icy(p) &&
      field.faults.some((f) => caughtInIce(f, event.age, pos))
    )
      p.freeze = freezeMs / 1000;
  }
  for (const [j, site] of field.points.entries()) field.sites[j].item = drop(site, j, t, field.state)?.item;
  const [d, m] = players;
  if (commands[0].power && !d.cooldown && !d.freeze && !d.knock) {
    d.power = 1.5;
    d.cooldown = 9;
  }
  const dx = d.x - m.x,
    dz = d.z - m.z,
    range = Math.hypot(dx, dz);
  // Mort uses the same forward 120-degree cone as in the 2D game.
  if (
    !m.cooldown &&
    !m.freeze &&
    !m.stumble &&
    !m.entering &&
    !round.duel &&
    range > 0 &&
    range < blastReach &&
    dx * Math.sin(m.angle) - dz * Math.cos(m.angle) >= range * 0.5 &&
    world.clearance(m, d, 0) === 1 &&
    (round.owner === 1 || (round.owner === 0 && round.lock > 0 && round.lock < 0.4))
  ) {
    m.power = 0.5;
    m.cooldown = 7.5;
    field.blast = { x: m.x, z: m.z, angle: m.angle };
    if (d.active !== 'shell') {
      d.slow = 1.2;
      d.knock = 0.32;
      // Thrown backwards: the knock carries the body, the reel shows it.
      reel(d, dx / range, dz / range, 0.7, 0);
      d.force = (1100 / pixelsPerUnit) * (1 - (0.45 * range) / blastReach);
      d.knockX = dx / range;
      d.knockZ = dz / range;
    }
  }
}

export function crossGate(round, world) {
  const { field, players } = round;
  const reach = gateReach(false) / survey;
  for (const [i, p] of players.entries()) {
    p.gateTurn = 0;
    if (p.exit >= 0 && Math.hypot(gates[p.exit].x - p.x, gates[p.exit].z - p.z) > reach + 0.07) p.exit = -1;
    if (p.entering) {
      const { start, index } = field.transfer;
      const progress = (field.elapsed - start) / (entryTime * 1000);
      p.entering = Math.max(0, 1 - progress);
      if (p.entering) continue;
      const exit = gates[1 - index];
      // Turn through the smaller angle between the two arch planes. Rotate
      // momentum, body and view together so holding forward still works.
      const delta = gates[index].yaw - exit.yaw;
      const turn = Math.atan(Math.tan(delta));
      const landing = { ...p, ...exit, angle: p.angle + turn };
      if (
        p.freeze ||
        contact(landing, players[1 - i]).gap < 0.1 ||
        !enterGate(field.state, portals, index, pixels(p), field.elapsed)
      ) {
        field.transfer = null;
        p.exit = index;
        continue;
      }
      p.gateTurn = turn;
      p.angle = p.oldAngle = landing.angle;
      const c = Math.cos(turn),
        s = Math.sin(turn);
      const { vx, vz } = p;
      p.vx = c * vx - s * vz;
      p.vz = s * vx + c * vz;
      p.oldX = p.x = exit.x;
      p.oldZ = p.z = exit.z;
      p.y = undefined;
      p.vy = 0;
      world.resolve(p);
      p.warp = exitTime;
      p.exit = 1 - index;
      round.think = 0;
      round.escape = null;
      round.waypoint = null;
      continue;
    }
    if (p.freeze || p.exit >= 0 || field.elapsed < field.state.gateUntil || players[1 - i].entering) continue;
    for (let j = 0; j < gates.length; j++) {
      if (Math.hypot(gates[j].x - p.x, gates[j].z - p.z) > reach) continue;
      const exit = gates[1 - j];
      if (contact({ ...p, ...exit }, players[1 - i]).gap < 0.1) continue;
      field.transfer = { index: j, start: field.elapsed };
      p.entering = 1;
      p.dashLeft = 0;
      break;
    }
  }
}
