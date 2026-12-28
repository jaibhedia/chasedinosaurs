// Steering and footwork run on the simulation clock, independent of render FPS.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => t * t * (3 - 2 * t);
const ramp = (age, from, to) => clamp((age - from) / (to - from), 0, 1);
export const cutDuration = 2.05;
// A cartoon drift: brace and slide on the old line, spin the legs in place,
// then launch along the new heading and build back to full pace.
export const slideTime = 0.36;
// A wall kick sticks briefly to the surface, then springs off faster.
export const plantTime = 0.14;
const kickBoost = 1.18;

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

// Push off along the wall, away from it, never back the way the runner came.
function pushOff(p, face, steer) {
  const { nx, nz } = face;
  const speed = Math.hypot(p.vx, p.vz);
  if ((p.vx * nx + p.vz * nz) / speed > 0.3) return null;
  const across = (-p.vz * nx + p.vx * nz) / speed;
  const side = steer ? Math.sign(steer) : Math.sign(across) || 1;
  if (side * across < -0.55) return null;
  const x = 0.45 * nx + 0.893 * side * nz,
    z = 0.45 * nz - 0.893 * side * nx;
  return { face, side, heading: Math.atan2(x, -z), x, z, speed: Math.max(speed, 5) };
}

export function steerRunner(p, command, world, dt) {
  const { yaw, forward = 0, steer = 0 } = command;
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
  if (p.cut) {
    p.cut.age += dt;
    if (p.cut.age >= cutDuration) p.cut = null;
  }
  const running = forward > 0 && p.speed > 2.3 && !blocked;
  const face = running && !p.cut ? world.iceFace?.(p) : null;
  const kick = face && pushOff(p, face, steer);
  p.brace = kick ? face : null;
  p.buffer = command.cut && !blocked && !p.cut ? 0.18 : Math.max(0, p.buffer - dt);
  if (running && p.buffer && !p.cut && (kick || Math.abs(steer) > 0.22)) {
    const side = kick ? kick.side : Math.sign(steer);
    const course = p.course ?? Math.atan2(p.vx, -p.vz);
    const speed = Math.hypot(p.vx, p.vz);
    p.cut = {
      age: 0,
      side,
      kick,
      start: yaw,
      target: kick ? kick.heading : course + (side * Math.PI) / 2,
      dirX: p.vx / speed,
      dirZ: p.vz / speed,
      launched: false,
    };
    p.buffer = 0;
    p.bank = side;
    p.course = p.cut.target;
  }
  const cut = p.cut;
  const age = cut?.age ?? Infinity;
  if (cut) {
    // The camera trails the body round, so the slide reads sideways on screen.
    const swing = ease(ramp(age + dt, 0, cut.kick ? 0.3 : 0.5));
    p.viewTurn = wrap(cut.start + wrap(cut.target - cut.start) * swing - yaw);
    if (cut.kick) {
      p.slide = 1 - ramp(age, 0, plantTime);
      p.cutPace = 1 + (kickBoost - 1) * (1 - ease(ramp(age, plantTime, 1.05)));
    } else {
      p.slide = 1 - ramp(age, 0.22, slideTime);
      p.spin = ramp(age, 0.14, 0.2) * (1 - ease(ramp(age, slideTime + 0.05, slideTime + 0.42)));
      p.skid = age < slideTime ? 1 : 1 - ease(ramp(age, slideTime, slideTime + 0.3));
      p.cutPace = 0.55 + 0.45 * ease(ramp(age, slideTime, cutDuration));
    }
  }
  const sliding = cut && age < (cut.kick ? plantTime : slideTime);
  const intent = blocked ? 0 : sliding ? cut.side : steer;
  p.bank += (intent - p.bank) * (1 - Math.exp(-dt * (intent === 0 ? 16 : 7)));
  // Lead with a lean. A held key traces an arc; releasing it settles on the
  // new heading instead of snapping back to an axis.
  const rate = 2.38;
  if (!cut || age > 0.5) p.viewTurn = rate * p.bank * dt;
  const heading = yaw + p.viewTurn;
  if (sliding) return { ...command, x: 0, z: 0 };
  if (p.course === null || p.speed < 0.35 || !forward) p.course = heading;
  else p.course += clamp(wrap(heading - p.course), -rate * dt, rate * dt);
  return { ...command, x: Math.sin(p.course) * forward, z: -Math.cos(p.course) * forward };
}

// Velocity during a cut, replacing the normal drive. Returns false otherwise.
export function cutMotion(p, pace, ice, dt) {
  const cut = p.cut;
  if (!cut) return false;
  const { age, kick } = cut;
  if (!cut.launched && age < (kick ? plantTime : slideTime)) {
    if (kick) {
      // Spring into the face and hold the plant against it.
      const { face } = kick;
      const gap = Math.hypot(p.x - face.x, p.z - face.z) - 0.42;
      p.vx = (-face.nx * Math.max(0, gap)) / Math.max(dt, plantTime - age);
      p.vz = (-face.nz * Math.max(0, gap)) / Math.max(dt, plantTime - age);
    } else {
      // Keep sliding on the old line, scrubbing speed through the claws.
      const along = Math.max(0, p.vx * cut.dirX + p.vz * cut.dirZ) * Math.exp(-dt * (ice ? 2.1 : 3.4));
      p.vx = cut.dirX * along;
      p.vz = cut.dirZ * along;
    }
    p.driving = true;
    return true;
  }
  if (!cut.launched) {
    cut.launched = true;
    const x = Math.sin(cut.target),
      z = -Math.cos(cut.target);
    // `pace` already carries the post-cut slowdown.
    const speed = kick ? kick.speed * kickBoost : Math.max(Math.hypot(p.vx, p.vz), pace);
    p.vx = x * speed;
    p.vz = z * speed;
  }
  return false;
}
