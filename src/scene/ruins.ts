import type Phaser from 'phaser';
import type { GameObject } from './gameObject';
import layout from './ruinsLayout.json';

export const island = [layout.coast.map(([x, y]) => ({ x, y }))];
export const ruinsObjects: GameObject[] = layout.objects.map(([x, y, width, height], i) => ({
  id: `ruin-${i}`,
  type: 'furniture',
  x,
  y,
  width,
  height,
  color: '#84698a',
}));

// The carved gateway is part of the level. Animate only the opening, in
// grayscale so both the rune and the pool can take their current link color.
export function paintRuins(scene: Phaser.Scene) {
  scene.add.image(0, 0, 'ruins-island').setScale(2).setOrigin(0).setDepth(-10);
  if (!scene.textures.exists('ruins-gate')) {
    const texture = scene.textures.createCanvas('ruins-gate', 48 * 16, 64)!;
    const ctx = texture.context;
    for (let frame = 0; frame < 16; frame++) {
      const offset = frame * 48;
      for (let y = -27; y <= 27; y++) {
        for (let x = -19; x <= 19; x++) {
          const r = Math.hypot(x / 19, y / 27);
          if (r > 1) continue;
          const wave = Math.sin(15 * r + 2 * Math.atan2(y, x) - (frame * Math.PI) / 8);
          ctx.fillStyle = r > 0.94 ? '#ffffff' : r > 0.84 ? '#cccccc' : wave > 0.65 ? '#808080' : '#373343';
          ctx.fillRect(offset + 24 + x, 31 + y, 1, 1);
        }
      }
      ctx.fillStyle = '#fff';
      for (let y = -10; y <= 10; y++) {
        const dx = Math.round((10 - Math.abs(y)) * 0.65);
        for (const side of [-1, 1]) ctx.fillRect(offset + 23 + side * dx, 31 + y, 3, 2);
      }
      texture.add(frame, 0, offset, 0, 48, 64);
    }
    texture.refresh();
  }
  const lights = scene.add.graphics().setDepth(-6);
  const fountains = [
    [-610, -695],
    [620, 685],
    [-1480, 355],
    [1450, -430],
  ];
  let last = -1;
  return (time: number) => {
    const tick = Math.floor(time / 100);
    if (tick === last) return;
    last = tick;
    lights.clear();
    const view = scene.cameras.main.worldView;
    for (const [dx, dy] of fountains) {
      const x = 2880 + dx,
        y = 1792 + dy;
      if (!view.contains(x, y)) continue;
      for (let j = 0; j < 6; j++) {
        const age = (tick + 7 * j) % 36;
        const u = x + Math.round(Math.sin(j * 4 + age * 0.15) * 25);
        lights.fillStyle(0x92fff8, 1 - age / 36).fillRect(u, y - 46 - age * 3, 5, 5);
      }
    }
    for (let i = 0; i < 180; i++) {
      const x = 820 + ((i * 937) % 4020) + Math.round(19 * Math.sin(i + tick * 0.11));
      const y = 550 + ((i * 547) % 2430) + Math.round(12 * Math.cos(i + tick * 0.12));
      if (view.contains(x, y))
        lights.fillStyle(0xfff59f, 0.55 + 0.45 * Math.sin(tick * 0.21 + i)).fillRect(x, y, 4, 4);
    }
  };
}
