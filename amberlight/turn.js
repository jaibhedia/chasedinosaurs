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
// Wall jump: a crouch on the hind legs, a leap up onto the face, a split
// second with both feet on it, then a one-step jump back down in the new
// direction, landing at running speed. A step is one full-speed footfall.
export const contactReach = 0.62;
export const stepTime = 0.22;
export const wallTilt = 1.05;
export const crouchTime = 0.1;
export const leapTime = 0.14;
export const plantTime = 0.12;
const wallHeight = 0.42;
const jumpAngle = 0.84;
const gravity = 26;
// Every quantity hands over continuously between phases: the approach
// bends onto the wall line through the crouch, the tilt starts in the
// crouch, the speed builds through the plant and the push-off turns the
// line over a few frames rather than in one.
const turnOff = 0.15;
const standOff = 0.42;
export const landFade = 0.6;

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
    air: 0,
    roll: 0,
    wallSide: 0,
    steerLock: 0,
  };
}

// Run along the wall in the direction the runner was already travelling
// (or, square on, the way it is steering), at no less than a scramble.
function mount(p, face, steer) {
  const { nx, nz } = face;
  const speed = Math.hypot(p.vx, p.vz);
  if (speed < 1) return null;
  if (p.vx * nx + p.vz * nz > 0.3 * speed) return null;
  let tx = -nz,
    tz = nx;
  let along = p.vx * tx + p.vz * tz;
  if (Math.abs(along) < 0.25 * speed && steer) {
    const h = Math.atan2(p.vx, -p.vz);
    along = steer * (tx * Math.cos(h) + tz * Math.sin(h));
  }
  if (along < 0) {
    tx = -tx;
    tz = -tz;
  }
  return {
    face,
    jumped: null,
    nx,
    nz,
    tx,
    tz,
    run: Math.max(Math.abs(p.vx * tx + p.vz * tz), 0.6 * speed, 4.5),
    entry: speed,
    approach: Math.atan2(p.vx, -p.vz),
    jumpSpeed: 0,
    jumpHeading: 0,
    phase: 'crouch',
    planted: null,
    phaseAt: 0,
    vy: 0,
    offFrom: 0,
    heading: Math.atan2(tx, -tz),
    // Which side of the body the wall is on: +1 right, -1 left.
    side: Math.sign(tz * nx - tx * nz) || 1,
  };
}

export function steerRunner(p, command, world, dt) {
  const { yaw, forward = 0, drift: holding = false } = command;
  // A wall jump is triggered with a direction held. Ignore that same
  // direction afterwards until it is let go, so the landing runs straight on
  // instead of carving away the moment control returns.
  if (p.steerLock && Math.sign(command.steer ?? 0) !== p.steerLock) p.steerLock = 0;
  const steer = p.steerLock ? 0 : (command.steer ?? 0);
  p.viewTurn = 0;
  p.skid = p.slide = p.spin = 0;
  p.cutPace = 1;
  const blocked = p.freeze || p.knock || p.entering || p.dashLeft || p.stumble;
  if (blocked) {
    p.cut = null;
    p.buffer = 0;
    p.bank = 0;
    p.course = null;
    p.air = p.roll = 0;
  }
  let cut = p.cut;
  if (cut) {
    cut.age += dt;
    const done = cut.launchedAt >= 0 && cut.age - cut.launchedAt >= (cut.wall ? landFade : recoverTime);
    if (done) cut = p.cut = null;
  }
  const running = forward > 0 && p.speed > 2.3 && !blocked;
  const drifting = cut && !cut.wall && cut.launchedAt < 0;
  const face = running || drifting ? world.iceFace?.(p) : null;
  const wall = face && (!cut || drifting) ? mount(p, face, steer) : null;
  const touching = !!face && Math.hypot(p.x - face.x, p.z - face.z) < contactReach;
  p.brace = wall && !cut ? face : null;
  p.buffer = command.cut && !blocked && !cut ? 0.18 : Math.max(0, p.buffer - dt);
  // A drift that slides into a wall goes up it.
  const converted =
    drifting && wall && touching && p.vx * face.nx + p.vz * face.nz < -0.15 * p.speed && !blocked;
  if (converted) p.cut = cut = null;
  // A fresh wall jump is a sharp turn made against a wall: forward, a
  // direction and the drift key. Short of the wall, the same input drifts.
  const fresh = p.buffer > 0 && !cut && !blocked && running;
  const turning = forward > 0 && Math.abs(steer) > 0.22;
  const jumping = wall && touching && ((fresh && turning) || converted);
  if (jumping || (fresh && holding)) {
    const travel = Math.atan2(p.vx, -p.vz);
    const climb = jumping ? wall : null;
    const side = climb ? climb.side : Math.sign(steer) || Math.sign(p.bank) || 1;
    cut = p.cut = {
      age: 0,
      side,
      wall: climb,
      start: yaw,
      travel,
      entry: travel,
      target: climb ? climb.heading : travel + side * driftEntry * (Math.abs(steer) > 0.2 ? 1 : 0.5),
      dirX: Math.sin(travel),
      dirZ: -Math.cos(travel),
      // A wall run lasts as long as the key, which was just pressed.
      holding: true,
      releasedAt: -1,
      launchedAt: -1,
      launchFrac: 1,
    };
    p.buffer = 0;
    p.bank = climb ? 0 : side;
    p.course = cut.target;
    if (climb) p.steerLock = Math.sign(command.steer ?? 0);
  }
  const age = cut?.age ?? Infinity;
  const launched = cut ? cut.launchedAt >= 0 : false;
  let sliding = false,
    chasing = false;
  if (cut?.wall) {
    if (cut.holding && !holding) cut.holding = false;
    // The view swings along the wall, then round to the jump-off line.
    const behind = wrap(cut.target - yaw);
    chasing = !launched || (age - cut.launchedAt < 0.8 && Math.abs(behind) > 0.01);
    if (chasing) p.viewTurn = behind * (1 - Math.exp(-dt * 7));
    if (launched && !cut.settled) {
      cut.settled = true;
      p.bank = steer;
    }
    if (launched)
      p.cutPace =
        cut.launchFrac + (1 - cut.launchFrac) * ease(ramp(age, cut.launchedAt, cut.launchedAt + landFade));
    sliding = !launched;
    if (chasing) p.course = cut.target;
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
  const intent = blocked ? 0 : sliding ? (cut.wall ? 0 : cut.side) : steer;
  p.bank += (intent - p.bank) * (1 - Math.exp(-dt * (intent === 0 ? 16 : 7)));
  // Lead with a lean. A held key traces an arc; releasing it settles on the
  // new heading instead of snapping back to an axis.
  const rate = 2.38;
  const steady = !cut || !chasing;
  if (steady) p.viewTurn = rate * p.bank * dt;
  if (sliding) return { ...command, x: 0, z: 0 };
  const heading = yaw + p.viewTurn;
  if (cut && chasing) p.course = cut.target;
  else if (p.course === null || p.speed < 0.35 || !forward) p.course = heading;
  else p.course += clamp(wrap(heading - p.course), -rate * dt, rate * dt);
  return { ...command, x: Math.sin(p.course) * forward, z: -Math.cos(p.course) * forward };
}

// Velocity during a cut, replacing the normal drive. Returns false once the
// runner drives normally again.
export function cutMotion(p, pace, ice, dt, world) {
  const cut = p.cut;
  if (!cut || cut.launchedAt >= 0) return false;
  const { age } = cut;
  if (cut.wall) return wallMotion(p, cut, pace, dt, world);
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

function wallMotion(p, cut, pace, dt, world) {
  const w = cut.wall;
  let t = cut.age - w.phaseAt;
  const next = (phase) => {
    w.phase = phase;
    w.phaseAt = cut.age;
    t = 0;
  };
  // The tilt starts late in the crouch and is complete as the feet land.
  const tiltIn = ease(clamp(cut.age / (crouchTime + leapTime), 0, 1));
  if (w.phase !== 'air') {
    // Track the face round its curve, keeping the same running direction.
    const face = world?.iceFace?.(p);
    const near = face && Math.hypot(p.x - face.x, p.z - face.z) < 1;
    if (near) {
      // The wall outline is a polygon; ease the line round its corners.
      const k = 1 - Math.exp(-dt * 18);
      const sign = -face.nz * w.tx + face.nx * w.tz < 0 ? -1 : 1;
      let nx = w.nx + (face.nx - w.nx) * k,
        nz = w.nz + (face.nz - w.nz) * k;
      const len = Math.hypot(nx, nz);
      nx /= len;
      nz /= len;
      w.face = face;
      w.nx = nx;
      w.nz = nz;
      w.tx = -nz * sign;
      w.tz = nx * sign;
      w.side = Math.sign(w.tz * w.nx - w.tx * w.nz) || w.side;
    }
    const gap = Math.hypot(p.x - w.face.x, p.z - w.face.z) - standOff;
    const along = Math.atan2(w.tx, -w.tz);
    let heading = along,
      speed = w.run,
      pull = 0;
    if (w.phase === 'crouch') {
      // Load the hind legs while the approach bends onto the wall line.
      const u = ease(Math.min(1, t / crouchTime));
      heading = w.approach + wrap(along - w.approach) * u;
      speed = w.entry + (w.run - w.entry) * u;
      p.air = 0;
      p.roll = w.side * wallTilt * tiltIn;
      if (t >= crouchTime) next('leap');
    }
    if (w.phase === 'leap') {
      // Up and across onto the face, tilting into it on the way.
      const u = Math.min(1, t / leapTime);
      p.air = wallHeight * ease(u);
      p.roll = w.side * wallTilt * tiltIn;
      pull = clamp(gap * 10, -2, 2);
      if (t >= leapTime) {
        next('plant');
        w.planted = w.face;
        w.jumpSpeed = clamp(Math.max(w.run, w.entry) * 1.05, 4.5, pace * 1.3);
        const c = Math.cos(jumpAngle),
          s = Math.sin(jumpAngle);
        w.jumpHeading = Math.atan2(w.tx * c + w.nx * s, -(w.tz * c + w.nz * s));
      }
    }
    if (w.phase === 'plant') {
      // A split second with both feet on the wall, loading the push.
      const u = ease(Math.min(1, t / plantTime));
      p.air = wallHeight;
      p.roll = w.side * wallTilt;
      speed = w.run + (w.jumpSpeed - w.run) * u;
      pull = clamp(gap * 10, -2, 2);
      if (t >= plantTime || !near) {
        // Lift just enough that the hop lands exactly one step later.
        w.vy = ((gravity * stepTime * stepTime) / 2 - p.air) / stepTime;
        w.jumped = w.face;
        w.offFrom = along;
        next('air');
      }
    }
    if (w.phase !== 'air') {
      cut.target = heading;
      p.vx = Math.sin(heading) * speed - w.nx * pull;
      p.vz = -Math.cos(heading) * speed - w.nz * pull;
      // Never drive the runner into the face.
      const into = p.vx * w.nx + p.vz * w.nz;
      if (gap <= 0 && into < 0) {
        p.vx -= into * w.nx;
        p.vz -= into * w.nz;
      }
      p.driving = true;
      return true;
    }
  }
  // In the air: the line swings off the wall over a few frames, the body
  // rights itself and the hop lands one step after the push.
  const off = cut.age - w.phaseAt;
  const heading = w.offFrom + wrap(w.jumpHeading - w.offFrom) * ease(Math.min(1, off / turnOff));
  cut.target = heading;
  p.vx = Math.sin(heading) * w.jumpSpeed;
  p.vz = -Math.cos(heading) * w.jumpSpeed;
  p.air += w.vy * dt;
  w.vy -= gravity * dt;
  p.roll = w.side * wallTilt * (1 - ease(Math.min(1, off / stepTime)));
  p.driving = true;
  if (p.air <= 0) {
    p.air = p.roll = 0;
    next('landed');
    cut.launchedAt = cut.age;
    cut.launchFrac = w.jumpSpeed / pace;
  }
  return true;
}
