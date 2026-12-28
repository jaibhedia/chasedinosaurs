// Steering and footwork run on the simulation clock, independent of render FPS.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => t * t * (3 - 2 * t);
const ramp = (age, from, to) => clamp((age - from) / (to - from), 0, 1);

// Drift while the key is held. The body swings with the steering and the
// legs scramble to run that way, while sideways friction slowly kills the
// old slide, so the runner arcs round like a car drifting. The longer the
// hold, the weaker that scramble: hold too long and it scrubs to a stop.
// Releasing hands back to the normal drive, with grip returning over 0.3 s.
export const recoverTime = 1.5;
const driftEntry = 0.32;
const driftTurn = 2.9;
const maxSlip = 1.75;
const maxTurn = 3.3;
const scrambleAccel = 7;
// A wall kick needs actual contact. Speed along the wall carries through,
// speed into it is mostly absorbed, and the legs add a modest push off.
export const contactReach = 0.62;
const restitution = 0.35;
const legPush = 2;
export const kickFade = 0.75;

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

// The way in decides the way out.
function pushOff(p, face) {
  const { nx, nz } = face;
  const speed = Math.hypot(p.vx, p.vz);
  if (speed < 1) return null;
  const into = p.vx * nx + p.vz * nz;
  if (into > 0.3 * speed) return null;
  const tx = p.vx - into * nx,
    tz = p.vz - into * nz;
  const normal = Math.max(0, -into) * restitution + legPush + 0.22 * speed;
  const vx = tx * 0.92 + nx * normal,
    vz = tz * 0.92 + nz * normal;
  const heading = Math.atan2(vx, -vz);
  return {
    face,
    vx,
    vz,
    heading,
    side: Math.sign(wrap(heading - Math.atan2(p.vx, -p.vz))) || 1,
    // A square hit compresses longer than a glancing one.
    plant: 0.07 + 0.12 * clamp(-into / speed, 0, 1),
    tx,
    tz,
  };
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
    const done = cut.launchedAt >= 0 && cut.age - cut.launchedAt >= (cut.kick ? kickFade : recoverTime);
    if (done) cut = p.cut = null;
  }
  const running = forward > 0 && p.speed > 2.3 && !blocked;
  const drifting = cut && !cut.kick && cut.launchedAt < 0;
  const face = running || drifting ? world.iceFace?.(p) : null;
  const kick = face && (!cut || drifting) ? pushOff(p, face) : null;
  const touching = !!face && Math.hypot(p.x - face.x, p.z - face.z) < contactReach;
  p.brace = kick && !cut ? face : null;
  p.buffer = command.cut && !blocked && !cut ? 0.18 : Math.max(0, p.buffer - dt);
  // Drifting into a wall turns the slide into a kick off it.
  const converted =
    drifting && kick && touching && p.vx * face.nx + p.vz * face.nz < -0.15 * p.speed && !blocked;
  if (converted) p.cut = cut = null;
  // A fresh kick is a sharp turn made against a wall: forward, a direction
  // and the drift key. Short of the wall, the same input drifts into it.
  const fresh = p.buffer > 0 && !cut && !blocked && running;
  const turning = forward > 0 && Math.abs(steer) > 0.22;
  const kicking = kick && touching && ((fresh && turning) || converted);
  if (kicking || (fresh && holding)) {
    const travel = Math.atan2(p.vx, -p.vz);
    const spring = kicking ? kick : null;
    const side = spring ? spring.side : Math.sign(steer) || Math.sign(p.bank) || 1;
    cut = p.cut = {
      age: 0,
      side,
      kick: spring,
      start: yaw,
      travel,
      entry: travel,
      target: spring ? spring.heading : travel + side * driftEntry * (Math.abs(steer) > 0.2 ? 1 : 0.5),
      dirX: Math.sin(travel),
      dirZ: -Math.cos(travel),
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
  const launched = cut ? cut.launchedAt >= 0 : false;
  let sliding = false,
    chasing = false;
  if (cut?.kick) {
    const swing = ease(ramp(age + dt, 0, cut.kick.plant + 0.18));
    p.viewTurn = wrap(cut.start + wrap(cut.target - cut.start) * swing - yaw);
    p.slide = launched ? 0 : 1;
    if (launched)
      p.cutPace =
        cut.launchFrac +
        (1 - cut.launchFrac) * ease(ramp(age, cut.launchedAt + 0.12, cut.launchedAt + kickFade));
    sliding = !launched;
  } else if (cut) {
    if (cut.holding && !holding) {
      cut.holding = false;
      cut.releasedAt = age;
    }
    // The body can swing at most 100° past the line it is sliding on and
    // 190° from where the drift began, so a long hold ends in a U-turn
    // rather than a spin. Kept unwrapped so the limit is a true total.
    if (cut.holding) {
      let next = cut.target + steer * driftTurn * dt;
      const off = wrap(next - cut.travel);
      next += clamp(off, -maxSlip, maxSlip) - off;
      cut.target = cut.entry + clamp(next - cut.entry, -maxTurn, maxTurn);
    }
    const slip = wrap(cut.target - cut.travel);
    if (Math.abs(slip) > 0.05) cut.side = Math.sign(slip);
    // The camera eases round after the body, a beat behind, never snapping,
    // and finishes catching up before normal steering takes the view back.
    const behind = wrap(cut.target - yaw);
    chasing = !launched || (age - cut.launchedAt < 0.8 && Math.abs(behind) > 0.01);
    if (chasing) p.viewTurn = behind * (1 - Math.exp(-dt * 6));
    // Hand the lean back to the stick on release so the view doesn't carry
    // on turning past the new heading.
    if (launched && !cut.settled) {
      cut.settled = true;
      p.bank = steer;
    }
    // A quick plant, then the legs scramble flat out the whole slide.
    p.slide = launched ? 0 : 1 - ramp(age, 0, 0.12);
    p.spin = launched ? 1 - ease(ramp(age, cut.launchedAt, cut.launchedAt + 0.3)) : ramp(age, 0.04, 0.14);
    p.skid = launched ? 1 - ease(ramp(age, cut.launchedAt, cut.launchedAt + 0.3)) : 1;
    if (launched)
      p.cutPace =
        cut.launchFrac + (1 - cut.launchFrac) * ease(ramp(age, cut.launchedAt, cut.launchedAt + recoverTime));
    sliding = !launched;
    if (chasing) p.course = cut.target;
  }
  const intent = blocked ? 0 : sliding ? cut.side : steer;
  p.bank += (intent - p.bank) * (1 - Math.exp(-dt * (intent === 0 ? 16 : 7)));
  // Lead with a lean. A held key traces an arc; releasing it settles on the
  // new heading instead of snapping back to an axis.
  const rate = 2.38;
  const steady = !cut || (cut.kick ? launched && age - cut.launchedAt >= 0.3 : !chasing);
  if (steady) p.viewTurn = rate * p.bank * dt;
  if (sliding) return { ...command, x: 0, z: 0 };
  const heading = yaw + p.viewTurn;
  if (cut && (cut.kick ? launched && age - cut.launchedAt < 0.3 : chasing)) p.course = cut.target;
  else if (p.course === null || p.speed < 0.35 || !forward) p.course = heading;
  else p.course += clamp(wrap(heading - p.course), -rate * dt, rate * dt);
  return { ...command, x: Math.sin(p.course) * forward, z: -Math.cos(p.course) * forward };
}

// Velocity during a cut, replacing the normal drive. Returns false once the
// runner drives normally again.
export function cutMotion(p, pace, ice, dt) {
  const cut = p.cut;
  if (!cut || cut.launchedAt >= 0) return false;
  const { age, kick } = cut;
  if (kick) {
    if (age < kick.plant) {
      // Feet on the wall: the push into it is absorbed, the slide along it
      // continues while the legs load up.
      const keep = 1 - 0.3 * (age / kick.plant);
      p.vx = kick.tx * keep;
      p.vz = kick.tz * keep;
      p.driving = true;
      return true;
    }
    p.vx = kick.vx;
    p.vz = kick.vz;
    cut.launchedAt = age;
    cut.launchFrac = Math.hypot(kick.vx, kick.vz) / pace;
    return true;
  }
  const hold = cut.holding ? age : cut.releasedAt;
  if (!cut.holding) {
    // Keep the slide's momentum through the release tick; from the next one
    // the drive takes over with grip returning.
    cut.launchedAt = age;
    cut.launchFrac = clamp(Math.hypot(p.vx, p.vz) / pace, 0.3, 1);
    return true;
  }
  // Split the motion along and across the body. Across: the old slide,
  // bled off by friction. Along: the scramble, pushing toward a pace that
  // fades the longer the drift is held.
  const hx = Math.sin(cut.target),
    hz = -Math.cos(cut.target);
  let along = p.vx * hx + p.vz * hz;
  let ax = p.vx - along * hx,
    az = p.vz - along * hz;
  const stop = ice ? 2.2 : 1.5;
  const goal = pace * 0.78 * Math.max(0, 1 - hold / stop);
  along =
    along < goal ? Math.min(goal, along + scrambleAccel * dt) : Math.max(goal, along - (ice ? 2.5 : 4) * dt);
  const grip = Math.exp(-dt * (ice ? 1 : 1.7) * (1 + hold));
  ax *= grip;
  az *= grip;
  p.vx = along * hx + ax;
  p.vz = along * hz + az;
  const speed = Math.hypot(p.vx, p.vz);
  if (goal === 0 && speed < 0.4) p.vx = p.vz = 0;
  else if (speed > 1) {
    cut.travel = Math.atan2(p.vx, -p.vz);
    cut.dirX = p.vx / speed;
    cut.dirZ = p.vz / speed;
  }
  p.driving = true;
  return true;
}
