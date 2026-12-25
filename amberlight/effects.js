import { T, PI, mesh } from './shapes.js';
function canvasTex(paint) {
  let ca = document.createElement('canvas');
  ca.width = ca.height = 128;
  paint(ca.getContext('2d'));
  const t = new T.CanvasTexture(ca);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
const blur = canvasTex((ctx) => {
  let g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let [v, a] of [
    [0, 1],
    [0.3, 0.79],
    [0.62, 0.22],
    [1, 0],
  ])
    g.addColorStop(v, `rgba(255,255,255,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
});
function glow(p, x, y, z, w, c, a) {
  const sp = new T.Sprite(
    new T.SpriteMaterial({
      map: blur,
      color: c,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      opacity: a,
    }),
  );
  sp.scale.set(w, w, 1);
  sp.position.set(x, y, z);
  p.add(sp);
  return sp;
}
function contact(p, w, h, x = 0, z = 0, a = 0.58) {
  const m = mesh(
    p,
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map: blur, color: 0x061b28, transparent: true, opacity: a, depthWrite: false }),
    x,
    0.018,
    z,
  );
  m.rotation.x = -PI / 2;
  m.castShadow = false;
  return m;
}

export { blur, contact, glow, canvasTex };
