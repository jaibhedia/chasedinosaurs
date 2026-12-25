import { T, group, mesh, bake, flow, rod, box, ball, shine, lit } from './shapes.js';
import { glow } from './effects.js';
import { gates, local } from './terrain.js';
import { blastReach, entryTime, exitTime } from './powers.js';
import { eruptionMs, warningMs } from '../src/scene/icequake';

const colors = {
  dash: 0x49eaff,
  pepper: 0xff5d28,
  feather: 0xdeffff,
  magnet: 0xff649b,
  hourglass: 0xffda60,
  shell: 0x9bffab,
};

// Keep the six original silhouettes readable from the chase camera. Bake once
// and share the geometry across the four possible simultaneous pickup slots.
function relics() {
  const set = Object.fromEntries(Object.keys(colors).map((key) => [key, new T.Group()]));
  const { pepper, magnet, shell, dash, hourglass, feather } = set;
  const bronze = shine(0xc27126, 0.36, 0.38),
    gold = lit(0xffd375),
    ivory = lit(0xeaffff);
  flow(
    pepper,
    shine(0xff3012),
    [
      [-0.28, -0.2, 0, 0],
      [-0.04, -0.12, 0, 0.09],
      [0.12, 0.09, 0, 0.135],
      [0.13, 0.18, 0, 0.025],
    ],
    10,
  );
  ball(pepper, 0x73b632, 0.13, 0.17, 0, 0.114, 0.045, 0.1);
  rod(pepper, 0x499227, [0.13, 0.17, 0], [0.07, 0.28, 0], 0.042, 0.028);
  mesh(magnet, new T.TorusGeometry(0.17, 0.08, 8, 16, Math.PI), shine(0xff1844), 0, -0.02).rotation.z =
    Math.PI;
  for (const s of [-1, 1]) {
    box(magnet, shine(0xff1844), s * 0.17, 0.047, 0, 0.16, 0.16, 0.16);
    box(magnet, ivory, s * 0.17, 0.18, 0, 0.16, 0.107, 0.16);
    rod(hourglass, bronze, [s * 0.16, -0.24, 0], [s * 0.16, 0.24, 0], 0.021);
    rod(hourglass, bronze, [0, s * 0.205, 0], [0, s * 0.265, 0], 0.206);
    rod(hourglass, gold, [0, 0, 0], [0, s * 0.195, 0], 0.018, 0.131);
    rod(hourglass, gold, [0, s * 0.235, 0], [0, s * 0.251, 0], 0.21);
    for (const x of [-0.14, 0.11]) {
      const end = [x + 0.12, 0, 0],
        tip = [x - 0.06, s * 0.206, 0];
      rod(dash, 0x159ec9, end, tip, 0.073, 0.041, 6);
      rod(dash, ivory, [x + 0.12, 0, 0.058], [x - 0.06, s * 0.206, 0.033], 0.024, 0.012, 5);
    }
  }
  const whorl = Array.from({ length: 26 }, (_, i) => {
    const a = i * 0.43,
      r = 0.016 + i * 0.0076;
    return [Math.cos(a) * r, Math.sin(a) * r, 0, 0.024 + i * 0.003];
  });
  flow(shell, bronze, whorl, 8, 2);
  flow(
    shell,
    gold,
    whorl.map(([x, y, , r]) => [x, y, r * 0.94, r * 0.18]),
    5,
    2,
  );
  rod(feather, ivory, [-0.21, -0.28, 0], [0.21, 0.28, 0], 0.023, 0.007);
  for (let i = 0; i < 7; i++) {
    const t = i / 7,
      x = t * 0.29 - 0.11,
      y = t * 0.4 - 0.14;
    for (const s of [-1, 1]) {
      const span = (1 - t * 0.74) * s;
      rod(
        feather,
        s > 0 ? 0x53d9ef : ivory,
        [x, y, 0],
        [x + 0.15 * span + 0.09, y - 0.11 * span + 0.13, 0],
        0.046,
        0.005,
        5,
      );
    }
  }
  Object.values(set).forEach(bake);
  return set;
}
function ring(root, r, width, color) {
  const m = mesh(
    root,
    new T.RingGeometry(r - width, r, 48),
    new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: T.DoubleSide }),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}
// A translucent, inward spiralling field shows which two arches are linked.
// During a crossing it closes over the runner, then bursts out of the far gate.
function portal(stage, world, p, index) {
  const root = group(stage, p.x, world.ground(p) + 0.02, p.z);
  root.rotation.y = p.yaw;
  const uniforms = { phase: { value: 0 }, pulse: { value: 0 } };
  const veil = mesh(
    root,
    new T.PlaneGeometry(1.74, 2.2),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 v;
      void main(){ v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 v; uniform float phase,pulse;
      void main(){
        float r=length(v), a=atan(v.y,v.x+.0001);
        float swirl=.5+.5*cos(3.*a+11.*r+phase*2.5);
        float rim=1.-smoothstep(.008,.042,abs(r-.86+.022*sin(phase+4.*a)));
        float runes=step(.48,cos(a*28.-phase))*smoothstep(.9,.95,r);
        float fog=(.08+.37*pow(swirl,4.))*(1.-smoothstep(.77,1.,r));
        float alpha=(fog+.58*rim+.72*runes+pulse*.85)*(1.-smoothstep(.96,1.,r));
        gl_FragColor=vec4(mix(vec3(.06,.78,1.),vec3(.85,1.,1.),rim*.55+pulse*.45),alpha);
      }`,
    }),
    0,
    1.03,
    0,
  );
  const light = glow(root, 0, 0.94, 0, 2.5, 0x45faff, 0.36);
  const wave = ring(root, 0.7, 0.038, 0xbfffff);
  const sparks = new T.BufferGeometry();
  const points = new T.BufferAttribute(new Float32Array(32 * 3), 3);
  sparks.setAttribute('position', points);
  const motes = new T.Points(
    sparks,
    new T.PointsMaterial({ color: 0xc0ffff, size: 0.064, transparent: true, depthWrite: false }),
  );
  motes.frustumCulled = false;
  root.add(motes);
  return (field, reduced) => {
    const age = field.transfer ? (field.elapsed - field.transfer.start) / 1000 : Infinity;
    const incoming = field.transfer?.index === index;
    const u = incoming ? age / entryTime : (age - entryTime) / exitTime;
    const active = u >= 0 && u < 1;
    const pulse = active ? (incoming ? u : 1 - u) : 0;
    root.visible = active || field.elapsed >= field.state.gateUntil;
    if (!root.visible) return;
    const t = reduced ? 0 : field.elapsed / 1000;
    uniforms.phase.value = t;
    uniforms.pulse.value = pulse;
    light.material.opacity = 0.3 + 0.55 * pulse;
    veil.scale.setScalar(reduced ? 1 : 1 - 0.48 * pulse);
    wave.material.opacity = 0.53 + 0.45 * pulse;
    wave.scale.setScalar(!reduced && active ? (incoming ? 1.9 - 1.55 * u : 0.4 + 2.5 * u) : 1);
    for (let i = 0; i < points.count; i++) {
      const theta = i * 2.4 + t * 1.6,
        r =
          active && !reduced ? 0.18 + (1 - pulse) * (1 + (i % 4) * 0.28) : 0.79 + 0.12 * Math.sin(i + t * 4);
      points.setXYZ(i, r * Math.cos(theta), 1 + r * Math.sin(theta), Math.sin(theta * 3) * (0.22 + pulse));
    }
    points.needsUpdate = true;
  };
}
export function fieldFx(stage, world, models) {
  const shapes = relics();
  // Drape ground indicators across the same ramps as the feet. A rigid
  // horizontal ring disappears halfway into the snow on a climb.
  function conform(ring, p, base) {
    const attr = ring.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const x = p.x + attr.getX(i) * ring.scale.x,
        z = p.z - attr.getY(i) * ring.scale.y;
      attr.setZ(i, (world.ground({ x, z }) - base) / ring.scale.z);
    }
    attr.needsUpdate = true;
  }
  const arches = gates.map((p, i) => portal(stage, world, p, i));
  const drops = Array.from({ length: 4 }, () => {
    const root = group(stage);
    const symbol = group(root);
    for (const [name, model] of Object.entries(shapes)) {
      const copy = model.clone();
      copy.name = name;
      symbol.add(copy);
    }
    const light = glow(root, 0, 0.45, 0, 1.3, 0xffdb93, 0.48);
    const circle = ring(root, 0.37, 0.026, 0xffdc8c);
    return { root, symbol, light, circle };
  });
  const runners = models.map(({ body }) => ({
    skin: body.material,
    aura: ring(stage, 0.55, 0.038, 0x55ffff),
    shield: mesh(
      stage,
      new T.SphereGeometry(0.88, 20, 14),
      new T.MeshBasicMaterial({ color: 0x90ffca, transparent: true, opacity: 0.22, depthWrite: false }),
    ),
  }));
  const wave = group(stage);
  const fan = mesh(
    wave,
    new T.RingGeometry(0.56, 1, 32, 1, Math.PI / 6, (Math.PI * 2) / 3),
    new T.MeshBasicMaterial({ color: 0xff732f, side: T.DoubleSide, transparent: true, depthWrite: false }),
  );
  fan.rotation.x = -Math.PI / 2;
  const cracks = group(stage);
  let previous;
  function fractures(faults) {
    cracks.traverse((child) => {
      child.geometry?.dispose();
      child.material?.dispose();
    });
    cracks.clear();
    for (const f of faults) {
      const line = f.line.map(local);
      const path = new T.CatmullRomCurve3(line.map((p) => new T.Vector3(p.x, world.ground(p) + 0.027, p.z)));
      const crack = mesh(
        cracks,
        new T.TubeGeometry(path, 12, 0.055, 4, false),
        new T.MeshBasicMaterial({ color: 0x70edff }),
      );
      for (const p of line)
        mesh(
          crack,
          new T.ConeGeometry(0.2, 1, 5),
          new T.MeshPhongMaterial({ color: 0x8af1ff }),
          p.x,
          world.ground(p) + 0.5,
          p.z,
        );
    }
  }
  return (game, camera, reduced) => {
    const { field, players } = game;
    const time = field.elapsed / 1000;
    for (const animate of arches) animate(field, reduced);
    let count = 0;
    for (const site of field.sites) {
      if (!site.item) continue;
      const { root, symbol, light, circle } = drops[count++];
      root.visible = true;
      if (root.position.x !== site.x || root.position.z !== site.z) {
        const base = world.ground(site);
        root.position.set(site.x, base + 0.04, site.z);
        conform(circle, site, base);
      }
      for (const child of symbol.children) child.visible = child.name === site.item;
      symbol.quaternion.copy(camera.quaternion);
      symbol.rotateY(0.45 * Math.sin(time * 2 + site.x));
      symbol.position.y = 0.58 + 0.08 * Math.sin(time * 4);
      circle.material.color.setHex(colors[site.item]);
      light.material.color.copy(circle.material.color);
    }
    for (; count < drops.length; count++) drops[count].root.visible = false;
    for (const [i, p] of players.entries()) {
      const { skin, aura, shield } = runners[i];
      const y = world.ground(p);
      skin.emissive.setHex(p.entering || p.warp ? 0x91ffff : i ? 0xff3a0c : 0x10edff);
      skin.emissiveIntensity = p.entering
        ? 1 - p.entering
        : p.warp
          ? p.warp / exitTime
          : p.power
            ? 0.36 + 0.12 * Math.sin(time * 16)
            : 0;
      aura.visible = !!(p.active || p.power || p.warp || p.freeze);
      aura.position.set(p.x, y + 0.05, p.z);
      aura.material.color.setHex(colors[p.active] ?? (i && p.power ? 0xff7431 : 0x7fffff));
      aura.scale.setScalar(p.warp ? 2 - p.warp * 3 : 1 + 0.085 * Math.sin(time * 12));
      if (aura.visible) conform(aura, p, y);
      shield.visible = p.active === 'shell' || p.freeze > 0;
      shield.material.color.setHex(p.freeze ? 0x87dfff : 0x90ffca);
      shield.position.set(p.x, y + 0.54, p.z);
    }
    const mort = players[1];
    wave.visible = !!field.blast && mort.power > 0;
    if (wave.visible) {
      const { x, z, angle } = field.blast;
      wave.position.set(x, world.ground({ x, z }) + 0.27, z);
      wave.rotation.y = -angle;
      wave.scale.setScalar(blastReach * (1 - 1.6 * mort.power));
      const attr = fan.geometry.attributes.position;
      const s = Math.sin(angle),
        c = Math.cos(angle),
        r = wave.scale.x;
      for (let i = 0; i < attr.count; i++) {
        const u = attr.getX(i) * r,
          v = attr.getY(i) * r;
        const h = world.ground({ x: x + c * u + s * v, z: z + s * u - c * v });
        attr.setZ(i, (h + 0.27 - wave.position.y) / r);
      }
      attr.needsUpdate = true;
      fan.material.opacity = mort.power * 1.7;
    }
    cracks.visible = field.event?.name === 'Meteor shower';
    if (cracks.visible) {
      if (previous !== field.faults) {
        fractures(field.faults);
        previous = field.faults;
      }
      cracks.children.forEach((crack, i) => {
        const age = field.event.age - field.faults[i].at;
        crack.visible = age >= -warningMs && age < eruptionMs;
        if (!crack.visible) return;
        crack.material.color.setHex(age < 0 && Math.floor(age / 125) % 2 ? 0x123360 : 0xaaffff);
        const height = age < 0 ? 0.06 : 1.4 * Math.sin((age / eruptionMs) * Math.PI);
        for (const shard of crack.children) {
          shard.scale.y = height;
          shard.position.y = world.ground(shard.position) + height / 2;
        }
      });
    }
  };
}
