import { T, group, mesh, bake, flow, rod, box, ball, shine, lit } from './shapes.js';
import { glow } from './effects.js';
import { gates, local } from './terrain.js';
import { blastReach } from './powers.js';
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
export function fieldFx(stage, world, models) {
  const shapes = relics();
  const arches = gates.map((p) => {
    const root = group(stage, p.x, world.ground(p) + 0.02, p.z);
    ring(root, 0.56, 0.04, 0x66ffff);
    glow(root, 0, 0.6, 0, 1.9, 0x45faff, 0.58);
    for (let i = 0; i < 3; i++) ring(root, 0.42, 0.018, 0xbfffff);
    return root;
  });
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
      const path = new T.CatmullRomCurve3(line.map((p) => new T.Vector3(p.x, 0.027, p.z)));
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
          0.5,
          p.z,
        );
    }
  }
  return (game, camera) => {
    const { field, players } = game;
    const time = field.elapsed / 1000;
    for (const root of arches) {
      root.visible = field.elapsed >= field.state.gateUntil;
      for (let i = 2; i < 5; i++) root.children[i].position.y = (time + i / 3) % 1;
    }
    let count = 0;
    for (const site of field.sites) {
      if (!site.item) continue;
      const { root, symbol, light, circle } = drops[count++];
      root.visible = true;
      root.position.set(site.x, world.ground(site) + 0.04, site.z);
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
      skin.emissive.setHex(i ? 0xff3a0c : 0x10edff);
      skin.emissiveIntensity = p.power ? 0.36 + 0.12 * Math.sin(time * 16) : 0;
      aura.visible = !!(p.active || p.power || p.warp || p.freeze);
      aura.position.set(p.x, y + 0.05, p.z);
      aura.material.color.setHex(colors[p.active] ?? (i && p.power ? 0xff7431 : 0x7fffff));
      aura.scale.setScalar(p.warp ? 2 - p.warp * 3 : 1 + 0.085 * Math.sin(time * 12));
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
        crack.scale.y = age < 0 ? 0.06 : 1.4 * Math.sin((age / eruptionMs) * Math.PI);
      });
    }
  };
}
