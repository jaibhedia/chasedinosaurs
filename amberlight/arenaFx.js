import { T, rnd, range, PI, sin, cos, group, lit, mesh, rock, flow, bake } from './shapes.js';
import { blur, glow } from './effects.js';
export function makeEffects(stage, doux, mort) {
  function skids(root, side) {
    const spray = group(root, side * 0.35, 0, 0.15);
    const fresh = lit(0xe6ffff),
      frost = lit(0x9ae6f4);
    for (let i = 0; i < 62; i++) {
      const t = rnd(),
        x = range(-0.39, 0.41) * t,
        k = range(0.006, 0.03) * (1 - 0.5 * t);
      const shard = rock(
        spray,
        i % 3 ? fresh : frost,
        x,
        0.027 + sin(PI * t) * range(0.025, 0.39),
        t * 1.49,
        k,
        k * 0.84,
        k * 1.71,
      );
      shard.rotation.set(range(-1, 1), range(-1, 1), range(-1, 1));
    }
    for (let j = 0; j < 4; j++) {
      let x = range(-0.16, 0.16);
      flow(
        spray,
        j % 2 ? frost : fresh,
        [
          [x, 0.027, 0.09, 0],
          [x * 0.88, 0.025, 0.68, 0.009],
          [x * 1.4, 0.023, 1.65, 0.005],
          [x * 1.77, 0.024, range(1.82, 2.76), 0],
        ],
        5,
        3,
      );
    }
    bake(spray);
    return spray;
  }
  const tracks = [skids(doux.g, 1), skids(mort.g, 1)];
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

  return { egg, gem, flakes, tracks };
}
