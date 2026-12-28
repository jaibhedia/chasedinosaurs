import { T, range, PI, sin, cos, group, lit, mesh } from './shapes.js';
import { blur, glow, canvasTex } from './effects.js';
import { elevation } from './terrain.js';

// The grooves are strips between consecutive pairs of foot positions.
// Sample the terrain along both edges so they climb ramps with the runner.
export function turnMarks(stage, ground) {
  const scratch = canvasTex((ctx) => {
    for (const x of [18, 62, 105]) {
      ctx.fillStyle = '#13364ab8';
      ctx.fillRect(x - 8, 0, 20, 128);
      ctx.fillStyle = '#d6ffff';
      ctx.fillRect(x - 7, 0, 8, 128);
    }
  });
  const count = 42;
  const geo = new T.PlaneGeometry(1, 1, 1, 2 * count - 1);
  const pos = geo.attributes.position;
  const colors = new T.BufferAttribute(new Float32Array(pos.count * 4), 4);
  geo.setAttribute('color', colors);
  // Each independent strip has two vertices per row. Disconnect the
  // neighbouring strip by dropping the intervening triangles.
  const indices = [];
  for (let i = 0; i < count; i++) {
    const a = 4 * i;
    indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  geo.setIndex(indices);
  const tracks = mesh(
    stage,
    geo,
    new T.MeshBasicMaterial({
      map: scratch,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
    }),
  );
  tracks.frustumCulled = false;
  const fracture = canvasTex((ctx) => {
    let seed = 421;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      let x = 64,
        y = 64;
      ctx.moveTo(x, y);
      for (let j = 0; j < 5; j++) {
        const turn = a + rnd() * 1.2 - 0.6;
        x += cos(turn) * 12;
        y += sin(turn) * 12;
        ctx.lineTo(x, y);
        if (j === 1 || j === 3) {
          ctx.lineTo(x + cos(turn + 1) * 13, y + sin(turn + 1) * 13);
          ctx.moveTo(x, y);
        }
      }
    }
    ctx.strokeStyle = '#053b59';
    ctx.lineWidth = 3.8;
    ctx.stroke();
    ctx.strokeStyle = '#ceffff';
    ctx.lineWidth = 1.7;
    ctx.stroke();
  });
  const crack = mesh(
    stage,
    new T.PlaneGeometry(1.26, 1.05),
    new T.MeshBasicMaterial({
      map: fracture,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  const born = new Float32Array(count).fill(-10);
  let runner,
    last = null,
    cursor = 0;
  return (p, time) => {
    if (runner !== p) {
      runner = p;
      last = null;
      born.fill(-10);
    }
    const age = p.cut?.age ?? Infinity;
    const face = p.cut?.kick?.face;
    crack.visible = !!face && age < 1.24;
    if (crack.visible) {
      const { x, z, nx, nz } = face;
      crack.position.set(x + nx * 0.28, elevation(x, z) + 0.59, z + nz * 0.28);
      crack.rotation.y = Math.atan2(nx, nz);
      crack.scale.setScalar(0.45 + 0.55 * Math.min(1, age * 14));
      crack.material.opacity = Math.min(1, (1.24 - age) * 1.9);
    }
    if (!p.skid || p.entering || p.warp || p.speed < 0.35) last = null;
    else if (!last || Math.hypot(last.x - p.x, last.z - p.z) > 0.105) {
      const point = { x: p.x, z: p.z, c: cos(p.angle), s: sin(p.angle) };
      if (last)
        for (const side of [-1, 1]) {
          let i = 4 * cursor;
          for (const q of [last, point])
            for (const lane of [-0.062, 0.062]) {
              const x = q.x + q.c * (side * 0.195 + lane),
                z = q.z + q.s * (side * 0.195 + lane);
              pos.setXYZ(i++, x, ground({ x, z }) + 0.018, z);
            }
          born[cursor] = time;
          cursor = (cursor + 1) % count;
          pos.needsUpdate = true;
        }
      last = point;
    }
    tracks.visible = false;
    for (let i = 0; i < count; i++) {
      const alpha = Math.max(0, 1 - (time - born[i]) / 1.18);
      if (alpha > 0) tracks.visible = true;
      for (let k = 4 * i; k < 4 * i + 4; k++) colors.setXYZW(k, 1, 1, 1, alpha);
    }
    if (tracks.visible) colors.needsUpdate = true;
  };
}

// A short, bounded trail in world space. Only stamp on a new footfall.
export function footprints(stage, ground, icy) {
  const print = canvasTex((ctx) => {
    ctx.fillStyle = 'white';
    for (let toe = -1; toe <= 1; toe++) {
      ctx.beginPath();
      ctx.ellipse(64 + toe * 30, toe ? 57 : 49, 10, 39, toe * 0.4, 0, 2 * PI);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(64, 89, 24, 20, 0, 0, 2 * PI);
    ctx.fill();
  });
  const geo = new T.PlaneGeometry(0.19, 0.26).rotateX(-PI / 2);
  const marks = Array.from({ length: 24 }, () => {
    const mark = mesh(
      stage,
      geo,
      new T.MeshBasicMaterial({ map: print, transparent: true, depthWrite: false }),
    );
    mark.visible = false;
    return mark;
  });
  let cursor = 0;
  const up = new T.Vector3(0, 1, 0),
    normal = new T.Vector3();
  function stamp(x, z, angle, time) {
    const mark = marks[cursor];
    cursor = (cursor + 1) % marks.length;
    const y = ground({ x, z });
    mark.position.set(x, y + 0.008, z);
    normal
      .set(
        ground({ x: x - 0.08, z }) - ground({ x: x + 0.08, z }),
        0.16,
        ground({ x, z: z - 0.08 }) - ground({ x, z: z + 0.08 }),
      )
      .normalize();
    mark.quaternion.setFromUnitVectors(up, normal);
    mark.rotateY(-angle);
    mark.material.color.setHex(icy({ x, z }) ? 0xc4f6ff : 0x31628a);
    mark.userData.start = time;
    mark.visible = true;
  }
  function fade(time) {
    for (const mark of marks) {
      if (!mark.visible) continue;
      const age = time - mark.userData.start;
      mark.visible = age >= 0 && age < 1.35;
      mark.material.opacity = 0.54 * (1 - age / 1.35);
    }
  }
  return { stamp, fade };
}

export function makeEffects(stage) {
  const egg = group(stage, 0.04, 0, 0.63),
    gem = group(egg, 0, 0.91, 0);
  const profile = Array.from({ length: 33 }, (_, i) => {
    let a = (PI * i) / 32;
    return new T.Vector2(0.475 * sin(a) * (1 + 0.15 * cos(a)), -0.652 * cos(a));
  });
  const gold = new T.MeshStandardMaterial({
    color: 0xffb622,
    emissive: 0xe56b0b,
    emissiveIntensity: 0.63,
    metalness: 0.29,
    roughness: 0.24,
  });
  mesh(gem, new T.LatheGeometry(profile, 40), gold);
  const eggLight = new T.PointLight(0xffad33, 3.5, 4.5);
  eggLight.position.set(0.08, 0.15, 0.68);
  gem.add(eggLight);
  glow(gem, 0, 0, 0, 3.84, 0xffa032, 0.48);
  glow(gem, -0.208, 0.337, 0.35, 0.384, 0xfffbb8, 1);
  for (let i of [0, 1]) {
    let ring = mesh(
      egg,
      new T.TorusGeometry(0.74 + i * 0.23, 0.015 - i * 0.007, 6, 64),
      lit(0xffe58b),
      0,
      0.036,
      0,
    );
    ring.rotation.x = PI / 2;
    ring.name = 'marker';
  }
  function star(g, x, y, z, k) {
    const a = group(g, x, y, z);
    for (let j = 0; j < 2; j++)
      mesh(a, new T.OctahedronGeometry(1), lit(0xffffbc)).scale.set(
        k * (j ? 0.76 : 0.17),
        k * (j ? 0.11 : 1.26),
        k * 0.12,
      );
    glow(a, 0, 0, 0, k * 4, 0xffb720, 0.6);
  }
  star(gem, -0.23, 0.344, 0.39, 0.153);
  for (let i = 0; i < 19; i++)
    star(egg, range(-0.89, 0.89), range(0.26, 2.11), range(-0.64, 0.53), range(0.015, 0.069));
  const dust = new T.BufferGeometry(),
    xyz = [];
  for (let i = 0; i < 1100; i++) xyz.push(range(-26, 26), range(0.1, 17), range(-25, 24));
  dust.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  const flakes = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0xfaffff,
      size: 0.072,
      map: blur,
      transparent: true,
      depthWrite: false,
      opacity: 0.83,
    }),
  );
  stage.add(flakes);
  // The glowing egg shares the diamond inlay of the gates.
  gold.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 shell;\n' +
      s.vertexShader.replace('#include <begin_vertex>', 'shell=position;\n#include <begin_vertex>');
    s.fragmentShader =
      'varying vec3 shell;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   float v=abs(shell.y+.07),a=abs(fract(atan(shell.x,shell.z)*1.27324+.5)-.5);
   float mark=abs(a*1.94+v*4.62-1.);
   float edges=(1.-smoothstep(.045,.083,mark))+(1.-smoothstep(.009,.021,abs(v-.244)));
   outgoingLight=mix(outgoingLight,vec3(1.63,.77,.107),.18);
   outgoingLight+=vec3(1.36,.72,.25)*edges;
   outgoingLight+=vec3(1.65,.94,.37)*pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);
   #include <opaque_fragment>`,
      );
  };

  return { egg, gem, flakes };
}
