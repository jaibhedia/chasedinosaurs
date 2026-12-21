import type Phaser from 'phaser';
import type { GameObject } from './gameObject';
import layout from './ruinsLayout.json';

export const island = layout.paths.map((path) => path.map(([x, y]) => ({ x, y })));
export const ruinsObjects: GameObject[] = layout.objects.map(([kind, x, y, width, height], i) => ({
  id: `${kind}-${i}`,
  type: 'furniture',
  x: Number(x),
  y: Number(y),
  width: Number(width),
  height: Number(height),
  color: '#84698a',
}));

// A recessed passage behind the masonry, with three receding vaults,
// moving wisps and light spilling along the steps. Tint follows the exit.
function passage(scene: Phaser.Scene) {
  if (scene.textures.exists('ruins-gate')) return;
  const texture = scene.textures.createCanvas('ruins-gate', 80 * 16, 112)!;
  const ctx = texture.context;
  for (let f = 0; f < 16; f++) {
    ctx.save();
    ctx.translate(f * 80, 0);
    for (let j = 0; j < 3; j++) {
      const left = 6 + j * 8,
        top = 12 + j * 13;
      for (let k = 0; k < 4; k++) {
        const pad = left + k * 7;
        if (pad >= 40) break;
        const y = top + (3 - k) * 7;
        ctx.fillStyle = j === 0 ? '#fafaff' : '#9291ba';
        ctx.fillRect(pad, y, 80 - pad * 2, 96 - y);
        ctx.fillStyle = ['#28263e', '#43405f', '#777591'][j];
        ctx.fillRect(pad + 2, y + 2, 76 - pad * 2, 95 - y);
      }
    }
    for (let j = 0; j < 6; j++) {
      ctx.fillStyle = (j + Math.floor(f / 4)) % 4 === 0 ? '#ffffff' : '#aaaaca';
      ctx.fillRect(20 - j * 3, 83 + j * 4, 40 + j * 6, 2);
    }
    ctx.fillStyle = '#fff';
    for (let j = 0; j < 16; j++) ctx.fillRect(14 + ((j * 17) % 53), 84 - ((j * 9 + f * 2) % 32), 2, 2);
    ctx.restore();
    texture.add(f, 0, f * 80, 0, 80, 112);
  }
  texture.refresh();
}

export function paintRuins(scene: Phaser.Scene, players: () => { x: number; y: number }[]) {
  scene.add.image(0, 0, 'ruins-island').setScale(2).setOrigin(0).setDepth(-10);
  passage(scene);
  const texture = scene.textures.get('ruins-overhang');
  const pieces = layout.pieces.map(([u, v, w, h, x, y, depth], i) => {
    const key = `ruin-${i}`;
    if (!texture.has(key)) texture.add(key, 0, u, v, w, h);
    const sprite = scene.add.image(x, y, texture, key).setOrigin(0).setScale(2).setDepth(depth);
    return { sprite, x, y, depth, right: x + 2 * w };
  });
  const lights = scene.add.graphics().setDepth(-6);
  const spirits = scene.add.graphics().setDepth(4500);
  const water: [number, number][] = [];
  for (let i = 0; i < 1800; i++) {
    const x = (i * 941) % 5760,
      y = (i * 673) % 3584;
    let inside = false;
    for (const path of island)
      path.forEach((p, j) => {
        const q = path[(j + 1) % path.length];
        if (p.x > x && p.y > y !== q.y > y) inside = !inside;
      });
    if (!inside) water.push([x, y]);
  }
  let last = -1;
  return (time: number) => {
    const tick = Math.floor(time / 80);
    if (tick === last) return;
    last = tick;
    const view = scene.cameras.main.worldView;
    const runners = players();
    for (const { sprite, x, y, right, depth } of pieces) {
      if (right < view.left || x > view.right || depth < view.top - 80 || y > view.bottom) continue;
      const behind = runners.some((p) => p.y < depth && p.y > y - 24 && p.x > x - 16 && p.x < right + 16);
      sprite.setAlpha(behind ? 0.42 : 1);
    }
    lights.clear();
    spirits.clear();
    for (const [x, y] of water) {
      if (!view.contains(x, y)) continue;
      const phase = (tick + x) % 32;
      lights.fillStyle(0x91f7fd, 0.45 * Math.sin((phase * Math.PI) / 32)).fillRect(x + phase - 16, y, 16, 3);
    }
    for (const [x, y] of layout.lights) {
      if (!view.contains(x, y)) continue;
      for (let j = 0; j < 8; j++) {
        const age = (tick + 7 * j) % 36;
        const u = x + Math.round(Math.sin(j * 4 + age * 0.15) * 25);
        spirits.fillStyle(0x92fff8, 1 - age / 36).fillRect(u, y - 46 - age * 3, 5, 5);
      }
    }
  };
}
