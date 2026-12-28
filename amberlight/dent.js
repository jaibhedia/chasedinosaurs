import { T, range, mesh, group } from './shapes.js';

const tau = Math.PI * 2;
const ease = (t) => 1 - (1 - t) ** 3;
const life = 2.3;

// A shallow faceted crater punched into the surface: dark at the bottom,
// a lighter crushed slope and a raised, broken lip of white rubble.
function crater() {
  const sides = 11;
  const ring = (r, z, wobble) =>
    Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * tau,
        k = r * (1 + range(-wobble, wobble));
      return [Math.cos(a) * k, Math.sin(a) * k, z];
    });
  // Mostly shadow, so it reads as a hollow, with only a thin bright broken rim.
  const rings = [[[0, 0, -0.11]], ring(0.1, -0.07, 0.25), ring(0.18, -0.02, 0.2), ring(0.22, 0.025, 0.22)];
  const shades = [
    [0.01, 0.06, 0.12],
    [0.05, 0.17, 0.28],
    [0.2, 0.42, 0.55],
    [0.86, 0.96, 1],
  ];
  const position = [],
    color = [];
  const push = (ring, i, shade) => {
    position.push(...ring[i % ring.length]);
    color.push(...shade);
  };
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < sides; i++) {
      const a = rings[r],
        b = rings[r + 1];
      push(a, i, shades[r]);
      push(b, i, shades[r + 1]);
      push(b, i + 1, shades[r + 1]);
      if (a.length > 1) {
        push(a, i, shades[r]);
        push(b, i + 1, shades[r + 1]);
        push(a, i + 1, shades[r]);
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geo.computeVertexNormals();
  return geo;
}

// Jagged, tapering crack ribbons in the wall plane. Each grows from the
// crater outwards by extending its draw range.
function fissures() {
  const position = [],
    starts = [];
  function branch(x, y, angle, length, width, depth) {
    const steps = 5;
    let px = x,
      py = y,
      fork = null;
    const begin = position.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        w = width * (1 - 0.85 * t);
      const a = angle + range(-0.45, 0.45);
      if (i) {
        px += Math.cos(a) * (length / steps);
        py += Math.sin(a) * (length / steps);
      }
      const nx = -Math.sin(a) * w,
        ny = Math.cos(a) * w;
      position.push(px + nx, py + ny, 0.012, px - nx, py - ny, 0.012);
      if (depth && i === 2) fork = [px, py, angle + range(0.5, 0.9) * (range(-1, 1) < 0 ? -1 : 1), w];
    }
    starts.push([begin, steps]);
    // Build the side branch after this ribbon so its vertices stay contiguous.
    if (fork) branch(fork[0], fork[1], fork[2], length * 0.45, fork[3], 0);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * tau + range(-0.25, 0.25);
    branch(Math.cos(a) * 0.15, Math.sin(a) * 0.15, a, range(0.32, 0.62), range(0.022, 0.034), 1);
  }
  // Interleave segments from every branch so all of them grow at once.
  const index = [];
  for (let i = 0; i < 5; i++)
    for (const [begin, steps] of starts) {
      if (i >= steps) continue;
      const a = begin + 2 * i;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geo.setIndex(index);
  return geo;
}

export function wallDent(stage, ground) {
  const root = group(stage);
  root.visible = false;
  const pit = mesh(
    root,
    crater(),
    new T.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
      side: T.DoubleSide,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    }),
  );
  const cracks = fissures();
  const total = cracks.index.count;
  const lines = mesh(
    root,
    cracks,
    new T.MeshBasicMaterial({
      color: 0x05283f,
      transparent: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -6,
    }),
  );
  // Chunks of the face break off, tumble, bounce once and melt away.
  const shards = Array.from({ length: 11 }, (_, i) => {
    const m = mesh(
      stage,
      new T.OctahedronGeometry(i < 4 ? 0.075 : range(0.03, 0.055), 0),
      new T.MeshStandardMaterial({ color: 0xc7f6ff, roughness: 0.25, flatShading: true, transparent: true }),
    );
    m.visible = false;
    return { m, v: new T.Vector3(), spin: new T.Vector3(), bounced: false };
  });
  const out = new T.Vector3();
  let current = null,
    last = null,
    trickle = 0;
  return (face, age, dt, emit) => {
    // Each kick supplies a new face object; never replay an expired one.
    const fresh = face && face !== last;
    if (fresh) {
      last = face;
      // A new impact: place the pit just proud of the rock fronts.
      current = { face, born: age, y: 0 };
      const y = ground(face) + 0.62;
      current.y = y;
      root.position.set(face.x + face.nx * 0.16, y, face.z + face.nz * 0.16);
      root.rotation.set(0, Math.atan2(face.nx, face.nz), range(0, tau));
      const tint = face.ice ? 0xc7f6ff : 0x8a5a33;
      pit.material.color.setHex(face.ice ? 0xffffff : 0xd9a173);
      lines.material.color.setHex(face.ice ? 0x05283f : 0x2b1408);
      out.set(face.nx, 0, face.nz);
      for (const s of shards) {
        s.m.visible = true;
        s.m.material.color.setHex(tint);
        s.m.material.opacity = 1;
        s.m.position.set(root.position.x, y + range(-0.1, 0.1), root.position.z);
        const sideways = range(-1.6, 1.6);
        s.v.set(
          out.x * range(1.2, 3.4) + out.z * sideways,
          range(0.8, 3.2),
          out.z * range(1.2, 3.4) - out.x * sideways,
        );
        s.spin.set(range(-14, 14), range(-14, 14), range(-14, 14));
        s.bounced = false;
      }
      trickle = 0;
      for (let i = 0; i < 26; i++) {
        const sideways = range(-1.4, 1.4);
        emit(
          root.position.x,
          y + range(-0.12, 0.12),
          root.position.z,
          face.nx * range(0.6, 2.6) + face.nz * sideways,
          range(0.4, 2.4),
          face.nz * range(0.6, 2.6) - face.nx * sideways,
          face.ice ? 0.7 : 0.8,
          face.ice ? 0.95 : 0.62,
          face.ice ? 1 : 0.38,
          range(0.5, 0.9),
        );
      }
    }
    if (!current) return;
    const t = age - current.born;
    if (!face || t > life || t < 0) {
      root.visible = false;
      for (const s of shards) s.m.visible = false;
      current = null;
      return;
    }
    root.visible = true;
    // Punch in with a slight overshoot, then settle; cracks race outwards.
    const punch = Math.min(1, t / 0.09);
    root.scale.setScalar(punch < 1 ? 1.25 * ease(punch) : 1 + 0.25 * Math.exp(-(t - 0.09) * 18));
    lines.geometry.setDrawRange(0, Math.ceil((total * ease(Math.min(1, t / 0.22))) / 6) * 6);
    const fade = Math.min(1, (life - t) / 0.6);
    pit.material.opacity = lines.material.opacity = fade;
    // Fine ice keeps sifting out of the fracture for a moment.
    trickle += dt;
    while (t < 0.9 && trickle > 0.03) {
      trickle -= 0.03;
      const { face: f } = current;
      emit(
        root.position.x + f.nz * range(-0.18, 0.18),
        current.y + range(-0.15, 0.1),
        root.position.z - f.nx * range(-0.18, 0.18),
        f.nx * range(0.1, 0.7) + range(-0.3, 0.3),
        range(-0.3, 0.6),
        f.nz * range(0.1, 0.7) + range(-0.3, 0.3),
        0.62,
        0.85,
        0.95,
        range(0.5, 0.9),
      );
    }
    for (const s of shards) {
      if (!s.m.visible) continue;
      s.v.y -= 9.8 * dt;
      s.m.position.addScaledVector(s.v, dt);
      s.m.rotation.x += s.spin.x * dt;
      s.m.rotation.y += s.spin.y * dt;
      s.m.rotation.z += s.spin.z * dt;
      const floor = ground(s.m.position) + 0.03;
      if (s.m.position.y < floor) {
        s.m.position.y = floor;
        if (s.bounced) s.v.set(0, 0, 0);
        else {
          s.v.set(s.v.x * 0.45, -s.v.y * 0.35, s.v.z * 0.45);
          s.spin.multiplyScalar(0.4);
          s.bounced = true;
        }
      }
      s.m.material.opacity = Math.min(1, (1.6 - t) * 2.5);
      if (t > 1.6) s.m.visible = false;
    }
  };
}
