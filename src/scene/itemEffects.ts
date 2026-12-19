import type * as Phaser from 'phaser';
import type { Item } from '../../server/src/plains';

// Attached to the rendered dino, including interpolated multiplayer opponents.
// Only pepper leaves world-space sparks behind as the runner moves.
export function drawItemEffect(
  body: Phaser.GameObjects.Container,
  item: Item | undefined,
  moving: boolean,
  time: number,
  dx: number,
  dy: number,
) {
  const fx = body.getByName('item-fx') as Phaser.GameObjects.Graphics;
  fx.clear();
  if (!item) return;
  const tick = Math.floor(time / 65);
  const pixel = (x: number, y: number, w: number, h: number, color: number, alpha = 1) =>
    fx.fillStyle(color, alpha).fillRect(Math.round(x), Math.round(y), w, h);
  switch (item) {
    case 'dash': {
      if (!moving) return;
      const streak = body.scene.add
        .graphics({ x: body.x, y: body.y - 8 })
        .setRotation(Math.atan2(dy, dx))
        .setDepth(-1);
      for (const y of [-17, 0, 17]) {
        const length = y ? 48 : 72;
        streak.fillStyle(0x36adcb, 0.7).fillRect(-length, y, length, 6);
        streak.fillStyle(0xe1fffc).fillRect(-length + 14, y, length - 14, 3);
      }
      body.scene.tweens.add({ targets: streak, alpha: 0, duration: 115, onComplete: () => streak.destroy() });
      break;
    }
    case 'pepper': {
      for (let i = 0; i < 6; i++) {
        const x = i * 8 - 22;
        const height = 10 + 4 * ((tick + i * 3) % 5);
        pixel(x, 23 - height, 8, height, 0xef3722);
        pixel(x + 2, 28 - height, 4, height - 6, 0xffb329);
      }
      if (!moving || fx.getData('fireTick') === tick) return;
      fx.setData('fireTick', tick);
      const scene = body.scene;
      const fire = scene.add.graphics({ x: body.x, y: body.y + 17 }).setDepth(-1);
      for (let i = 0; i < 5; i++) {
        const x = 8 * i - 17,
          y = -4 * ((i + tick) % 4);
        fire.fillStyle(0xc42818).fillRect(x, y, 9, 16);
        fire.fillStyle(0xff5814).fillRect(x + 1, y - 5, 7, 17);
        fire.fillStyle(0xffdc42).fillRect(x + 3, y + 4, 4, 8);
        fire.fillStyle(0xff7325).fillRect(x + 4, y - 13, 3, 3);
      }
      scene.tweens.add({
        targets: fire,
        y: fire.y - 21,
        scale: 0.3,
        alpha: 0,
        duration: 310,
        onComplete: () => fire.destroy(),
      });
      break;
    }
    case 'magnet':
      // Alternating poles pulling little iron filings inward.
      for (const side of [-1, 1]) {
        const color = side < 0 ? 0xff5952 : 0x64ccff;
        for (let j = 0; j < 3; j++) {
          const r = 76 - ((tick * 3 + j * 15) % 45);
          pixel(side * r - 4, -24 + 16 * j, 9, 4, color);
          pixel(side * r - 2, -24 + 16 * j, 4, 2, 0xfff6d5);
        }
      }
      break;
    case 'feather':
      for (const side of [-1, 1])
        for (let j = 0; j < 4; j++) {
          const x = side * (36 - j * 4);
          const y = 1 + j * 6 + Math.round(Math.sin(tick / 2) * 5);
          pixel(x - 8, y, 16, 5, 0x91e7d4);
          pixel(x - 7, y - 2, 14, 4, 0xfff9db);
        }
      break;
    case 'shell':
      fx.fillStyle(0x58e2ad, 0.18).fillCircle(0, -10, 45);
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12;
        pixel(44 * Math.cos(a) - 4, 44 * Math.sin(a) - 14, 8, 8, (tick + i) % 6 === 0 ? 0xfff1ac : 0x74e5ad);
      }
      break;
    case 'hourglass':
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6 - Math.PI / 2;
        const lit = i === Math.floor(tick / 2) % 12;
        const size = lit ? 9 : 4;
        pixel(
          45 * Math.cos(a) - size / 2,
          44 * Math.sin(a) - 11 - size / 2,
          size,
          size,
          lit ? 0xfff9c4 : 0xffbf47,
        );
      }
      break;
  }
}
