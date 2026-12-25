import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (...args) => new T.Vector3(...args),
  clr = (c) => new T.Color(c);
let seed = 457;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const range = (a, b) => a + (b - a) * rnd(),
  choose = (a) => a[Math.floor(rnd() * a.length)];
const { PI, sin, cos, sqrt, abs, max, min } = Math,
  TAU = 2 * PI;
const group = (p, x = 0, y = 0, z = 0) => {
  const g = new T.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
};
const matCache = new Map();
function mat(c) {
  if (c.isMaterial) return c;
  if (!matCache.has(c)) matCache.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  return matCache.get(c);
}
function shine(c, rough = 0.38, metal = 0.04) {
  return new T.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
}
const lit = (c) => new T.MeshBasicMaterial({ color: c });
const mesh = (p, geo, c, x = 0, y = 0, z = 0) => {
  let m = new T.Mesh(geo, mat(c));
  p.add(m);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
};
const unit = new T.SphereGeometry(1, 12, 9),
  boxGeo = new T.BoxGeometry(),
  ico = new T.IcosahedronGeometry(1, 0);
const shape = (p, geo, c, x, y, z, a, b, d) => {
  const m = mesh(p, geo, c, x, y, z);
  m.scale.set(a, b, d);
  return m;
};
const ball = (p, c, ...args) => shape(p, unit, c, ...args);
const box = (p, c, ...args) => shape(p, boxGeo, c, ...args);
const rock = (p, c, ...args) => shape(p, ico, c, ...args);
function rod(p, c, a, b, r, s = r, n = 10) {
  let v = V(...a),
    w = V(...b),
    d = w.clone().sub(v);
  const m = mesh(p, new T.CylinderGeometry(s, r, d.length(), n), c, ...v.lerp(w, 0.5).toArray());
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return m;
}
// Variable-radius elliptical sweeps. Tube ring axes follow the spine.
function flow(p, c, points, n = 16, steps = 4, wide = 1) {
  let path = new T.CatmullRomCurve3(
    points.map((a) => V(...a.slice(0, 3))),
    false,
    'catmullrom',
    0.42,
  );
  let radius = new T.CatmullRomCurve3(
    points.map((a) => V(a[3], a[4] ?? a[3], 0)),
    false,
    'catmullrom',
    0.38,
  );
  const ct = (points.length - 1) * steps,
    verts = [],
    inds = [];
  let u = abs(path.getTangent(0).x) > 0.9 ? V(0, 0, 1) : V(1, 0, 0);
  for (let j = 0; j <= ct; j++) {
    const t = j / ct,
      mid = path.getPoint(t),
      axis = path.getTangent(t),
      r = radius.getPoint(t);
    const v = axis.clone().cross(u).normalize();
    u = v.clone().cross(axis).normalize();
    for (let i = 0; i < n; i++) {
      let a = (i * TAU) / n,
        b = j * n + i,
        k = j * n + ((i + 1) % n);
      verts.push(
        ...mid
          .clone()
          .addScaledVector(u, cos(a) * max(0.0001, r.x) * wide)
          .addScaledVector(v, sin(a) * max(0.0001, r.y))
          .toArray(),
      );
      if (j) inds.push(b - n, k - n, b, b, k - n, k);
    }
  }
  let geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geom.setIndex(inds);
  geom.computeVertexNormals();
  return mesh(p, geom, c);
}
function bake(g) {
  g.updateWorldMatrix(true, true);
  const inverse = g.matrixWorld.clone().invert(),
    batches = new Map();
  g.traverse((o) => {
    if (!o.isMesh) return;
    const a = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    a.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
    a.deleteAttribute('uv');
    if (!batches.has(o.material)) batches.set(o.material, []);
    batches.get(o.material).push(a);
  });
  g.clear();
  batches.forEach((a, c) => mesh(g, mergeGeometries(a), c));
}

export {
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
  abs,
  max,
  min,
  TAU,
  group,
  matCache,
  mat,
  shine,
  lit,
  mesh,
  unit,
  boxGeo,
  ico,
  ball,
  box,
  rock,
  rod,
  flow,
  bake,
};
