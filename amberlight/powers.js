import {
  ONLINE_SIZE,
  collect,
  consume,
  drop,
  emptyField,
  enterGate,
  eventAt,
  planPlains,
  gateReach,
} from '../server/src/plains';
import { caughtInIce, freezeMs, planIcequake } from '../src/scene/icequake';
import { edge, gates, local, pixels, pixelsPerUnit, portals } from './terrain.js';
import { contact } from './contact.js';

export const blastReach = 260 / pixelsPerUnit;
export function fieldState(seed) {
  const { points, schedule } = planPlains(seed, false, ONLINE_SIZE.w, ONLINE_SIZE.h);
  const faults = schedule.some((e) => e.name === 'Meteor shower')
    ? planIcequake(seed, (p) => {
        const { x, z } = local(p);
        return edge(x, z).distance > 85 / pixelsPerUnit;
      })
    : [];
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
    if (!p.freeze && (i === 1 || input.item) && consume(state, uid, t) && state.bags[uid].active === 'dash') {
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
      world.ground(p) === 0 &&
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
    range > 0 &&
    range < blastReach &&
    dx * Math.sin(m.angle) - dz * Math.cos(m.angle) >= range * 0.5 &&
    world.clearance(m, d, 0) === 1 &&
    (round.owner === 1 || (round.owner === 0 && round.lock < 0.4))
  ) {
    m.power = 0.5;
    m.cooldown = 7.5;
    field.blast = { x: m.x, z: m.z, angle: m.angle };
    if (d.active !== 'shell') {
      d.slow = 1.2;
      d.knock = 0.32;
      d.force = (1100 / pixelsPerUnit) * (1 - (0.45 * range) / blastReach);
      d.knockX = dx / range;
      d.knockZ = dz / range;
    }
  }
}

export function crossGate(round, world) {
  const { field, players } = round;
  for (const [i, p] of players.entries()) {
    if (
      p.exit >= 0 &&
      Math.hypot(gates[p.exit].x - p.x, gates[p.exit].z - p.z) > gateReach(false) / pixelsPerUnit + 0.07
    )
      p.exit = -1;
    if (p.freeze || p.exit >= 0 || field.elapsed < field.state.gateUntil) continue;
    for (let j = 0; j < gates.length; j++) {
      if (Math.hypot(gates[j].x - p.x, gates[j].z - p.z) > gateReach(false) / pixelsPerUnit) continue;
      const exit = gates[1 - j];
      if (contact({ ...p, ...exit }, players[1 - i]).gap < 0.1) continue;
      if (!enterGate(field.state, portals, j, pixels(p), field.elapsed)) continue;
      p.oldX = p.x = exit.x;
      p.oldZ = p.z = exit.z;
      world.resolve(p);
      p.warp = 0.4;
      p.exit = 1 - j;
      p.dashLeft = 0;
      round.think = 0;
      round.escape = null;
      return;
    }
  }
}
