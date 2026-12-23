import * as Phaser from 'phaser';
import type { Point } from '../../server/src/plains';
import fjord from './fjordFrames.json';
import inferno from './infernoFrames.json';

export function terrainLayers(scene: Phaser.Scene, snowy: boolean, players: () => Point[]) {
  const name = snowy ? 'fjord' : 'inferno';
  const terrain = scene.add
    .image(0, 0, `${name}-terrain`)
    .setOrigin(0)
    .setScale(snowy ? 1 : 3)
    .setDepth(-10);
  const texture = scene.textures.get(`${name}-scenery`);
  const scale = snowy ? 1 : 3;
  if (snowy) {
    terrain.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    // Native-resolution halves share a bleed strip so subpixel camera
    // positions never reveal a seam. Both fit a 4096px texture limit.
    const east = scene.add
      .image(terrain.width - 8, 0, 'fjord-east')
      .setOrigin(0)
      .setDepth(-10);
    east.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  const pieces = (snowy ? fjord : inferno).map(([u, v, w, h, x, y, anchor], i) => {
    const key = `piece-${i}`;
    if (!texture.has(key)) texture.add(key, 0, u, v, w, h);
    const sprite = scene.add
      .image(x, y, texture, key)
      .setOrigin(0.5, anchor / h)
      .setScale(scale)
      .setDepth(y);
    return { sprite, x, y, width: (w * scale) / 2, top: y - anchor * scale };
  });
  const weather = scene.add.graphics().setDepth(4300);
  let last = -1;
  return (t: number) => {
    const tick = Math.floor(t / 70);
    if (tick === last) return;
    last = tick;
    const view = scene.cameras.main.worldView;
    const runners = players();
    for (const { sprite, x, y, width, top } of pieces) {
      if (x + width < view.left || x - width > view.right || y < view.top - 60 || top > view.bottom) continue;
      const behind = runners.some((p) => Math.abs(p.x - x) < width && p.y < y && p.y > top - 24);
      sprite.setAlpha(behind ? 0.42 : 1);
    }
    weather.clear();
    for (let i = 0; i < 1200; i++) {
      const x = (i * 2711 + Math.round(Math.sin(i + tick / 16) * 22) + 5760) % 5760;
      const y = (i * 449 + (snowy ? 1 : -1) * tick * (2 + (i % 4)) + 358400) % 3584;
      if (!view.contains(x, y)) continue;
      if (snowy) weather.fillStyle(0xfffbe7, 0.72).fillCircle(x, y, 1 + (i % 4) * 0.45);
      else if (i % 3 === 0) weather.fillStyle(0xffae42, 0.7).fillRect(x, y, 4, 6);
    }
  };
}
