import { T, group, mesh, bake, flow, rod, box, ball, shine, lit } from './shapes.js';
import { glow } from './effects.js';
import { gates, local } from './terrain.js';
import { blastReach, entryTime, exitTime } from './powers.js';
import { eruptionMs, warningMs } from '../src/scene/icequake';
import { recovery, swipeTime, tailTime, tailWhip } from './duel.js';
import { items } from '../server/src/plains';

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
// Three tapered ribbons in a single reusable mesh. The same strips trace
// the slipstream, the tail's arc and the three fingers of a reaching claw.
function ribbons(stage) {
  const geo = new T.BufferGeometry();
  const n = 16,
    attr = new T.BufferAttribute(new Float32Array(3 * (n + 1) * 6), 3);
  const faces = [];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < n; i++) {
      const a = 2 * (j * (n + 1) + i);
      faces.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  geo.setAttribute('position', attr);
  geo.setIndex(faces);
  const strip = mesh(
    stage,
    geo,
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide }),
  );
  strip.frustumCulled = false;
  return (color, opacity, curve) => {
    strip.visible = opacity > 0.01;
    if (!strip.visible) return;
    strip.material.color.setHex(color);
    strip.material.opacity = opacity;
    for (let j = 0; j < 3; j++)
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          k = 2 * (j * (n + 1) + i);
        const [x, y, z, w] = curve(j, t);
        attr.setXYZ(k, x, y, z);
        attr.setXYZ(k + 1, x, y + w * Math.sin(t * Math.PI), z);
      }
    attr.needsUpdate = true;
  };
}
function actionFx(stage, world, index) {
  const wake = ribbons(stage),
    slash = ribbons(stage);
  const shock = mesh(
    stage,
    new T.TorusGeometry(1, 0.034, 5, 36),
    new T.MeshBasicMaterial({
      color: 0xc7ffff,
      transparent: true,
      depthWrite: false,
    }),
  );
  const geom = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(24 * 3), 3);
  geom.setAttribute('position', pos);
  const dust = new T.Points(
    geom,
    new T.PointsMaterial({ size: 0.064, transparent: true, depthWrite: false }),
  );
  dust.frustumCulled = false;
  stage.add(dust);
  // A hit lands: a ring bursts out round the victim and ice chips fly off
  // in the direction it was thrown. Coloured by whoever landed the blow.
  const hit = mesh(
    stage,
    new T.TorusGeometry(1, 0.05, 6, 40),
    new T.MeshBasicMaterial({ color: index ? 0xc6ffff : 0xffb070, transparent: true, depthWrite: false }),
  );
  hit.rotation.x = Math.PI / 2;
  const flash = glow(stage, 0, 0, 0, 1, index ? 0xe0ffff : 0xffd2a0, 0.9);
  const chipGeo = new T.BufferGeometry();
  const chips = new T.BufferAttribute(new Float32Array(18 * 3), 3);
  const chipV = new Float32Array(18 * 3);
  chipGeo.setAttribute('position', chips);
  const chip = new T.Points(
    chipGeo,
    new T.PointsMaterial({
      color: index ? 0xdfffff : 0xffd9a8,
      size: 0.09,
      transparent: true,
      depthWrite: false,
    }),
  );
  chip.frustumCulled = false;
  stage.add(chip);
  let lastReel = 0,
    hitAt = -1;
  return (game, p, y, time, reduced, first) => {
    const fp = first && !index;
    const { duel } = game;
    const c = Math.cos(p.angle),
      s = Math.sin(p.angle);
    const dash = p.active === 'dash',
      speed = !index && p.power > 0;
    const boosting = dash || speed || p.active === 'pepper';
    const color = colors[p.active] ?? (index ? 0xff923f : 0x9cfbff);
    const length = dash ? 3.15 : speed ? 2.44 : 1.62;
    shock.visible = dash && !reduced && !fp;
    if (shock.visible) {
      const progress = 1 - (p.remaining * 1000) / items.dash.ms;
      shock.position.set(p.x - s * progress, y + 0.57, p.z + c * progress);
      shock.rotation.y = -p.angle;
      shock.scale.setScalar(0.38 + progress * 0.91);
      shock.material.opacity = 1 - progress;
    }
    wake(color, !fp && !reduced && boosting && p.speed > 0.2 ? (dash ? 0.94 : 0.74) : 0, (j, t) => {
      const phase = j * 2.094 + time * (dash ? 24 : 11) - t * 3.4;
      const width = (0.34 + 0.5 * t) * Math.cos(phase),
        back = t * length - 0.52;
      const x = p.x + width * c - back * s,
        z = p.z + width * s + back * c;
      return [x, world.ground({ x, z }) + 0.57 + 0.41 * Math.sin(phase), z, dash ? 0.18 : 0.094];
    });
    // A new reel starts the burst.
    if (p.reel > lastReel + 0.05) {
      hitAt = time;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const out = 1.2 + (i % 3) * 0.7;
        chips.setXYZ(i, p.x, y + 0.6, p.z);
        chipV[3 * i] = p.reelX * 2.6 + Math.cos(a) * out;
        chipV[3 * i + 1] = 1.4 + (i % 4) * 0.55;
        chipV[3 * i + 2] = p.reelZ * 2.6 + Math.sin(a) * out;
      }
    }
    lastReel = p.reel;
    const since = time - hitAt;
    const bursting = hitAt >= 0 && since < 0.55 && !reduced;
    hit.visible = flash.visible = chip.visible = bursting;
    if (bursting) {
      const k = since / 0.55;
      hit.position.set(p.x, y + 0.45, p.z);
      hit.scale.setScalar(0.35 + 1.5 * Math.sqrt(k));
      hit.material.opacity = 0.9 * (1 - k);
      flash.position.set(p.x, y + 0.7, p.z);
      flash.scale.setScalar(0.8 + 1.4 * k);
      flash.material.opacity = 0.85 * (1 - k) ** 2;
      for (let i = 0; i < 18; i++) {
        chipV[3 * i + 1] -= 9 * (1 / 60);
        chips.setXYZ(
          i,
          chips.getX(i) + chipV[3 * i] / 60,
          Math.max(y + 0.02, chips.getY(i) + chipV[3 * i + 1] / 60),
          chips.getZ(i) + chipV[3 * i + 2] / 60,
        );
      }
      chips.needsUpdate = true;
      chip.material.opacity = 1 - k;
    }
    const swiping = duel && duel.from !== index;
    const u = swiping ? duel.age / (swipeTime + recovery) : 0;
    // The swept trail follows the tail tip over its last tenth of a second,
    // brightest through the strike.
    const v = 1 - p.tail / tailTime;
    const target = game.players[1 - index];
    const strike = p.tail ? Math.sin(Math.PI * Math.min(1, Math.max(0, (v - 0.18) / 0.5))) : 0;
    slash(
      index ? 0xffaa63 : 0xc6ffff,
      reduced || first ? 0 : p.tail ? 0.95 * strike : 0.89 * Math.sin(Math.PI * u),
      (j, t) => {
        if (p.tail) {
          const swing = p.side * tailWhip(v - 0.12 * (1 - t));
          const r = 1.05 + j * 0.2;
          // Behind the body, swung toward the body's right by `swing`.
          const bx = -s,
            bz = c;
          const x = p.x + r * (bx * Math.cos(swing) + c * Math.sin(swing));
          const z = p.z + r * (bz * Math.cos(swing) + s * Math.sin(swing));
          return [x, y + 0.32 + j * 0.07, z, 0.16 * t];
        }
        const a = Math.sin(Math.PI * u) * (0.41 + 0.59 * t);
        const x = p.x + (target.x - p.x) * a,
          z = p.z + (target.z - p.z) * a;
        const bend = (j - 1) * 0.105 + Math.sin(t * Math.PI) * 0.24 * duel.side;
        return [
          x + c * bend,
          world.ground({ x, z }) + 0.87 + 0.27 * Math.sin(t * Math.PI) + j * 0.085,
          z + s * bend,
          0.066,
        ];
      },
    );
    dust.visible = !!(p.active || p.power) && !reduced && !fp;
    if (!dust.visible) return;
    dust.material.color.setHex(color);
    for (let i = 0; i < pos.count; i++) {
      const u = (time * (dash ? 4 : 1.6) + i * 0.618) % 1;
      const a = i * 2.4 + time * (p.active === 'hourglass' ? -6 : 4);
      const r = p.active === 'magnet' ? 1.6 * (1 - u) : p.active === 'shell' ? 0.8 : 0.36 + 0.48 * u;
      const back = boosting ? u * length : 0;
      const height =
        p.active === 'feather'
          ? 1.6 * (1 - u)
          : p.active === 'hourglass'
            ? 0.65 + 0.33 * Math.sin(2 * a)
            : u * 1.2;
      pos.setXYZ(i, p.x + Math.cos(a) * r - s * back, y + 0.1 + height, p.z + Math.sin(a) * r + c * back);
    }
    pos.needsUpdate = true;
  };
}
export function fieldFx(stage, world, models) {
  const shapes = relics();
  const streaks = new T.Group();
  const wind = [ribbons(streaks), ribbons(streaks)];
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
  const runners = models.map(({ body }, i) => ({
    animate: actionFx(stage, world, i),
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
  return (game, camera, reduced, first) => {
    const { field, players } = game;
    const time = field.elapsed / 1000;
    const doux = players[0];
    const dash = doux.active === 'dash';
    if (!streaks.parent) camera.add(streaks);
    for (const [i, draw] of wind.entries()) {
      const show = first && !reduced && doux.speed > 0.2 && (dash || doux.power || doux.active === 'pepper');
      draw(colors[doux.active] ?? 0xc3ffff, show ? (dash ? 0.9 : 0.55) : 0, (j, t) => {
        const a = (time * (dash ? 5 : 2.5) + 0.34 * j + i * 0.47) % 1;
        const r = 0.52 + 0.62 * a + 0.28 * t;
        return [
          (i ? 1 : -1) * r * camera.aspect * 0.31,
          (j - 1.15) * r * 0.18 + 0.02 * Math.sin(t * 3.14),
          -0.4,
          dash ? 0.013 : 0.006,
        ];
      });
    }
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
      runners[i].animate(game, p, y, time, reduced, first);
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
      shield.scale.setScalar(reduced ? 1 : 1 + 0.065 * Math.sin(time * 9));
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
