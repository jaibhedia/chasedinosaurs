import {
  T,
  V,
  clr,
  rnd,
  range,
  choose,
  PI,
  sin,
  cos,
  sqrt,
  max,
  min,
  TAU,
  group,
  matCache,
  lit,
  mesh,
  unit,
  boxGeo,
  ico,
  box,
  rock,
  rod,
  flow,
  bake,
} from './shapes.js';
import { bounds, gates, terrain } from './terrain.js';
import { contact, glow, canvasTex } from './effects.js';
import texUrl from './art/basin.webp';
export function makeFjord(scene, engine) {
  const trees = [],
    banks = [],
    drifts = [],
    posts = [];
  const env = group(scene),
    stage = group(scene);
  const snow = 0xf2fbf9,
    blueIce = 0x8ac8d5,
    slate = 0x1a445b,
    night = 0x102945,
    wood = 0x6b311f,
    red = 0xb32819,
    brass = 0xec9e38;
  const hemi = new T.HemisphereLight(0xc9e5ff, 0x739bb3, 1.22),
    sun = new T.DirectionalLight(0xffd198, 4.2);
  sun.position.set(-12, 12, -19);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, bottom: -19, top: 19, near: 0.1, far: 65 });
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  sun.shadow.normalBias = 0.022;
  sun.shadow.bias = -0.00016;
  sun.shadow.radius = 3;
  const rim = new T.DirectionalLight(0x9bd9ff, 0.84);
  rim.position.set(7, 4, -11);
  scene.add(sun, hemi, rim);
  scene.fog = new T.FogExp2(0x98bad1, 0.024);
  const sky = mesh(
    scene,
    new T.SphereGeometry(146, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v;
  float hash(vec2 p){return fract(sin(dot(p,vec2(133.42,63.11)))*4875.113);}
  float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  void main(){
   vec3 d=normalize(v);float h=clamp(d.y,0.,1.);
   vec3 col=mix(vec3(.84,.96,.94),vec3(.031,.285,.59),smoothstep(.025,.6,h));
   vec2 p=d.xz/(.16+h)*vec2(1.5,5.);
   float cloud=.58*noise(p)+.27*noise(2.1*p)+.15*noise(4.5*p);
   col=mix(col,vec3(1.,.96,.91),smoothstep(.48,.76,cloud)*.68);
   float a=distance(d,normalize(vec3(-.44,.315,-1.)));
   col+=vec3(1.,.71,.32)*(.48*exp(-a*4.)+.82*exp(-a*20.)+1.-smoothstep(.044,.046,a));
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
  }`,
    }),
  );
  sky.castShadow = sky.receiveShadow = false;

  function peak(x, z, w, h) {
    const v = [],
      c = [],
      n = 10,
      top = V(x + range(-0.18, 0.18) * w, h, z);
    let rings = [Array(n).fill(top)];
    const off = range(0, TAU);
    for (let j = 0; j < 3; j++) {
      const row = [];
      for (let k = 0; k < n; k++) {
        let angle = (k * TAU) / n + off,
          scale = [0.28, 0.53, 1][j] * range(0.84, 1.2);
        row.push(
          V(
            x + w * scale * cos(angle),
            h * ([0.68, 0.42, -0.2][j] + range(-0.14, 0.1)),
            z + w * scale * sin(angle),
          ),
        );
      }
      rings.push(row);
    }
    function tri(a, b, d, color) {
      v.push(...a.toArray(), ...b.toArray(), ...d.toArray());
      for (let j = 0; j < 3; j++) c.push(...clr(color).toArray());
    }
    for (let j = 1; j < 4; j++)
      for (let k = 0; k < n; k++) {
        let u = (k + 1) % n,
          [a, b, d, f] = [rings[j - 1][k], rings[j - 1][u], rings[j][k], rings[j][u]];
        const dark = choose([0x315778, 0x37627d, 0x1e4967, 0x6995b3]);
        tri(a, b, d, j < 3 ? snow : dark);
        tri(b, f, d, j === 1 ? snow : j === 2 && rnd() < 0.36 ? 0xb7d7e6 : dark);
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    geo.computeVertexNormals();
    const m = mesh(scene, geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
    m.castShadow = false;
  }
  for (let j = 0; j < 40; j++) {
    let a = (j * TAU) / 40,
      r = range(40, 64);
    peak(cos(a) * r, sin(a) * r, range(10, 24), range(8, 23));
  }
  let artSeed = 3953;
  function roll(a = 0, b = 1) {
    artSeed = (Math.imul(1664525, artSeed) + 1013904223) >>> 0;
    return a + ((b - a) * artSeed) / 4294967296;
  }
  function pine(p, x, y, z, h) {
    const root = group(p, x, y, z);
    if (Math.abs(p.position.x + x) < bounds.x && Math.abs(p.position.z + z) < bounds.z)
      trees.push({ x: p.position.x + x, z: p.position.z + z, r: h * 0.053 });
    root.scale.setScalar(h);
    root.rotation.y = rnd() * TAU;
    rod(root, 0x412c29, [0, 0, 0], [0, 1, 0], 0.033, 0.004, 7);
    const dark = choose([0x0c3741, 0x15454a, 0x0e2f3c]);
    const far = Math.hypot(p.position.x, p.position.z) > 20;
    for (let i = 0; i < 7; i++) {
      let t = i / 7,
        w = (1 - t) * 0.201 + 0.027,
        y = 0.211 + t * 0.85,
        n = i < 5 ? 9 : 6;
      const s = rnd() * TAU;
      for (let j = 0; j < n; j++) {
        const len = w * range(0.73, 1.24),
          powder = rnd() < 0.9;
        const b = group(root, 0, y + roll(-0.027, 0.026), 0);
        b.rotation.y = s + (j * TAU) / n;
        const tilt = 0.41 + t * 0.57 + roll(-0.12, 0.16);
        rock(b, dark, 0, 0.061, len * 0.43, len * 0.4, 0.036, len * 0.72).rotation.x = tilt;
        if (powder) rock(b, snow, 0, 0.101, len * 0.39, len * 0.377, 0.038, len * 0.67).rotation.x = tilt;
        if (far || j % 2 || i > 4) continue;
        for (let k = -1; k <= 1; k++) {
          const u = group(b, k * len * 0.139, 0.039, len * 0.58);
          u.rotation.y = k * 0.58 + roll(-0.2, 0.2);
          rock(u, dark, 0, -0.019, len * 0.179, len * 0.179, 0.022, len * roll(0.37, 0.59)).rotation.x =
            tilt + 0.23;
          if (powder)
            rock(u, snow, 0, 0.007, len * 0.132, len * 0.175, 0.023, len * roll(0.31, 0.5)).rotation.x =
              tilt + 0.22;
        }
      }
    }
    rod(root, snow, [0, 0.91, 0], [0.012, 1.159, 0], 0.049, 0, 7);
  }
  function dressHall(g) {
    for (let s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = s * (1.1 + i * 0.595);
        box(g, 0x442e26, x, 1.12, 1.84, 0.09, 2.28, 0.17);
        for (let y of [0.48, 1.72]) box(g, 0xaf7352, x, y, 1.85, 0.601, 0.097, 0.12);
      }
      for (let i = 0; i < 9; i++) {
        const x = s * (0.1 + i * 0.415);
        let k = roll(0.1, 0.44);
        rod(g, 0x9ac9d7, [x, 2.08 - k, 2.315], [x, 2.31, 2.315], 0.008, 0.077, 5);
        rock(g, snow, x, 2.41, 2.31, 0.348, roll(0.104, 0.216), 0.23);
      }
      rod(g, wood, [s * 3.28, 1.28, 1.855], [s * 2.46, 2.156, 1.855], 0.088);
      rod(g, brass, [s * 0.945, 2.23, 2.48], [s * 0.945, 1.52, 2.48], 0.024);
      box(g, lit(0xffa526), s * 0.945, 1.48, 2.48, 0.167, 0.28, 0.167);
      for (let v of [-1, 1]) box(g, night, s * 0.945, 1.48 + v * 0.155, 2.48, 0.25, 0.05, 0.25);
    }
  }
  function carvings(g) {
    for (let s of [-1, 1]) {
      let x = s * 2.42;
      for (let y of [0.52, 0.63, 1.18, 2.04])
        rod(
          g,
          brass,
          [x, y, 0],
          [x, y + 0.029, 0],
          y > 1.5 ? 0.655 : y > 1 ? 0.736 : 0.91,
          y > 1.5 ? 0.655 : y > 1 ? 0.736 : 0.91,
          16,
        );
      for (let i = -3; i <= 3; i++) {
        let a = i * 0.39,
          b = group(g, x + 0.803 * sin(a), 0.93, 0.803 * cos(a));
        b.rotation.y = a;
        b.rotation.x = -0.21;
        box(b, 0xd59747, 0, 0, 0, 0.177, 0.177, 0.041).rotation.z = PI / 4;
        box(b, slate, 0, 0, 0.028, 0.11, 0.11, 0.03).rotation.z = PI / 4;
      }
      for (let k of [-1, 1]) {
        flow(
          g,
          0x855537,
          [
            [x + 0.167 * k, 1.93, 0.61, 0.022],
            [x * 0.98 + 0.167 * k, 2.88, 0.527, 0.022],
            [x * 0.76 + 0.12 * k, 4.22, 0.378, 0.018],
            [x * 0.37 + 0.052 * k, 5.14, 0.206, 0.01],
            [0, 5.45, 0, 0],
          ],
          7,
          5,
        );
        for (let i = 0; i < 3; i++) {
          let y = 2.38 + i * 0.376,
            xx = x * (1 - 0.022 * i);
          rod(g, 0x855537, [xx, y, 0.576 - 0.037 * i], [xx + 0.128 * k, y + 0.18, 0.555 - 0.04 * i], 0.02);
        }
      }
      for (let i = 0; i < 6; i++)
        rock(
          g,
          snow,
          x + roll(-0.68, 0.68),
          0.456,
          roll(0.59, 0.83),
          roll(0.21, 0.4),
          roll(0.078, 0.211),
          0.34,
        );
      for (let k = 0; k < 3; k++)
        box(g, 0x8a6637, s * 2.37, 0.204 + 0.106 * k, 1.765 - 0.264 * k, 1.57, 0.026, 0.065);
    }
  }
  function monolith(s) {
    for (let y of [0.238, 0.324, 2.372, 2.445]) {
      const r = 0.82 - y * 0.079;
      rod(s, 0x99724c, [0, y, 0], [0, y + 0.04, 0], r, r, 5).rotation.y = PI / 5;
    }
    for (let j of [-1, 1]) {
      const g = group(s, 0, 1.5, 0.624);
      g.rotation.x = -0.088;
      for (let k of [0.39, 0.43]) {
        rod(g, 0x608395, [0, 0.948, 0], [j * k, 0.151, 0], 0.009);
        rod(g, 0x608395, [j * k, 0.151, 0], [0, -0.672, 0], 0.009);
      }
      rod(g, 0x6cd5cc, [0, -0.72, 0], [j * 0.134, -0.924, 0], 0.015);
      for (let i = 0; i < 3; i++)
        rock(s, snow, j * roll(0.3, 0.78), 0.12, roll(-0.3, 0.38), 0.39, roll(0.12, 0.46), 0.366);
    }
  }
  function bank(x, z, r, h, count) {
    if (Math.hypot(x, z) < 29) banks.push({ x, z, r: r * 1.09 });
    let g = group(env, x, 0, z);
    let a = rnd() * TAU;
    const colors = [0x2b7592, 0x34748b, 0x418aa6, 0x285e75, 0x43869b];
    rod(g, slate, [0, -0.8, 0], [0, h - 0.08, 0], r * 0.97, r * 0.87, 10);
    for (let j = 0; j < 18; j++) {
      let t = a + (j * TAU) / 18,
        dx = cos(t) * r * 0.82,
        dz = sin(t) * r * 0.82,
        H = h * range(0.82, 1.06),
        w = r * range(0.2, 0.32);
      const b = rod(g, choose(colors), [dx * 1.04, -0.3, dz * 1.04], [dx, H, dz], w, w * 0.75, 5);
      b.geometry = b.geometry.toNonIndexed();
      b.geometry.computeVertexNormals();
      rock(g, blueIce, dx, 0.13, dz, w * 1.38, 0.36, w * 1.32);
      rock(g, snow, dx, H, dz, w * 1.16, 0.28 + h * 0.058, w * 1.2);
      for (let k = 0; k < 2; k++) {
        const u = t + range(-0.13, 0.13),
          f = r * range(0.95, 1.026);
        const v = cos(u) * f,
          n = sin(u) * f;
        rod(
          g,
          choose([0x99ddee, 0x85c4d7, 0x5fb1d0]),
          [v * 1.03, H * range(0.08, 0.57), n * 1.03],
          [v, H + 0.07, n],
          0.01,
          r * range(0.033, 0.078),
          4,
        );
      }
    }
    rock(g, snow, 0, h, 0, r * 1.08, 0.52 + h * 0.074, r * 1.08);
    for (let i = 0; i < count; i++) {
      let u = rnd() * TAU,
        v = r * sqrt(rnd()) * 0.85;
      pine(g, v * cos(u), h + 0.19, v * sin(u), range(2.1, 5.9));
    }
  }
  for (let i = 0; i < 26; i++) {
    let a = (i / 26) * TAU;
    let r = range(34, 39);
    bank(cos(a) * r, sin(a) * r, range(4.1, 7), range(1.3, 5.7), 0);
  }
  for (const a of [
    [-18, -7, 4, 2.12, 5],
    [-15, 2, 2.5, 1.28, 4],
    [13, -13, 4.7, 1.51, 0],
    [19, -2, 3.6, 2.6, 6],
    [15, 8, 3.2, 1.23, 4],
    [-16.6, 13, 4.9, 1.71, 6],
    [2, 19, 4, 1.5, 5],
    [-9, -19, 3.9, 3, 3],
    [3.9, -19, 3.9, 1.2, 5],
  ])
    bank(...a);
  function drift(x, z, w, d, h, count) {
    drifts.push({ x, z, w, d, h });
    let g = group(env, x, 0, z);
    for (let j = 0; j < count; j++) {
      let t = range(-1, 1);
      pine(g, w * t * 0.76, h * (1 - t * t) ** 2 - 0.05, d * range(-0.29, 0.29), range(1.5, 3.8));
    }
  }
  for (let a of [
    [-12, -9, 3.4, 4, 0.39, 2],
    [9, -8, 4.5, 3, 0.38, 3],
    [-12, 6, 3, 4, 0.41, 3],
    [12, 4, 4, 4, 0.32, 3],
    [-4, -14, 7, 3, 0.32, 0],
    [8, 13, 4, 3, 0.32, 3],
    [-10, 13, 4, 3, 0.29, 3],
  ])
    drift(...a);
  function hall(x, y, z, k) {
    let h = group(env, x, y, z);
    h.scale.setScalar(k);
    h.rotation.y = -0.46;
    dressHall(h);
    box(h, wood, 0, 1.25, 0, 6, 2.5, 3.4);
    for (let i = -12; i <= 12; i++) box(h, 0x964630, i * 0.24, 1.22, 1.71, 0.21, 2.33, 0.08);
    for (const s of [-1, 1]) {
      const roof = box(h, night, 0, 3.3, 1.1 * s, 7.4, 0.39, 3.4);
      roof.rotation.x = s * 0.78;
      box(h, snow, 0, 3.54, 1.16 * s, 7.41, 0.32, 3.42).rotation.x = s * 0.78;
      rod(h, wood, [2.3 * s, 4.33, 0], [4.3 * s, 5.13, 0], 0.23, 0.12);
      rod(h, wood, [4.3 * s, 5.13, 0], [4.47 * s, 5.8, 0], 0.14, 0.03);
      for (let j = 0; j < 3; j++) {
        let u = s * (1.39 + j * 0.56);
        box(h, lit(0xffb341), u, 1.1, 1.79, 0.39, 0.82, 0.1);
        box(h, wood, u, 1.08, 1.86, 0.42, 0.055, 0.08);
      }
      box(h, wood, 1.05 * s, 1.15, 2, 0.25, 2.3, 0.5);
      rod(h, night, [1.59 * s, 1.94, 2.25], [-0.28 * s, 3.91, 2.25], 0.18);
      rod(h, snow, [1.62 * s, 2.1, 2.25], [-0.28 * s, 4.07, 2.25], 0.1);
    }
    box(h, wood, 0, 2, 2, 1.9, 2.16, 0.3);
    box(h, night, 0, 1.16, 2.15, 1.6, 2.35, 0.25);
    box(h, lit(0xff9635), 0, 1.08, 2.29, 1.1, 2.1, 0.05);
    box(h, wood, 0, 1.08, 2.32, 0.12, 2.1, 0.08);
    box(h, brass, 0, 2.7, 2.25, 0.49, 0.49, 0.12).rotation.z = PI / 4;
  }
  hall(13, 1.98, -13, 1.08);
  hall(-12, 2, -20, 1.13);
  hall(2, 1.8, 19, 0.86);
  function gate(x, z, rot) {
    for (const sign of [-1, 1])
      posts.push({ x: x + sign * 2.42 * cos(rot), z: z - sign * 2.42 * sin(rot), r: 0.86 });
    let g = group(env, x, 0, z);
    g.rotation.y = rot;
    carvings(g);
    for (let i = 0; i < 4; i++)
      box(g, i === 3 ? blueIce : slate, 0, 0.095 + i * 0.11, 0, 7.5 - i * 0.38, 0.17, 3.6 - i * 0.52);
    for (let s of [-1, 1]) {
      let q = s * 2.42;
      rod(g, night, [q, 0.36, 0], [q, 1.4, 0], 0.94, 0.65, 8);
      flow(
        g,
        0xe7cfa3,
        [
          [q, 1.15, 0, 0.67],
          [q * 0.98, 2.9, 0, 0.55],
          [q * 0.76, 4.22, 0, 0.39],
          [q * 0.37, 5.14, 0, 0.225],
          [0, 5.45, 0, 0.018],
        ],
        12,
        4,
      );
      for (let k = 0; k < 4; k++)
        rod(
          g,
          k % 2 ? night : brass,
          [q, 1.31 + k * 0.19, 0],
          [q, 1.41 + k * 0.19, 0],
          0.71 - k * 0.015,
          0.7 - k * 0.015,
          12,
        );
      rod(g, wood, [q * 0.81, 3.85, 0], [q * 1.8, 3.85, 0], 0.065);
      const banner = group(g, q * 1.43, 3.85, 0);
      banner.rotation.z = -0.13;
      box(banner, red, 0, -0.88, 0, 0.88, 1.78, 0.066);
      for (let j of [-1, 1]) {
        box(banner, brass, j * 0.36, -0.86, 0.046, 0.026, 1.73, 0.016);
        box(banner, snow, j * 0.115, -0.89, 0.047, 0.065, 0.61, 0.025).rotation.z = j * 0.49;
        box(banner, snow, j * 0.115, -0.56, 0.047, 0.065, 0.26, 0.025).rotation.z = -j * 0.89;
      }
      const b = new T.ConeGeometry(0.62, 0.61, 4);
      b.rotateZ(PI);
      mesh(banner, b, red, 0, -2, 0).scale.z = 0.07;
    }
    const gem = mesh(g, new T.OctahedronGeometry(0.72), night, 0, 5.39, 0);
    gem.scale.y = 1.52;
    const jewel = mesh(g, new T.OctahedronGeometry(0.48), lit(0x53e5ed), 0, 5.39, 0.33);
    jewel.scale.y = 1.53;
    box(g, snow, 0, 5.42, 0.81, 0.035, 0.77, 0.02);
  }
  for (const [x, z, rotation] of gates) gate(x, z, rotation);
  function rune(x, z, k, a) {
    posts.push({ x, z, r: 0.74 * k });
    const s = group(env, x, 0, z);
    s.rotation.y = a;
    s.scale.setScalar(k);
    monolith(s);
    rod(s, slate, [0, -0.2, 0], [0, 2.7, 0], 0.81, 0.57, 5).rotation.y = PI / 5;
    rock(s, snow, 0, 2.7, 0, 0.66, 0.22, 0.62);
    rock(s, snow, 0, 0.04, 0, 1, 0.23, 1);
    for (let j of [-1, 1]) {
      const i = group(s, 0, 1.5, 0.61);
      i.rotation.x = -0.088;
      rod(i, lit(0x98fff7), [0, 0.8, 0], [0.3 * j, 0.15, 0], 0.042);
      rod(i, lit(0xbaffed), [0, -0.46, 0], [0.3 * j, 0.15, 0], 0.042);
    }
  }
  rune(-6.55, -3.91, 1.19, 0.44);
  rune(5.98, -4.64, 0.92, -0.45);
  rune(7.91, 2.55, 0.86, -0.24);
  rune(-7.51, 4.53, 0.88, 0.61);
  // Batch static props by shared geometry + material, and combine the unique faces.
  function batch() {
    env.updateMatrixWorld();
    let bins = new Map(),
      rest = [];
    env.traverse((o) => {
      if (!o.isMesh) return;
      if (![unit, ico, boxGeo].includes(o.geometry)) {
        rest.push(o);
        return;
      }
      const k = o.geometry.id + ':' + o.material.id;
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(o);
    });
    env.clear();
    for (const arr of bins.values()) {
      let m = new T.InstancedMesh(arr[0].geometry, arr[0].material, arr.length);
      arr.forEach((o, i) => m.setMatrixAt(i, o.matrixWorld));
      m.castShadow = m.receiveShadow = true;
      env.add(m);
    }
    const bits = group(env);
    for (let o of rest) {
      let m = mesh(bits, o.geometry, o.material);
      m.applyMatrix4(o.matrixWorld);
    }
    bake(bits);
    bits.children.forEach((m) => (m.castShadow = true));
  }
  // The tide undercuts the shelves; break up the silhouette with packed snow,
  // platy blue shards and pockets of winter sedge.
  for (const { x, z, r: size } of banks) {
    const w = size * 0.92,
      d = w;
    for (let i = 0; i < 69; i++) {
      let a = (i * TAU) / 69,
        r = roll(0.78, 1.03),
        px = x + w * cos(a) * r,
        pz = z + d * sin(a) * r;
      if (Math.abs(px) < 4 && pz < -7) continue;
      const l = roll(0.21, 0.68),
        h = roll(0.1, 0.39);
      let b = rock(env, i % 5 === 0 ? 0x183b4b : 0x4b92a6, px, 0.018, pz, l, h, l * roll(0.48, 1.1));
      b.rotation.y = roll(0, PI);
      if (i % 4 !== 0) rock(env, snow, px, h * 0.81, pz, l * 0.95, 0.119, l * 0.68).rotation.y = b.rotation.y;
      else
        for (let k = 0; k < 3; k++) {
          const v = rock(
            env,
            k === 0 ? 0xb9eced : 0x6298ae,
            px + roll(-0.17, 0.17),
            0.045,
            pz,
            0.088,
            roll(0.236, 0.562),
            0.117,
          );
          v.rotation.set(roll(-0.6, 0.6), a, roll(-0.53, 0.53));
        }
      if (i % 6 === 0)
        for (let k = 0; k < 11; k++) {
          let xx = px + roll(-0.18, 0.18),
            zz = pz + roll(-0.19, 0.19);
          rod(
            env,
            k % 2 ? 0xad7640 : 0xd8ae70,
            [xx, 0.05, zz],
            [xx + roll(-0.123, 0.237), roll(0.36, 0.75), zz + roll(-0.13, 0.13)],
            0.028,
            0.003,
            4,
          );
        }
    }
  }
  // Low ice rim marks the edge of the playable basin between the shelves.
  for (const axis of [0, 1])
    for (const side of [-1, 1]) {
      const rim = group(env);
      rim.rotation.y = (axis * PI) / 2;
      const limit = axis ? bounds.x : bounds.z;
      const span = axis ? bounds.z : bounds.x;
      for (let i = -span; i <= span; i += 0.6) {
        const h = roll(0.35, 0.92);
        rock(rim, blueIce, i, 0.06, side * (limit + 0.39), 0.64, h, 0.51);
        rock(rim, snow, i, h + 0.014, side * (limit + 0.39), 0.53, 0.123, 0.465);
      }
    }
  for (let [id, m] of matCache) {
    if (!m.isMeshStandardMaterial) continue;
    const type =
      id === snow
        ? 1
        : [wood, 0x964630, 0x442e26].includes(id)
          ? 2
          : [0x2b7592, 0x34748b, 0x418aa6, 0x285e75, 0x43869b, blueIce].includes(id)
            ? 3
            : 0;
    if (id === brass) {
      m.metalness = 0.36;
      m.roughness = 0.34;
    }
    m.customProgramCacheKey = () => `rock${type}`;
    m.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec3 coast;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          `
      vec4 shorePos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
       shorePos=instanceMatrix*shorePos;
      #endif
      coast=(modelMatrix*shorePos).xyz;
      #include <project_vertex>`,
        );
      s.fragmentShader =
        `varying vec3 coast;
    float rnoise(vec2 v){vec3 p=fract(v.xyx*vec3(.1031,.103,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
    float land(vec2 u){
      vec2 t=fract(u);t=t*t*(3.-2.*t);vec2 p=floor(u);
      return mix(mix(rnoise(p),rnoise(p+vec2(1,0)),t.x),mix(rnoise(p+vec2(0,1)),rnoise(p+1.),t.x),t.y);
    }\n` +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `
      vec2 uvRock=coast.xy+coast.z*vec2(.47,.72);
      float n=land(uvRock*3.)*.46+land(uvRock*9.)*.28+land(uvRock*28.)*.18+land(uvRock*91.)*.08;
      float grain=land(uvRock*116.);
      diffuseColor.rgb*=.75+.49*n+.165*(grain-.5);
      ${type === 1 ? `diffuseColor.rgb*=mix(vec3(.64,.87,1.),vec3(1.,.993,.95),smoothstep(.24,.72,n));` : ''}
      ${type === 2 ? `diffuseColor.rgb*=.56+.71*land(vec2(uvRock.x*41.+n*2.,coast.y*1.7));` : ''}
      ${
        type === 3
          ? `float frost=land(uvRock*vec2(13.,.9)+n*.51);
      diffuseColor.rgb+=vec3(.063,.22,.27)*smoothstep(.58,.93,frost);
      diffuseColor.rgb*=.49+.64*smoothstep(0.,2.,coast.y+.36*n);
      diffuseColor.rgb+=vec3(.12,.23,.24)*(1.-smoothstep(.0,.043,abs(sin(coast.y*8.+coast.x*1.87+n*6.))))*n;`
          : ''
      }
    `,
        );
    };
  }
  const { positions, indices, ground } = terrain(drifts);
  const surface = new T.BufferGeometry();
  surface.setAttribute('position', new T.BufferAttribute(positions, 3));
  surface.setIndex(new T.BufferAttribute(indices, 1));
  surface.computeVertexNormals();
  const snowMaterial = matCache.get(snow);
  const powder = snowMaterial.clone();
  powder.onBeforeCompile = snowMaterial.onBeforeCompile;
  powder.customProgramCacheKey = snowMaterial.customProgramCacheKey;
  const snowfield = mesh(scene, surface, powder);
  batch();
  // Open a sightline through foreground scenery instead of snapping the
  // chase camera overhead whenever its boom crosses a trunk or gate.
  const focus = new T.Vector3();
  const materials = new Set();
  env.traverse((o) => {
    if (o.isMesh) materials.add(o.material);
  });
  for (const material of materials) {
    const compile = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => `sightline-${key}`;
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      shader.uniforms.focus = { value: focus };
      shader.vertexShader =
        'varying vec3 relative;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nrelative=mvPosition.xyz;',
        );
      shader.fragmentShader =
        'varying vec3 relative; uniform vec3 focus;\n' +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
        if(focus.z < -1. && relative.z > focus.z+.48){
          float along=relative.z/focus.z;
          float radial=distance(relative.xy,focus.xy*along);
          float fade=smoothstep(.48,1.12,relative.z-focus.z)*(1.-smoothstep(1.06,1.8,radial));
          if(fade>fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))) discard;
        }`,
        );
    };
  }
  const mirrorMap = new T.WebGLRenderTarget(384, 216, { type: T.HalfFloatType });
  const mirrorProjection = new T.Matrix4();
  const ice = new T.MeshPhongMaterial({ color: 0xa4dbef, shininess: 95, specular: 0x315361 });
  const ready = new T.TextureLoader().loadAsync(texUrl).then((sheet) => {
    sheet.anisotropy = min(8, engine.capabilities.getMaxAnisotropy());
    sheet.colorSpace = T.SRGBColorSpace;
    ice.map = sheet;
  });
  ice.onBeforeCompile = (s) => {
    s.uniforms.uMirror = { value: mirrorMap.texture };
    s.uniforms.uReflect = { value: mirrorProjection };
    s.vertexShader =
      'varying vec4 waterCoord;uniform mat4 uReflect;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `waterCoord=uReflect*modelMatrix*vec4(position,1.);
    #include <project_vertex>`,
      );
    s.fragmentShader =
      'varying vec4 waterCoord;uniform sampler2D uMirror;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    vec2 m=waterCoord.xy/waterCoord.w*.5+.5;
    float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
    float a=(.085+fresnel*.42)*mix(.54,1.,smoothstep(.08,.26,distance(vMapUv,vec2(.5))));
    vec2 u=vMapUv;
    m.y+=.00057*sin(u.y*2578.+u.x*751.)+.00045*cos(u.y*1389.);
    vec3 glint=texture2D(uMirror,m).rgb;
    glint=.52*glint+.24*texture2D(uMirror,m+vec2(.002,.003)).rgb+.24*texture2D(uMirror,m-vec2(.002,.003)).rgb;
    outgoingLight=mix(outgoingLight,glint*vec3(.8,.92,1.),a);    vec2 v=u*33.;
    vec2 frostUV=v*vec2(171.,326.);
    float streak=sin(v.y*391.+v.x*108.+sin(dot(v,vec2(12.,63.))));
    float sheen=pow(max(0.,streak),12.);
    outgoingLight+=vec3(.086,.156,.174)*sheen*.19;
    float dusting=fract(sin(dot(floor(frostUV),vec2(43.2,126.4)))*13718.67);
    outgoingLight+=smoothstep(.996,.999,dusting)*vec3(.27,.37,.43)*.14;
    float path=exp(-pow(abs(v.x-12.3+.41*(v.y-16.))*.57,2.));
    outgoingLight+=vec3(.265,.131,.055)*path*(.13+sheen*.17+.49*fresnel);

    #include <opaque_fragment>`,
      );
  };
  const floor = mesh(scene, new T.PlaneGeometry(33, 33), ice);
  floor.rotation.x = -PI / 2;
  floor.castShadow = false;
  const base = mesh(scene, new T.PlaneGeometry(110, 110), powder, 0, -0.055, 0);
  base.rotation.x = -PI / 2;
  base.castShadow = false;
  for (let [x, z] of [
    [-6.55, -3.91],
    [5.98, -4.64],
    [7.91, 2.55],
    [-7.51, 4.53],
  ])
    contact(stage, 4.8, 4, x, z, 0.48);
  // Small light sources in the scene carry the turquoise/gold palette.
  for (const [x, z, h, a] of [
    [-6.55, -3.91, 1.19, 0.44],
    [5.98, -4.64, 0.92, -0.45],
    [7.91, 2.55, 0.86, -0.24],
    [-7.51, 4.53, 0.88, 0.61],
  ]) {
    glow(stage, x + sin(a) * 0.75 * h, 1.62 * h, z + cos(a) * 0.75 * h, 1.44 * h, 0x37fff2, 0.32);
  }
  glow(stage, -2.4, 5.4, -9.19, 2.6, 0x5bfffb, 0.58);
  for (let [x, y, z, k] of [
    [13, 1.98, -13, 1.08],
    [-12, 2, -20, 1.13],
  ]) {
    for (let s of [-1, 0, 1]) {
      let a = s * 1.91 * k;
      glow(stage, x + 0.89 * a - 1.15, y + 1.14 * k, z + 0.44 * a + 2.55 * k, 3.49 * k, 0xff8421, 0.56);
    }
  }
  const haze = canvasTex((ctx) => {
    for (let i = 0; i < 464; i++) {
      const x = roll(16, 112),
        y = roll(32, 96),
        w = roll(6, 16);
      const f = ctx.createRadialGradient(x, y, 0, x, y, w);
      const sparkle = 0.077 * max(0, 1 - Math.hypot(x - 64, y - 64) / 47);
      f.addColorStop(0, `rgba(255,255,255,${sparkle})`);
      f.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = f;
      ctx.fillRect(0, 0, 128, 128);
    }
  });
  function mist(g, x, y, z, w, h, opacity, c) {
    let sp = new T.Sprite(
      new T.SpriteMaterial({ color: c, map: haze, depthWrite: false, opacity, transparent: true }),
    );
    sp.scale.set(w, h, 1);
    sp.position.set(x, y, z);
    g.add(sp);
  }
  for (let i = 0; i < 17; i++)
    mist(
      stage,
      roll(-14, 14),
      roll(0.24, 2.61),
      roll(-15, -9),
      roll(7, 14),
      roll(1.75, 4.72),
      0.255,
      0xd4f0ff,
    );

  return {
    trees,
    banks,
    ground,
    posts,
    floor,
    base,
    snowfield,
    focus,
    mirrorMap,
    mirrorProjection,
    sky,
    ready,
  };
}
