// Steering and footwork run on the simulation clock, independent of render FPS.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => t * t * (3 - 2 * t);
export const cutDuration = 2.05;

export function steering() {
  return { bank: 0, course: null, viewTurn: 0, cut: null, skid: 0, cutPace: 1, brace: false, buffer: 0 };
}

// Only an ice face on the outside of the turn can supply the impulse.
// Resolve along the tangent with a little outward velocity to clear the wall.
function pushOff(p, face, side) {
  const { nx, nz } = face;
  const speed = Math.hypot(p.vx, p.vz);
  const normal = (p.vx * nx + p.vz * nz) / speed;
  const across = (-p.vz * nx + p.vx * nz) / speed;
  if (normal > 0.08 || side * across < -0.55) return null;
  const x = 0.4 * nx + 0.9165 * side * nz,
    z = 0.4 * nz - 0.9165 * side * nx;
  const heading = Math.atan2(x, -z);
  return { heading, face, vx: x * speed * 0.94, vz: z * speed * 0.94 };
}

export function steerRunner(p, command, world, dt) {
  const { yaw, forward = 0, steer = 0 } = command;
  p.viewTurn = 0;
  p.skid = 0;
  p.cutPace = 1;
  const blocked = p.freeze || p.knock || p.entering || p.dashLeft || p.stumble;
  if (blocked) {
    p.cut = null;
    p.buffer = 0;
    p.bank = 0;
    p.course = null;
  }
  const running = forward > 0 && p.speed > 2.3 && !blocked;
  const face = running && !p.cut ? world.iceFace?.(p) : null;
  p.brace = !!face && p.vx * face.nx + p.vz * face.nz <= 0.08 * p.speed;
  p.buffer = command.cut && !blocked && !p.cut ? 0.18 : Math.max(0, p.buffer - dt);
  if (p.cut) {
    p.cut.age += dt;
    if (p.cut.age >= cutDuration) p.cut = null;
  }
  if (running && p.buffer && Math.abs(steer) > 0.22 && !p.cut) {
    const side = Math.sign(steer);
    const kick = face && pushOff(p, face, side);
    p.cut = { age: 0, side, kick, start: yaw };
    p.buffer = 0;
    p.bank = side;
    if (kick) {
      p.vx = kick.vx;
      p.vz = kick.vz;
    }
  }
  const cut = p.cut;
  const planted = cut && cut.age < 0.21;
  const intent = blocked ? 0 : planted ? cut.side : steer;
  p.bank += (intent - p.bank) * (1 - Math.exp(-dt * (intent === 0 ? 16 : 7)));
  const age = cut?.age ?? Infinity;
  // Lead with a lean. A held key traces an arc; releasing it settles on the
  // new heading instead of snapping back to an axis.
  let rate = 2.38;
  if (cut && !cut.kick) {
    const recovery = clamp((age - 0.26) / (cutDuration - 0.26), 0, 1);
    p.cutPace = 1 - 0.53 * ease(Math.min(1, age / 0.24)) * (1 - ease(recovery));
    p.skid = 1 - ease(clamp((age - 0.31) / 0.46, 0, 1));
    rate += 3.08 * (1 - ease(clamp((age - 0.3) / 0.22, 0, 1)));
  }
  p.viewTurn = rate * p.bank * dt;
  let heading = yaw + p.viewTurn;
  if (cut?.kick && age < 0.31) {
    const { kick, start } = cut;
    const progress = ease(Math.min(1, (age + dt) / 0.31));
    p.viewTurn = wrap(start + wrap(kick.heading - start) * progress - yaw);
    heading = kick.heading;
    p.skid = 1 - progress;
    p.course = heading;
  }
  if (p.course === null || p.speed < 0.35 || !forward) p.course = heading;
  else p.course += clamp(wrap(heading - p.course), -rate * dt, rate * dt);
  return { ...command, x: Math.sin(p.course) * forward, z: -Math.cos(p.course) * forward };
}
