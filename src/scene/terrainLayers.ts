import type Phaser from 'phaser';
import type { GameObject } from './gameObject';
import type { Point } from '../../server/src/plains';

// Flush inlays rather than solid posts in the middle of the skating lane.
export function threshold(scene: Phaser.Scene, p: Point, snow: boolean) {
  const floor = scene.add.graphics({ x: p.x, y: p.y + 14 }).setDepth(-4.5);
  if (snow) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      for (let r = 0; r <= 25; r++) {
        const u = Math.round(Math.cos(a) * r) * 4,
          v = Math.round(Math.sin(a) * r * 0.58) * 4;
        floor.fillStyle(0x276ea4, 0.75).fillRect(u - 4, v, 12, 8);
        floor.fillStyle(0xcaffff).fillRect(u, v, 4, 4);
        if (r !== 19) continue;
        for (const side of [-1, 1])
          for (let j = 1; j < 7; j++) {
            const x = u + 4 * Math.round(j * Math.cos(a + side * 2.2));
            const y = v + 4 * Math.round(j * 0.58 * Math.sin(a + side * 2.2));
            floor.fillStyle(0xe5ffff).fillRect(x, y, 5, 5);
          }
      }
    }
  } else {
    for (let j = -14; j <= 14; j++) {
      const half = Math.min(24, 31 - Math.abs(j));
      floor.fillStyle(0x241925).fillRect(-4 * half, j * 4, half * 8, 4);
      floor.fillStyle(0x9e5844).fillRect(-4 * half + 4, j * 4, half * 8 - 8, 4);
      if (Math.abs(j) < 12) floor.fillStyle(0x3c2632).fillRect(-4 * half + 12, j * 4, half * 8 - 24, 4);
    }
    for (let j = -4; j <= 4; j++) {
      floor.fillStyle(0xfd6923).fillRect(j * 16 - 3, -36, 6, 72);
      floor.fillStyle(0xffcd50).fillRect(j * 16 - 3, -36, 6, 8);
    }
  }
}

// The top half is the textured floor; the lower half contains the tree
// stands or gatehouses in the same coordinates as their solid foundations.
export function terrainLayers(
  scene: Phaser.Scene,
  snowy: boolean,
  objects: GameObject[],
  players: () => Point[],
) {
  const texture = scene.textures.get(snowy ? 'fjord-terrain' : 'inferno-terrain');
  const pieces = objects
    .filter((o) => o.id.startsWith(snowy ? 'woods-' : 'bastion-'))
    .map((o) => {
      if (!texture.has(o.id)) texture.add(o.id, 0, o.x / 4, 896 + o.y / 4, o.width / 4, o.height / 4);
      const lift = snowy ? 0 : 48;
      const sprite = scene.add
        .image(o.x, o.y - lift, texture, o.id)
        .setOrigin(0)
        .setScale(4)
        .setDepth(o.y + o.height);
      // A visible face between the raised cap and its footprint.
      const face = scene.add.graphics().setDepth(-6);
      const bottom = o.y + o.height;
      face.fillStyle(snowy ? 0x588899 : 0x2e1927).fillRect(o.x, bottom - lift, o.width, lift);
      if (!snowy)
        for (let i = 0; i < o.width; i += 32) {
          face.fillStyle(0x62333a).fillRect(o.x + i + 2, bottom - lift, 28, lift - 8);
          face.fillStyle(0x874536).fillRect(o.x + i + 2, bottom - lift, 28, 8);
        }
      return { o, sprite, lift };
    });
  const weather = scene.add.graphics().setDepth(4300);
  let last = -1;
  return (t: number) => {
    const tick = Math.floor(t / 70);
    if (last === tick) return;
    last = tick;
    const runners = players();
    for (const { o, sprite, lift } of pieces) {
      const behind = runners.some(
        (p) => p.x > o.x - 24 && p.x < o.x + o.width + 24 && p.y < o.y && p.y > o.y - lift - 36,
      );
      sprite.setAlpha(behind ? 0.48 : 1);
    }
    const view = scene.cameras.main.worldView;
    weather.clear();
    for (let i = 0; i < 1300; i++) {
      const x = (i * 2711 + Math.round(Math.sin(i + tick / 16) * 22) + 5760) % 5760;
      const y = (i * 449 + (snowy ? 1 : -1) * tick * (2 + (i % 4)) + 358400) % 3584;
      if (!view.contains(x, y)) continue;
      if (snowy) weather.fillStyle(0xffffff, 0.68).fillRect(x, y, 3 + (i % 4), 3 + (i % 4));
      else if (i % 3 === 0) weather.fillStyle(0xffae42, 0.7).fillRect(x, y, 4, 6);
    }
  };
}
