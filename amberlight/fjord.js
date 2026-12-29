import {
  T,
  mergeGeometries,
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
import {
  arches,
  bridges,
  firs,
  props,
  paths,
  terrain,
  spread,
  elevation,
  deckHeight,
  firstRidge,
  bounds,
  tablelands,
  ledges,
  fences,
  edge,
  ridgeLine,
  noise,
  iceDistance,
  trailDistance,
  tableland,
  pickupSites,
  gates,
  iceBlocks,
  firstBlock,
  inField,
} from './terrain.js';
import { fort } from './layout.js';
import { glow, canvasTex } from './effects.js';
import texUrl from './art/basin.webp';
// A point on a rounded rectangle just outside the coast, for the backdrop.
const around = (a, out) => {
  const c = Math.cos(a),
    s = Math.sin(a);
  const k = Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(s), 4), -0.25);
  return [c * k * (bounds.x + out), s * k * (bounds.z + out)];
};
export function makeFjord(scene, engine) {
  const field = terrain();
  const { ground, positions, indices } = field;
  const env = group(scene),
    stage = group(scene);
  // Shared shapes drawn many times; the batch turns each into one instanced mesh.
  const column = new T.CylinderGeometry(1, 1, 1, 6);
  const tuft = mergeGeometries(
    [0, 1, 2, 3, 4, 5].map((i) => {
      const blade = new T.ConeGeometry(0.022, 0.3 + 0.07 * (i % 3), 3);
      blade.translate(0, 0.15, 0);
      blade.rotateZ(0.35 * Math.cos(i * 2.1));
      blade.rotateX(0.35 * Math.sin(i * 2.1));
      blade.translate(0.05 * Math.cos(i * 1.7), 0, 0.05 * Math.sin(i * 1.7));
      return blade;
    }),
  );
  const shrub = mergeGeometries(
    [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const a = i * 0.9,
        lean = 0.3 + 0.12 * (i % 3);
      const twig = new T.CylinderGeometry(0.008, 0.02, 0.42 + 0.06 * (i % 2), 4);
      twig.translate(0, 0.21, 0);
      twig.rotateZ(lean * Math.cos(a));
      twig.rotateX(lean * Math.sin(a));
      return twig;
    }),
  );
  const instanced = [unit, ico, boxGeo, column, tuft, shrub];
  const iceFall = new T.MeshStandardMaterial({
      color: 0xbff4ff,
      roughness: 0.15,
      metalness: 0.05,
      emissive: 0x15394a,
    }),
    snow = 0xf2fbf9,
    blueIce = 0x8ac8d5,
    slate = 0x1a445b,
    night = 0x102945,
    wood = 0x6b311f,
    red = 0xb32819,
    brass = 0xec9e38;
  const hemi = new T.HemisphereLight(0xc9e5ff, 0x739bb3, 1.22),
    sun = new T.DirectionalLight(0xffd198, 4.2);
  sun.position.set(-18, 18, -28.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // The sun sits up and to the north-west; cover the whole field from there.
  sun.position.multiplyScalar(2.6);
  const reach = Math.hypot(bounds.x, bounds.z) * 0.86;
  Object.assign(sun.shadow.camera, {
    left: -reach,
    right: reach,
    bottom: -reach * 0.72,
    top: reach * 0.72,
    near: 0.1,
    far: 260,
  });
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
  for (let j = 0; j < 56; j++) {
    const [x, z] = around((j * TAU) / 56, range(14, 34));
    peak(x, z, range(12, 28), range(10, 28));
  }
  let artSeed = 3953;
  function roll(a = 0, b = 1) {
    artSeed = (Math.imul(1664525, artSeed) + 1013904223) >>> 0;
    return a + ((b - a) * artSeed) / 4294967296;
  }
  function pine(p, x, y, z, h) {
    const root = group(p, x, y, z);
    root.scale.setScalar(h);
    root.rotation.y = rnd() * TAU;
    rod(root, 0x412c29, [0, 0, 0], [0, 1, 0], 0.033, 0.004, 7);
    const dark = choose([0x0c3741, 0x15454a, 0x0e2f3c]);
    const far = h < 2.5 || Math.hypot(x, z) > 14;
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
  for (let i = 0; i < 44; i++) {
    const [x, z] = around((i / 44) * TAU, range(5, 9));
    bank(x, z, range(5, 9), range(1.3, 5.7), 0);
  }
  function hall(x, y, z, k, yaw) {
    let h = group(env, x, y, z);
    h.scale.setScalar(k);
    h.scale.z = 0.3;
    h.rotation.y = yaw;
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
  function gate({ x, z, scale, yaw }) {
    const y = elevation(x, z) + 0.095;
    let g = group(env, x, y, z);
    g.rotation.y = yaw;
    g.scale.setScalar(scale);
    box(g, slate, 0, -0.12, 0, 7.48, 0.27, 3.58);
    glow(
      stage,
      x + Math.sin(yaw) * scale * 0.4,
      y + scale * 5.39,
      z + Math.cos(yaw) * 0.4 * scale,
      scale * 2.7,
      0x5bfffb,
      0.58,
    );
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
  arches.forEach(gate);
  function rune(x, z, k, a) {
    const s = group(env, x, ground({ x, z }) - 0.03, z);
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
  for (const p of props) {
    if (p.kind === 'pine') pine(env, p.x, ground(p) - 0.05, p.z, range(2.1, 3.8));
    if (p.kind === 'spire') rune(p.x, p.z, 0.49, Math.atan2(-p.x, -p.z));
    if (p.kind === 'hut') hut(p.x, ground(p) - 0.05, p.z, p.yaw ?? 0);
    if (p.kind === 'boulder') boulder(p.x, elevation(p.x, p.z) - 0.1, p.z, p.width / 2, p.yaw ?? 0);
    if (p.kind === 'stone') standing(p.x, elevation(p.x, p.z) - 0.1, p.z, p.yaw ?? 0);
    if (p.kind === 'hall') {
      const yaw = p.yaw ?? 0;
      hall(p.x, ground(p) - 0.045, p.z, p.width / 6, yaw);
      glow(stage, p.x + sin(yaw) * 0.74, ground(p) + 0.67, p.z + cos(yaw) * 0.74, 1.6, 0xff8421, 0.55);
    }
  }
  // High ground: snow-capped hexagonal basalt columns along every ridge cliff
  // and blue ice pillars along the glacier terraces, scree heaped on each
  // ramp's flanks, cairns on top, a runestone on the road and a frozen
  // waterfall down the first terrace.
  function escarpments() {
    // Faceted, so each column reads as a hexagonal prism.
    const basalt = [0x2e3b48, 0x354452, 0x2a3540, 0x3b4b58].map(
      (color) => new T.MeshStandardMaterial({ color, roughness: 0.88, flatShading: true }),
    );
    const glacier = [0x7fc4d8, 0x9fd8e6, 0x6bb3cb, 0xb5e4ee];
    const rubble = [0x4a5a66, 0x56656f, 0x3e4d59];
    cliffFaces();
    let gapTo = 0;
    for (const l of ledges) {
      const len = Math.hypot(l.bx - l.ax, l.bz - l.az);
      for (let u = 0; u < len; u += 0.5) {
        const x = l.ax + ((l.bx - l.ax) * u) / len,
          z = l.az + ((l.bz - l.az) * u) / len;
        const top = elevation(x - l.nx * 0.5, z - l.nz * 0.5),
          foot = elevation(x + l.nx * 0.9, z + l.nz * 0.9) - 0.3;
        // A ragged snow cornice along the lip.
        if (roll() < 0.8) {
          const k = roll(0.22, 0.5);
          rock(
            env,
            snow,
            x + l.nx * roll(0.02, 0.22),
            top + roll(-0.03, 0.04),
            z + l.nz * roll(0.02, 0.22),
            k,
            k * roll(0.2, 0.35),
            k * 0.9,
          );
        }
        if (l.ice && roll() < 0.5) {
          const cone = new T.ConeGeometry(roll(0.04, 0.09), roll(0.3, 0.9), 5);
          cone.rotateX(PI);
          mesh(env, cone, iceFall, x + l.nx * 0.28, top - 0.3, z + l.nz * 0.28);
        }
        // Columns stand proud of the basalt in clusters; blocks of ice fall
        // from the glacier fronts.
        if ((gapTo -= 0.5) > 0) continue;
        gapTo = roll(6, 13);
        // A tight cluster of hexagonal columns, packed like a honeycomb.
        const tx = (l.bx - l.ax) / len,
          tz = (l.bz - l.az) / len;
        const cells = [
          [0, 0.35],
          [0.56, 0.35],
          [-0.56, 0.35],
          [0.28, 0.83],
          [-0.28, 0.83],
          [0.84, 0.83],
          [-0.84, 0.83],
        ];
        const count = Math.floor(roll(3, 8));
        for (let c = 0; c < count; c++) {
          const [u, w] = l.ice ? [roll(-0.8, 0.8), roll(0.25, 0.7)] : cells[c];
          const cx = x + tx * u + l.nx * w,
            cz = z + tz * u + l.nz * w;
          if (l.ice) {
            const b = box(
              env,
              choose(glacier),
              cx + l.nx * roll(0.6, 1.4),
              foot + 0.4,
              cz + l.nz * roll(0.6, 1.4),
              roll(0.3, 0.6),
              roll(0.25, 0.5),
              roll(0.3, 0.55),
            );
            b.rotation.set(roll(-0.4, 0.4), roll(0, TAU), roll(-0.4, 0.4));
            continue;
          }
          const r = 0.31,
            head = foot + (top - foot) * roll(0.45, 1.04);
          const col = mesh(env, column, choose(basalt), cx, (foot + head) / 2, cz);
          col.scale.set(r, head - foot, r);
          col.rotation.y = Math.atan2(tx, tz);
          const cap = mesh(env, column, snow, cx, head + 0.03, cz);
          cap.scale.set(r * 1.04, 0.08, r * 1.04);
          cap.rotation.y = col.rotation.y;
        }
      }
    }
    // Crevasses across the glacier tops: dark slots with snow-bridged rims.
    for (const t of tablelands.filter((t) => t.icy)) {
      let made = 0;
      for (let i = 0; i < 60 && made < 7; i++) {
        const p = t.shape[Math.floor(roll(0, t.shape.length))];
        const x = p.x + roll(-12, 12),
          z = p.z + roll(-8, 8);
        if (tableland(x, z) !== t || edge(x, z).distance < 2 || iceDistance(x, z) > 0) continue;
        const y = elevation(x, z),
          a = roll(0, PI),
          len2 = roll(1.5, 4);
        const slot = box(env, 0x1d4b62, x, y + 0.01, z, 0.09, 0.02, len2);
        slot.rotation.y = a;
        for (const s of [-1, 1]) {
          const rim = box(
            env,
            0xdff6fb,
            x + Math.cos(a) * 0.09 * s,
            y + 0.02,
            z - Math.sin(a) * 0.09 * s,
            0.06,
            0.03,
            len2 * 0.9,
          );
          rim.rotation.y = a;
        }
        made++;
      }
    }
    for (const t of tablelands) {
      // Scree heaped over each ramp's flanks, thinning toward the foot.
      for (const r of t.ramps)
        for (const side of [-1, 1])
          for (let along = 0.05; along <= 1.02; along += 0.3 / r.len) {
            const across = side * (r.width / 2 + roll(0.1, 0.5 + 3 * along));
            const x = r.foot.x + r.ax * along * r.len + r.az * across,
              z = r.foot.z + r.az * along * r.len - r.ax * across;
            if (edge(x, z).distance < 0.3) continue;
            const size = roll(0.14, 0.3) * (0.5 + along);
            const y = elevation(x, z);
            rock(
              env,
              choose(t.icy ? [0x8fc9d9, 0x6aa9bf] : rubble),
              x,
              y + size * 0.2,
              z,
              size,
              size * 0.6,
              size,
            );
            if (roll() < 0.4) rock(env, snow, x, y + size * 0.55, z, size * 0.8, size * 0.25, size * 0.8);
          }
    }
    // Cairns along the road and on each terrace.
    ridgeLine.forEach((p, i) => {
      if (i % 2 === 1) cairn(p.x + roll(-1.5, 1.5), p.z + roll(-1.5, 1.5), elevation(p.x, p.z));
    });
    for (const t of tablelands.filter((t) => t.icy)) {
      const c = t.shape.reduce((s, p) => ({ x: s.x + p.x / t.shape.length, z: s.z + p.z / t.shape.length }), {
        x: 0,
        z: 0,
      });
      const x = clampTo(c.x),
        z = clampTo(c.z, bounds.z);
      if (edge(x, z).distance > 2) cairn(x, z, elevation(x, z));
    }
    rune(ridgeLine[3].x + 1.2, ridgeLine[3].z - 1.5, 0.42, 0.2);
    // A frozen waterfall down the first terrace's front.
    const first = ledges.filter((l) => l.ice).sort((a, b) => b.az - a.az)[0];
    if (first)
      for (let i = 0; i < 18; i++) {
        const u = 0.25 + (i / 17) * 0.5;
        const x = first.ax + (first.bx - first.ax) * u + first.nx * 0.25,
          z = first.az + (first.bz - first.az) * u + first.nz * 0.25;
        const len = (first.top - elevation(x + first.nx, z + first.nz)) * roll(0.55, 1);
        const cone = new T.ConeGeometry(roll(0.07, 0.15), len, 6);
        cone.rotateX(PI);
        mesh(env, cone, iceFall, x, first.top - len / 2, z);
      }
  }
  function clampTo(v, limit = bounds.x) {
    return Math.max(-limit + 6, Math.min(limit - 6, v));
  }
  // Varðhaug: a timber palisade on a stone footing, a gatehouse at each
  // opening and a tall watchtower in the yard.
  function fortress() {
    const logs = [0x5a3524, 0x6b3f2a, 0x4d2e20];
    for (const f of fences) {
      const len = Math.hypot(f.bx - f.ax, f.bz - f.az);
      const count = Math.ceil(len / 0.2);
      for (let k = 0; k < count; k++) {
        const x = f.ax + ((f.bx - f.ax) * (k + 0.5)) / count,
          z = f.az + ((f.bz - f.az) * (k + 0.5)) / count;
        const y = elevation(x, z);
        const h = roll(1.35, 1.6);
        rod(env, choose(logs), [x, y - 0.3, z], [x, y + h, z], 0.1, 0.1, 6);
        rod(env, choose(logs), [x, y + h, z], [x, y + h + 0.16, z], 0.1, 0.01, 6);
        if (roll() < 0.6) rock(env, snow, x, y + h + 0.05, z, 0.11, 0.05, 0.11);
        rock(env, choose([0x56656f, 0x4a5a66]), x, y + 0.05, z, 0.2, 0.16, 0.2);
      }
      // A walkway rail along the inside.
      const y0 = elevation(f.ax, f.az),
        y1 = elevation(f.bx, f.bz);
      rod(env, wood, [f.ax, y0 + 0.9, f.az], [f.bx, y1 + 0.9, f.bz], 0.05);
    }
    for (const g of fort.gates)
      for (const side of [-1, 1]) {
        const a = g + side * Math.asin(fort.gateWidth / 2 / fort.wall);
        const x = fort.x + Math.cos(a) * fort.wall,
          z = fort.z + Math.sin(a) * fort.wall;
        const y = elevation(x, z);
        const post = group(env, x, y, z);
        post.rotation.y = -a;
        box(post, 0x4d2e20, 0, 1.1, 0, 0.7, 2.6, 0.7);
        box(post, night, 0, 2.55, 0, 0.95, 0.35, 0.95);
        rock(post, snow, 0, 2.78, 0, 0.55, 0.14, 0.55);
        box(post, lit(0xffa526), 0, 1.9, 0.36, 0.14, 0.22, 0.05);
      }
    const y = elevation(fort.x, fort.z);
    const tower = group(env, fort.x, y, fort.z);
    rod(tower, 0x56656f, [0, -0.3, 0], [0, 0.9, 0], fort.tower, fort.tower * 0.96, 10);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      rod(tower, wood, [cos(a) * 1.6, 0.8, sin(a) * 1.6], [cos(a) * 1.2, 6.4, sin(a) * 1.2], 0.13);
    }
    rod(tower, 0x4d2e20, [0, 0.8, 0], [0, 5.9, 0], 1.25, 1.05, 8);
    rod(tower, wood, [0, 5.9, 0], [0, 6.5, 0], 1.75, 1.75, 8);
    rod(tower, night, [0, 6.5, 0], [0, 8.2, 0], 1.95, 0.05, 8);
    rod(tower, snow, [0, 6.62, 0], [0, 7.9, 0], 1.7, 0.1, 8);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + PI / 4;
      box(tower, lit(0xffb341), cos(a) * 1.06, 4.6, sin(a) * 1.06, 0.3, 0.5, 0.3);
    }
    glow(stage, fort.x, y + 6.2, fort.z, 3.4, 0xff9a3a, 0.5);
  }
  // Sculpted rock (or glacier ice) faces along every cliff: bulging, banded
  // basalt with columnar joints, or streaked blue ice, from foot to lip.
  function cliffFaces() {
    for (const ice of [false, true]) {
      const verts = [],
        colors = [],
        index = [];
      const rows = 7;
      for (const l of ledges) {
        if (l.ice !== ice) continue;
        const len = Math.hypot(l.bx - l.ax, l.bz - l.az);
        const n = Math.max(1, Math.ceil(len / 0.3));
        const tx = (l.bx - l.ax) / len,
          tz = (l.bz - l.az) / len;
        const flip = -tz * l.nx + tx * l.nz < 0;
        const start = verts.length / 3;
        for (let k = 0; k <= n; k++) {
          const x = l.ax + ((l.bx - l.ax) * k) / n,
            z = l.az + ((l.bz - l.az) * k) / n;
          // The foot is buried below the lowest ground in front of the face.
          const foot =
            Math.min(elevation(x + l.nx * 0.3, z + l.nz * 0.3), elevation(x + l.nx * 0.9, z + l.nz * 0.9)) -
            0.7;
          const top = elevation(x - l.nx * 0.5, z - l.nz * 0.5) + 0.03;
          for (let r = 0; r <= rows; r++) {
            const v = r / rows,
              y = foot + (top - foot) * v;
            const along = x * tx + z * tz;
            const bulge =
              0.2 + 0.26 * noise(x * 1.3 + y * 0.7, z * 1.3 - y * 0.9) + 0.1 * noise(x * 3.1, y * 2.7 + z);
            // Basalt splits into fluted columns; ice runs in melt grooves.
            const flute = ice
              ? 0.09 * Math.abs(Math.sin(along * 2.3 + noise(along, y) * 1.5))
              : 0.13 * Math.abs(Math.sin(along * 4.2));
            // Stand proud of the steep terrain slope behind, easing in at the lip.
            const out = (0.24 + bulge + flute) * (1 - 0.6 * v * v * v);
            verts.push(x + l.nx * out, y, z + l.nz * out);
            const grain = noise(x * 2.2 + z * 2.2, y * 1.6);
            if (ice) {
              // Deep blue at the foot, paler toward the lip.
              const k2 = 0.9 + 0.1 * grain;
              colors.push((0.3 + 0.4 * v) * k2, (0.58 + 0.3 * v) * k2, (0.74 + 0.22 * v) * k2);
            } else {
              // Vertical joints between columns and darker horizontal bands.
              const joint = Math.abs(Math.sin(along * 4.2)) < 0.14 ? 0.62 : 1;
              const band = 0.88 + 0.14 * Math.sin(y * 3.1 + grain * 2);
              const k2 = (0.12 + 0.035 * grain) * joint * band;
              colors.push(k2, k2 * 1.1, k2 * 1.27);
            }
          }
        }
        for (let k = 0; k < n; k++)
          for (let r = 0; r < rows; r++) {
            const a = start + k * (rows + 1) + r,
              b = a + rows + 1;
            if (flip) index.push(a, a + 1, b, a + 1, b + 1, b);
            else index.push(a, b, a + 1, a + 1, b, b + 1);
          }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      geo.setIndex(index);
      geo.computeVertexNormals();
      const face = new T.Mesh(
        geo,
        new T.MeshStandardMaterial({
          vertexColors: true,
          flatShading: true,
          roughness: ice ? 0.35 : 0.92,
          metalness: 0,
          side: T.DoubleSide,
        }),
      );
      face.castShadow = face.receiveShadow = true;
      scene.add(face);
    }
  }
  // A fishing or drying hut: log walls, a steep snow-laden roof, a lit window.
  function hut(x, y, z, yaw) {
    const h = group(env, x, y, z);
    h.rotation.y = yaw;
    box(h, 0x5a3524, 0, 0.5, 0, 1.9, 1.05, 1.35);
    for (let i = 0; i < 6; i++) box(h, 0x6b3f2a, 0, 0.12 + i * 0.18, 0.69, 1.95, 0.08, 0.04);
    for (const s of [-1, 1]) {
      box(h, night, 0, 1.33, 0.37 * s, 2.3, 0.12, 0.98).rotation.x = s * 0.72;
      box(h, snow, 0, 1.43, 0.4 * s, 2.32, 0.1, 0.95).rotation.x = s * 0.72;
    }
    box(h, 0x3a2418, -0.35, 0.42, 0.7, 0.45, 0.8, 0.05);
    box(h, lit(0xffb341), 0.45, 0.66, 0.7, 0.3, 0.24, 0.03);
    for (let i = 0; i < 5; i++)
      rod(h, 0x6b3f2a, [1.05, 0.1 + i * 0.09, -0.5], [1.05, 0.1 + i * 0.09, 0.4], 0.05);
    rock(h, snow, 1.05, 0.55, -0.05, 0.12, 0.05, 0.5);
  }
  function boulder(x, y, z, r, yaw) {
    const g = group(env, x, y, z);
    g.rotation.y = yaw;
    rock(g, choose([0x56656f, 0x4a5a66, 0x5d6b74]), 0, r * 0.45, 0, r * 1.15, r * 0.9, r);
    rock(g, choose([0x4a5a66, 0x3e4d59]), r * 0.75, r * 0.25, r * 0.3, r * 0.55, r * 0.45, r * 0.5);
    rock(g, snow, 0, r * 1.05, 0, r * 0.85, r * 0.22, r * 0.75);
  }
  function standing(x, y, z, yaw) {
    const g = group(env, x, y, z);
    g.rotation.y = yaw;
    rock(g, 0x5d6b74, 0, 0.7, 0, 0.36, 1.05, 0.24);
    rock(g, snow, 0, 1.62, 0, 0.26, 0.12, 0.18);
    box(g, lit(0x98fff7), 0, 0.9, 0.2, 0.05, 0.5, 0.02);
  }
  // Fine detail over the open ground: dry grass through the snow, bare
  // shrubs, loose stones and scree on the steeper slopes. None of it blocks.
  function scatter() {
    const grass = [0xb59a62, 0x9c8455, 0xc9ad74],
      stones = [0x56656f, 0x4a5a66, 0x6a7782];
    const avoid = [...pickupSites, ...gates];
    for (let gx = -bounds.x + 1; gx < bounds.x; gx += 1.6)
      for (let gz = -bounds.z + 1; gz < bounds.z; gz += 1.6) {
        const x = gx + roll(-0.7, 0.7),
          z = gz + roll(-0.7, 0.7);
        if (edge(x, z).distance < 0.6 || iceDistance(x, z) < 0.4 || trailDistance(x, z) < 0.5) continue;
        if (inField(x, z) < 1.05) continue;
        if (avoid.some((p) => Math.hypot(p.x - x, p.z - z) < 1.5)) continue;
        const top = tableland(x, z);
        if (top?.icy) continue;
        const y = elevation(x, z);
        const slope = Math.hypot(elevation(x + 0.4, z) - y, elevation(x, z + 0.4) - y) / 0.4;
        if (slope > 1.6) continue;
        const r = roll();
        if (slope > 0.45) {
          if (r < 0.7 && noise(x / 7, z / 7) > 0.2)
            for (let i = 0; i < 3; i++) {
              const k = roll(0.08, 0.22);
              const sx = x + roll(-0.6, 0.6),
                sz = z + roll(-0.6, 0.6);
              rock(env, choose(stones), sx, elevation(sx, sz) + k * 0.3, sz, k, k * 0.6, k);
            }
          continue;
        }
        if (r < 0.32) {
          const count = Math.floor(roll(2, 6));
          for (let i = 0; i < count; i++) {
            const tx = x + roll(-0.7, 0.7),
              tz = z + roll(-0.7, 0.7);
            const blade = mesh(env, tuft, choose(grass), tx, elevation(tx, tz) + 0.08, tz);
            blade.scale.setScalar(roll(0.7, 1.3));
            blade.rotation.y = roll(0, TAU);
          }
        } else if (r < 0.42) {
          const b = mesh(env, shrub, 0x4a3426, x, y + 0.05, z);
          b.scale.setScalar(roll(0.8, 1.6));
          b.rotation.y = roll(0, TAU);
          if (roll() < 0.5) rock(env, snow, x, y + 0.12, z, 0.25, 0.08, 0.22);
        } else if (r < 0.5) {
          const k = roll(0.1, 0.28);
          rock(env, choose(stones), x, y + k * 0.25, z, k, k * 0.7, k * 0.9);
          rock(env, snow, x, y + k * 0.75, z, k * 0.8, k * 0.25, k * 0.7);
        }
      }
  }
  // Isklyfta: each block of glacier ice is a wall that rises from the crevice
  // floor, deep blue at the foot and pale at a ragged top, banded with old
  // snow layers, grooved by melt, with a snow cap, cornice and icicles.
  function iceField() {
    const verts = [],
      colors = [],
      index = [];
    const rows = 8;
    for (const { shape, top } of iceBlocks) {
      let area = 0;
      shape.forEach((a, k) => {
        const b = shape[(k + 1) % shape.length];
        area += a.x * b.z - b.x * a.z;
      });
      const turn = Math.sign(area);
      // Resample the outline evenly.
      const ring = [];
      shape.forEach((a, k) => {
        const b = shape[(k + 1) % shape.length];
        const l = Math.hypot(b.x - a.x, b.z - a.z),
          n = Math.max(1, Math.ceil(l / 0.35));
        for (let t = 0; t < n; t++) {
          // Inward normal: the visible wall stays behind the collision line.
          ring.push({
            x: a.x + ((b.x - a.x) * t) / n,
            z: a.z + ((b.z - a.z) * t) / n,
            ix: (-(b.z - a.z) / l) * turn,
            iz: ((b.x - a.x) / l) * turn,
          });
        }
      });
      const start = verts.length / 3;
      let along = 0;
      const crown = [];
      ring.forEach((p, k) => {
        if (k) along += Math.hypot(p.x - ring[k - 1].x, p.z - ring[k - 1].z);
        const floor = elevation(p.x - p.ix * 0.4, p.z - p.iz * 0.4) - 0.6;
        const head =
          floor + 0.6 + top + 0.3 * noise(p.x * 0.9, p.z * 0.9) + 0.14 * noise(p.x * 2.6 + 4, p.z * 2.6);
        crown.push(head);
        for (let r = 0; r <= rows; r++) {
          const v = r / rows,
            y = floor + (head - floor) * v;
          const groove = 0.09 * Math.abs(Math.sin(along * 2.4 + noise(along, y) * 1.4));
          const bulge = 0.05 + 0.16 * (0.5 + 0.5 * noise(p.x * 1.2 + y * 0.8, p.z * 1.2 - y));
          const inset = bulge + groove + 0.18 * v * v;
          verts.push(p.x + p.ix * inset, y, p.z + p.iz * inset);
          const band = 0.9 + 0.1 * Math.sin(y * 4.3 + noise(p.x, p.z) * 2);
          const k2 = band * (0.92 + 0.08 * noise(p.x * 3, y * 2));
          colors.push((0.16 + 0.56 * v) * k2, (0.46 + 0.44 * v) * k2, (0.7 + 0.3 * v) * k2);
        }
      });
      for (let k = 0; k < ring.length; k++) {
        const k1 = (k + 1) % ring.length;
        for (let r = 0; r < rows; r++) {
          const a = start + k * (rows + 1) + r,
            b = start + k1 * (rows + 1) + r;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      // Snow cap over the top, a little below the highest crowns.
      const cap = crown.reduce((s, y) => s + y, 0) / crown.length;
      const outline = new T.Shape(ring.map((p) => new T.Vector2(p.x + p.ix * 0.3, -(p.z + p.iz * 0.3))));
      const geo = new T.ShapeGeometry(outline);
      geo.rotateX(-PI / 2);
      mesh(env, geo, snow, 0, cap, 0);
      ring.forEach((p, k) => {
        if (k % 2) return;
        const y = Math.max(cap, crown[k]);
        if (roll() < 0.6)
          rock(
            env,
            snow,
            p.x + p.ix * 0.3,
            y - 0.02,
            p.z + p.iz * 0.3,
            roll(0.2, 0.36),
            roll(0.05, 0.09),
            roll(0.2, 0.32),
          );
        if (roll() < 0.35) {
          const len = roll(0.25, 0.8);
          const cone = new T.ConeGeometry(roll(0.03, 0.07), len, 5);
          cone.rotateX(PI);
          mesh(env, cone, iceFall, p.x + p.ix * 0.2, crown[k] - len / 2, p.z + p.iz * 0.2);
        }
      });
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    mesh(
      env,
      geo,
      new T.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.3,
        metalness: 0.04,
        side: T.DoubleSide,
      }),
    );
  }
  function cairn(x, z, y) {
    let h = y;
    for (let i = 0; i < 5; i++) {
      const r = 0.24 - i * 0.04;
      rock(env, choose([0x4a5a66, 0x5d6b74, 0x3f4e5a]), x + roll(-0.03, 0.03), h + r * 0.5, z, r, r * 0.6, r);
      h += r * 0.9;
    }
    rock(env, snow, x, h + 0.02, z, 0.08, 0.05, 0.08);
  }
  // Batch static props by shared geometry + material, and combine the unique faces.
  function batch() {
    env.updateMatrixWorld();
    let bins = new Map(),
      rest = [];
    env.traverse((o) => {
      if (!o.isMesh) return;
      if (!instanced.includes(o.geometry)) {
        rest.push(o);
        return;
      }
      const k = o.geometry.id + ':' + o.material.id;
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(o);
    });
    // Detach every child at once; removing thousands one by one is quadratic.
    for (const child of env.children) child.parent = null;
    env.children.length = 0;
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
  const outline = (path) => path.map((p) => new T.Vector2(p.x, -p.z));
  const plate = new T.Shape(outline(paths[0]));
  for (const path of paths.slice(1, firstRidge)) plate.holes.push(new T.Path(outline(path)));
  const shelf = (shape, base, height, color, lift = false) => {
    const geo = new T.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    geo.rotateX(-PI / 2);
    if (lift) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y > 0.001 || base > 0) pos.setY(i, y + elevation(pos.getX(i), pos.getZ(i)));
      }
      geo.computeVertexNormals();
    }
    mesh(env, geo, color, 0, base, 0);
  };
  shelf(plate, -0.86, 0.77, 0x34748b);
  for (const [i, path] of paths.entries()) {
    if (i >= firstBlock) continue;
    const ridge = i >= firstRidge;
    if (ridge) {
      const shape = new T.Shape(outline(path));
      shelf(shape, -0.45, 1.51, 0x34748b, true);
      shelf(shape, 1.06, 0.16, snow, true);
    }
    for (let j = 0; j < path.length; j++) {
      const a = path[j],
        b = path[(j + 1) % path.length];
      const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.37);
      for (let k = 0; k < count; k++) {
        const x = a.x + ((b.x - a.x) * k) / count,
          z = a.z + ((b.z - a.z) * k) / count;
        if (
          !ridge &&
          bridges.some((b) => Math.abs(x - b.x) < b.width / 2 + 0.1 && Math.abs(z - b.z) < b.depth / 2 + 0.1)
        )
          continue;
        if (!ridge) {
          // Open water: a loose shore of half-sunk stones and floes of shore ice.
          const n = edge(x, z);
          if (roll() < 0.3) {
            const k = roll(0.14, 0.5);
            const sx = x + n.nx * roll(-0.4, 0.3),
              sz = z + n.nz * roll(-0.4, 0.3);
            rock(
              env,
              choose([0x4a5a66, 0x56656f, 0x3e4d59, 0x5d6b74]),
              sx,
              -0.5 + k * 0.4,
              sz,
              k,
              k * 0.8,
              k * 0.9,
            );
            if (roll() < 0.5) rock(env, snow, sx, -0.5 + k * 1.05, sz, k * 0.8, k * 0.22, k * 0.7);
          }
          if (roll() < 0.18) {
            const k = roll(0.3, 0.9);
            rock(
              env,
              choose([0xcfeef7, 0xb8e2ee]),
              x - n.nx * roll(0.4, 1.8),
              -0.5,
              z - n.nz * roll(0.4, 1.8),
              k,
              0.03,
              k * 0.8,
            );
          }
          continue;
        }
        const top = elevation(x, z) + (ridge ? roll(0.97, 1.24) : roll(0.04, 0.19));
        const radius = roll(0.16, 0.28);
        rock(
          env,
          choose([blueIce, 0x418aa6, 0x43869b]),
          x,
          top / 2 - 0.21,
          z,
          radius,
          top / 2 + 0.37,
          radius,
        );
        rock(env, snow, x, top + 0.04, z, radius * 1.09, 0.13, radius);
        if (ridge && k === 0) rod(env, 0x97e8fa, [x, top - 0.51, z], [x, top, z], 0.008, 0.08, 5);
      }
    }
  }
  for (const p of firs) pine(env, p.x, elevation(p.x, p.z) + 0.98, p.z, roll(1.65, 3.15));
  // Bridges in the Fjord's carved style: alternating planks on dark beams,
  // brass inlay on the raised spans, and stout snow-capped posts.
  for (const b of bridges) {
    const deck = group(env, b.x, 0, b.z);
    const span = max(b.width, b.depth),
      width = min(b.width, b.depth);
    if (b.width > b.depth) deck.rotation.y = PI / 2;
    const count = Math.ceil(span / 0.23);
    for (let i = 0; i < count; i++) {
      const z = span * ((i + 0.5) / count - 0.5),
        dz = span / count;
      const y = deckHeight(b, z);
      const tilt = Math.atan2(deckHeight(b, z - dz / 2) - deckHeight(b, z + dz / 2), dz);
      box(deck, i % 3 ? wood : 0x964630, 0, y - 0.07, z, width, 0.14, dz - 0.004).rotation.x = tilt;
      if ((b.high || b.level) && i % 4 === 1) {
        for (const side of [-1, 1]) {
          box(deck, brass, side * (width / 2 - 0.19), y + 0.007, z, 0.26, 0.016, dz).rotation.x = tilt;
        }
      }
      for (const sign of [-1, 1])
        box(deck, night, sign * (width / 2 - 0.08), y - 0.24, z, 0.14, 0.27, dz + 0.025).rotation.x = tilt;
    }
    // A post at each end and every four units between, standing in the water.
    const gaps = Math.max(2, Math.round(span / 4));
    for (const sign of [-1, 1]) {
      for (let j = 0; j <= gaps; j++) {
        const x = sign * (width / 2 + 0.05),
          z = span * (j / gaps - 0.5) * 0.92;
        const top = deckHeight(b, z) + 0.33;
        rod(deck, wood, [x, -0.8, z], [x, top, z], 0.095, 0.082, 7);
        rock(deck, snow, x, top, z, 0.106, 0.07, 0.106);
        rod(deck, brass, [x, top - 0.2, z], [x, top - 0.14, z], 0.098);
      }
    }
  }
  // Longboats moored beyond the eastern shore.
  for (const [x, z, rot] of [
    [bounds.x + 4, 10, -0.43],
    [bounds.x + 6, -3, 0.25],
  ]) {
    const ship = group(env, x, -0.51, z);
    ship.rotation.y = rot;
    flow(
      ship,
      wood,
      [
        [0, 1.3, -3, 0.05],
        [0, 0.32, -2.4, 0.35],
        [0, 0.08, 0, 0.84],
        [0, 0.32, 2.4, 0.35],
        [0, 1.3, 3, 0.05],
      ],
      10,
      5,
      0.72,
    );
    rod(ship, wood, [0, 0, 0], [0, 4.6, 0], 0.1, 0.06);
    rod(ship, wood, [0, 4.2, -1.82], [0, 4.2, 1.82], 0.054);
    for (let i = -4; i <= 4; i++) box(ship, i % 2 ? red : 0xf1d5a3, 0, 2.95, i * 0.36, 0.07, 2.45, 0.36);
    for (let i = -3; i <= 3; i++)
      rod(ship, i % 2 ? red : brass, [-0.52, 0.47, i * 0.5], [-0.63, 0.47, i * 0.5], 0.23, 0.23, 10);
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
          `#include <color_fragment>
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
  const surface = new T.BufferGeometry();
  surface.setAttribute('position', new T.BufferAttribute(positions, 3));
  surface.setIndex(new T.BufferAttribute(indices, 1));
  surface.computeVertexNormals();
  const snowMaterial = matCache.get(snow);
  const powder = snowMaterial.clone();
  powder.onBeforeCompile = snowMaterial.onBeforeCompile;
  powder.customProgramCacheKey = snowMaterial.customProgramCacheKey;
  surface.setAttribute('color', new T.BufferAttribute(field.colors, 3));
  powder.vertexColors = true;
  const snowfield = mesh(scene, surface, powder);
  escarpments();
  fortress();
  iceField();
  scatter();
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
    sheet.wrapS = sheet.wrapT = T.MirroredRepeatWrapping;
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
  const sheetGeo = new T.BufferGeometry();
  const bed = field.bed;
  const uv = new Float32Array((bed.length / 3) * 2);
  for (let i = 0; i < bed.length / 3; i++) {
    uv[i * 2] = 0.5 + bed[i * 3] / (28 * spread);
    uv[i * 2 + 1] = 0.5 - bed[i * 3 + 2] / (28 * spread);
  }
  sheetGeo.setAttribute('position', new T.BufferAttribute(bed, 3));
  sheetGeo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  sheetGeo.setIndex(surface.index);
  sheetGeo.computeVertexNormals();
  const floor = mesh(scene, sheetGeo, ice);
  floor.castShadow = false;
  const base = mesh(
    scene,
    new T.PlaneGeometry(2 * bounds.x + 120, 2 * bounds.z + 120),
    new T.MeshPhongMaterial({ color: 0x164966, shininess: 63, specular: 0x4e889e }),
    0,
    -0.51,
    0,
  );
  base.rotation.x = -PI / 2;
  base.castShadow = false;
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
  for (let i = 0; i < 30; i++)
    mist(
      stage,
      roll(-bounds.x, bounds.x) * 0.5,
      roll(0.24, 2.61),
      roll(-bounds.z, bounds.z) * 0.5,
      roll(7, 14),
      roll(1.75, 4.72),
      0.255,
      0xd4f0ff,
    );

  return {
    ...field,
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
