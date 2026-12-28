// Steering and footwork run on the simulation clock, independent of render FPS.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => t * t * (3 - 2 * t);
const ramp = (age, from, to) => clamp((age - from) / (to - from), 0, 1);

// Drift while the key is held, like a handbrake slide: the body keeps
// swinging with the steering while the runner skates on the old line and
// bleeds speed. Hold long enough and it scrubs to a stop. On release the legs
// wheel-spin, then it launches along the heading it is facing.
export const spinTime = 0.14;
export const recoverTime = 1.7;
const driftEntry = 0.32;
const driftTurn = 2.9;
const slipRate = 0.85;
const maxSlip = 1.75;
// A wall kick sticks briefly to the surface, then springs off and carries
// a few strides further than a normal run before settling back to pace.
export const plantTime = 0.14;
const kickBoost = 1.55;
const kickHold = 0.18;
const kickFade = 0.6;
export const kickDuration = plantTime + kickHold + kickFade;

export function steering() {
  return {
    bank: 0,
    course: null,
    viewTurn: 0,
    cut: null,
    skid: 0,
    slide: 0,
    spin: 0,
    cutPace: 1,
    brace: null,
    buffer: 0,
  };
}

// The way in decides the way out: mirror the approach about the wall, then
// make sure the spring carries clearly away from the surface. A glancing run
// peels off along the wall; a run straight at it rebounds.
function pushOff(p, face) {
  const { nx, nz } = face;
  const speed = Math.hypot(p.vx, p.vz);
  if (!speed) return null;
  const ux = p.vx / speed,
    uz = p.vz / speed;
  const into = ux * nx + uz * nz;
  if (into > 0.3) return null;
  let x = ux - 2 * Math.min(0, into) * nx,
    z = uz - 2 * Math.min(0, into) * nz;
  const away = x * nx + z * nz;
  if (away < 0.45) {
    x += (0.45 - away) * nx;
    z += (0.45 - away) * nz;
  }
  const heading = Math.atan2(x, -z);
  const side = Math.sign(wrap(heading - Math.atan2(ux, -uz))) || 1;
  return { face, side, heading, speed: Math.max(speed, 5) };
}

export function steerRunner(p, command, world, dt) {
  const { yaw, forward = 0, steer = 0, drift: holding = false } = command;
  p.viewTurn = 0;
  p.skid = p.slide = p.spin = 0;
  p.cutPace = 1;
  const blocked = p.freeze || p.knock || p.entering || p.dashLeft || p.stumble;
  if (blocked) {
    p.cut = null;
    p.buffer = 0;
    p.bank = 0;
    p.course = null;
  }
  let cut = p.cut;
  if (cut) {
    cut.age += dt;
    const over = cut.kick
      ? cut.age >= kickDuration
      : cut.launchedAt >= 0 && cut.age - cut.launchedAt >= recoverTime;
    if (over) cut = p.cut = null;
  }
  const running = forward > 0 && p.speed > 2.3 && !blocked;
  // Drifting into a wall also turns the slide into a kick.
  const drifting = cut && !cut.kick && cut.launchedAt < 0;
  const face = running || drifting ? world.iceFace?.(p) : null;
  const kick = face && (!cut || drifting) && pushOff(p, face);
  p.brace = kick && !cut ? face : null;
  p.buffer = command.cut && !blocked && !cut ? 0.18 : Math.max(0, p.buffer - dt);
  const converted =
    drifting && kick && p.speed > 1.5 && p.vx * face.nx + p.vz * face.nz < -0.2 * p.speed && !blocked;
  if (converted) p.cut = cut = null;
  // The kick is a sharp turn made beside a wall: forward, a direction and the
  // drift key together. Away from a wall the same input starts a drift.
  const fresh = p.buffer > 0 && !cut && !blocked && running;
  const turning = forward > 0 && Math.abs(steer) > 0.22;
  const kicking = kick && ((fresh && turning) || converted);
  if (kicking || (fresh && holding)) {
    const speed = Math.hypot(p.vx, p.vz);
    const travel = Math.atan2(p.vx, -p.vz);
    const spring = kicking ? kick : null;
    const side = spring ? spring.side : Math.sign(steer) || Math.sign(p.bank) || 1;
    cut = p.cut = {
      age: 0,
      side,
      kick: spring,
      start: yaw,
      target: spring ? spring.heading : travel + side * driftEntry * (Math.abs(steer) > 0.2 ? 1 : 0.5),
      dirX: p.vx / speed,
      dirZ: p.vz / speed,
      holding: !spring,
      releasedAt: -1,
      launchedAt: -1,
      launchFrac: 1,
    };
    p.buffer = 0;
    p.bank = side;
    p.course = cut.target;
  }
  const age = cut?.age ?? Infinity;
  let sliding = false;
  if (cut?.kick) {
    const swing = ease(ramp(age + dt, 0, 0.3));
    p.viewTurn = wrap(cut.start + wrap(cut.target - cut.start) * swing - yaw);
    p.slide = 1 - ramp(age, 0, plantTime);
    p.cutPace = 1 + (kickBoost - 1) * (1 - ease(ramp(age, plantTime + kickHold, kickDuration)));
    sliding = age < plantTime;
  } else if (cut) {
    if (cut.holding && !holding) {
      cut.holding = false;
      cut.releasedAt = age;
    }
    const travel = Math.atan2(cut.dirX, -cut.dirZ);
    // The body can swing at most 100° past the line it is sliding on, so a
    // long hold tightens into a U-turn rather than spinning on the spot.
    if (cut.holding)
      cut.target = travel + clamp(wrap(cut.target + steer * driftTurn * dt - travel), -maxSlip, maxSlip);
    const slip = wrap(cut.target - travel);
    if (Math.abs(slip) > 0.05) cut.side = Math.sign(slip);
    const launched = cut.launchedAt >= 0;
    // The camera chases the body round, a beat behind.
    if (!launched || age - cut.launchedAt < 0.4) p.viewTurn = clamp(wrap(cut.target - yaw), -5 * dt, 5 * dt);
    p.slide = cut.holding ? 1 : launched ? 0 : 1 - ramp(age, cut.releasedAt, cut.releasedAt + spinTime);
    p.spin = cut.holding
      ? 0
      : launched
        ? 1 - ease(ramp(age, cut.launchedAt, cut.launchedAt + 0.32))
        : ramp(age, cut.releasedAt, cut.releasedAt + 0.06);
    p.skid = launched ? 1 - ease(ramp(age, cut.launchedAt, cut.launchedAt + 0.3)) : 1;
    if (launched)
      p.cutPace =
        cut.launchFrac + (1 - cut.launchFrac) * ease(ramp(age, cut.launchedAt, cut.launchedAt + recoverTime));
    sliding = !launched;
    if (sliding) p.course = cut.target;
  }
  const intent = blocked ? 0 : sliding ? cut.side : steer;
  p.bank += (intent - p.bank) * (1 - Math.exp(-dt * (intent === 0 ? 16 : 7)));
  // Lead with a lean. A held key traces an arc; releasing it settles on the
  // new heading instead of snapping back to an axis.
  const rate = 2.38;
  if (!cut || (cut.kick && age > 0.32) || (!cut.kick && cut.launchedAt >= 0 && age - cut.launchedAt >= 0.4))
    p.viewTurn = rate * p.bank * dt;
  if (sliding) return { ...command, x: 0, z: 0 };
  const heading = yaw + p.viewTurn;
  if (p.course === null || p.speed < 0.35 || !forward) p.course = heading;
  else p.course += clamp(wrap(heading - p.course), -rate * dt, rate * dt);
  return { ...command, x: Math.sin(p.course) * forward, z: -Math.cos(p.course) * forward };
}

// Velocity during a cut, replacing the normal drive (including the launch
// tick, so grip cannot blunt it). Returns false once the runner drives again.
export function cutMotion(p, pace, ice, dt) {
  const cut = p.cut;
  if (!cut || cut.launchedAt >= 0) return false;
  const { age, kick } = cut;
  if (kick) {
    if (age < plantTime) {
      // Spring into the face and hold the plant against it.
      const { face } = kick;
      const gap = Math.max(0, Math.hypot(p.x - face.x, p.z - face.z) - 0.42);
      const reach = Math.max(dt, plantTime - age);
      p.vx = (-face.nx * gap) / reach;
      p.vz = (-face.nz * gap) / reach;
      p.driving = true;
      return true;
    }
    launch(p, kick.speed * kickBoost, cut);
    return true;
  }
  // Skate on the old line, curving slowly after the body while the key is
  // held, scrubbing speed through the claws until it stops dead.
  let speed = Math.max(0, p.vx * cut.dirX + p.vz * cut.dirZ);
  if (cut.holding && speed > 0) {
    const travel = Math.atan2(cut.dirX, -cut.dirZ);
    const turned = travel + clamp(wrap(cut.target - travel), -slipRate * dt, slipRate * dt);
    cut.dirX = Math.sin(turned);
    cut.dirZ = -Math.cos(turned);
  }
  speed *= Math.exp(-dt * (ice ? 1.25 : 1.55));
  if (speed < 0.45) speed = 0;
  p.vx = cut.dirX * speed;
  p.vz = cut.dirZ * speed;
  p.driving = true;
  if (cut.holding || age < cut.releasedAt + spinTime) return true;
  // Leave at whatever pace survived the slide, and never slower than a scramble.
  cut.launchFrac = clamp(speed / pace, 0.35, 0.9);
  launch(p, cut.launchFrac * pace, cut);
  return true;
}

function launch(p, speed, cut) {
  cut.launchedAt = cut.age;
  p.vx = Math.sin(cut.target) * speed;
  p.vz = -Math.cos(cut.target) * speed;
}
