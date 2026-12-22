import type Phaser from 'phaser';
import { ONLINE_SIZE } from '../../server/src/plains';
import { bridges, crossings, crust, deckGap, falls, keepRuins, riverX, ventPhase, vents } from './inferno';

// Static masonry and banks are part of the level bake. Only moving
// crossings, bubbling lava, flame and vent warnings are painted here.
export function paintKeep(scene: Phaser.Scene) {
  const { w, h } = ONLINE_SIZE;
  const rocks = keepRuins();
  const fx = scene.add.graphics().setDepth(-8);
  const flames = scene.add.graphics().setDepth(-7);
  const pillars = rocks
    .filter((r) => r.id.startsWith('pillar'))
    .map((r) => ({
      x: r.x + 40,
      y: r.y - 55,
      g: scene.add.graphics().setDepth(r.y + 43),
    }));
  let last = -1;
  function animate(t: number) {
    const tick = Math.floor(t / 70);
    if (tick === last) return;
    last = tick;
    fx.clear();
    flames.clear();
    const phase = crust(t);
    const view = scene.cameras.main.worldView;
    const gap = deckGap(t);
    const alert = t % 12000 >= 4800 && t % 12000 < 6000;
    for (const { x, y } of falls) {
      if (x < view.left - 125 || x > view.right + 125 || y < view.top - 170 || y > view.bottom) continue;
      for (let i = 0; i < 19; i++) {
        const drop = (tick * 9 + i * 47) % 123;
        const dx = x - 81 + 9 * i;
        fx.fillStyle(0xffea76, 0.72).fillRect(dx, y + drop, 3, 9 + (i % 4) * 3);
        const age = (tick + i * 7) % 13;
        fx.fillStyle(0xffce4a, 1 - age / 13).fillRect(
          dx + (i % 2 ? 1 : -1) * age * 3,
          y + 132 - age * (12 - age),
          6,
          6,
        );
      }
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 85; i++) {
        const y = h / 2 - 1230 + ((i * 97 + tick * 4) % 2460);
        const x = w / 2 + side * riverX(y - h / 2) + ((i * 41) % 118) - 59;
        if (!view.contains(x, y) || bridges.some((row) => row !== 0 && Math.abs(y - h / 2 - row) < 125))
          continue;
        fx.fillStyle(0xffdc67, 0.8)
          .fillRect(x, y, 12, 3)
          .fillRect(x + 3, y - 3, 6, 3);
      }
      const mid = w / 2 + side * riverX(0),
        top = h / 2 - 90;
      for (const dir of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          const offset = gap + j * 36;
          if (offset >= 216) break;
          const width = Math.min(36, 216 - offset);
          const x = mid + (dir < 0 ? -offset - width : offset);
          fx.fillStyle(0x291b2a).fillRect(x, top, width, 204);
          fx.fillStyle(0x875955).fillRect(x, top + 4, Math.max(0, width - 3), 172);
          fx.fillStyle(0xc38a61).fillRect(x, top + 4, Math.min(5, width), 172);
          for (const dy of [8, 152]) {
            fx.fillStyle(0x352435).fillRect(x, top + dy, width, 20);
            if (width > 22)
              fx.fillStyle(alert && tick % 5 < 3 ? 0xff481e : 0xf4bc60).fillRect(
                x + 12,
                top + dy + 4,
                10,
                10,
              );
          }
        }
      }
    }
    if (phase !== 'hot')
      for (const p of crossings) {
        for (let j = -2; j <= 2; j++)
          for (let k = -2; k <= 2; k++) {
            const y = p.y + j * 35,
              x = w / 2 + Math.sign(p.x - w / 2) * riverX(y - h / 2) + k * 46;
            fx.fillStyle(0x301f32).fillRoundedRect(x - 23, y - 18, 46, 36, 6);
            fx.fillStyle(0x817280).fillRoundedRect(x - 22, y - 17, 43, 29, 5);
            fx.fillStyle(phase === 'breaking' && tick % 6 < 3 ? 0xff8b29 : 0xbb9e89).fillRect(
              x - 18,
              y - 16,
              35,
              4,
            );
          }
      }
    function flame(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number) {
      for (let j = -4; j <= 4; j++) {
        const length = Math.round(((8 - Math.abs(j) + 3 * Math.sin(j * 27 + tick + x)) * size) / 3) * 3;
        g.fillStyle(0xfe4e21).fillRect(x + j * 6, y - length, 6, length);
        g.fillStyle(0xffad26).fillRect(x + j * 6, y - length * 0.65, 6, length * 0.65);
        g.fillStyle(0xffec81).fillRect(x + j * 6, y - length * 0.32, 6, length * 0.32);
      }
    }
    for (const { x, y, g } of pillars) flame(g.clear(), x, y, 6);
    vents.forEach(({ x, y }, i) => {
      if (x < view.left - 80 || x > view.right + 80 || y < view.top - 80 || y > view.bottom + 170) return;
      const state = ventPhase(t, i),
        warn = state === 'warning',
        hot = state === 'eruption';
      // Recessed iron grate with light shining up between the bars.
      for (let j = -10; j <= 10; j++) {
        const a = 6 * Math.min(10, 15 - Math.abs(j));
        fx.fillStyle(0x291927).fillRect(x - a, y + 5 * j, 2 * a, 6);
        fx.fillStyle(warn ? 0xe44125 : hot ? 0xff9428 : 0x8f5444).fillRect(
          x - a + 5,
          y + 5 * j,
          2 * a - 10,
          5,
        );
        if (Math.abs(j) < 9)
          fx.fillStyle(warn ? 0xff8d25 : hot ? 0xffce53 : 0x3b1c2b).fillRect(
            x - a + 11,
            y + 5 * j,
            2 * a - 22,
            5,
          );
      }
      for (let k = -3; k <= 3; k++) {
        const z = 39 - Math.max(0, Math.abs(k) - 2) * 10;
        fx.fillStyle(0x301725).fillRect(x + k * 12 - 4, y - z, 8, 2 * z);
        fx.fillStyle(0x734049).fillRect(x + k * 12 - 4, y - z, 3, 2 * z);
        if (!hot)
          fx.fillStyle(warn ? 0xffdb41 : 0xff5625, 0.8).fillRect(
            x + k * 12 + 4,
            y + Math.round(9 * Math.sin(tick * 0.5 + k)),
            4,
            12,
          );
      }
      if (warn)
        flames
          .fillStyle(0xffee88)
          .fillRect(x - 6, y - 48, 12, 36)
          .fillRect(x - 6, y - 6, 12, 12);
      if (hot) for (const dx of [-23, 23, 0]) flame(flames, x + dx, y + 12, dx ? 10 : 16);
    });
  }
  animate(0);
  return { rocks, animate };
}
