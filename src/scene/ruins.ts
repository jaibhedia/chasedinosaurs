import type Phaser from 'phaser';
import type { GameObject } from './gameObject';
import layout from './ruinsLayout.json';
import { ruinsMagic } from './ruinsMagic';
import {
  cuts,
  fountains,
  guardians,
  cooldown,
  warning,
  radius,
  openTime,
  type RuinsState,
} from '../../server/src/ruins';

export const shutters: GameObject[] = cuts.map(({ door, blocks }, i) => ({
  id: `shutter-${i}`,
  type: 'furniture',
  x: door.x - (blocks ? 16 : 64),
  y: door.y - (blocks ? 64 : 16),
  width: blocks ? 32 : 128,
  height: blocks ? 128 : 32,
  color: '#79566a',
}));

export function ruinsSignals(scene: Phaser.Scene) {
  const sentry = ruinsMagic(scene);
  const springs = fountains.map(({ x, y }) => scene.add.image(x, y, 'spring-seal').setDepth(-1).setScale(2));
  const floor = scene.add.graphics().setDepth(-2);
  const spirits = scene.add.graphics().setDepth(4500);
  const labels = fountains.map(({ x, y }) =>
    scene.add
      .text(x, y + 112, '', {
        fontFamily: 'VT323',
        fontSize: '22px',
        color: '#9cfff4',
        stroke: '#231c36',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(7800),
  );
  const bars = cuts.map(({ door }) => scene.add.graphics().setDepth(door.y + 1));
  return (t: number, state: RuinsState | undefined, closed: number, players: { x: number; y: number }[]) => {
    floor.clear();
    spirits.clear();
    fountains.forEach(({ x, y }, i) => {
      const left = (state?.fountain[i] ?? -Infinity) + cooldown.fountain - t;
      labels[i]
        .setText(left > 0 ? `${Math.ceil(left / 1000)}s` : 'Recharge')
        .setColor(left > 0 ? '#c5b8c7' : '#9cfff4');
      springs[i].setVisible(left <= 0).setAlpha(0.72 + 0.18 * Math.sin(t / 490 + i));
      if (left <= 0) {
        for (let j = 0; j < 8; j++) {
          const age = (Math.floor(t / 80) + 7 * j) % 36;
          const u = x + Math.round(Math.sin(j * 4 + age * 0.15) * 25);
          spirits.fillStyle(0x92fff8, 1 - age / 36).fillRect(u, y - 46 - age * 3, 5, 5);
        }
      }
    });
    cuts.forEach(({ plate, door, blocks }, i) => {
      const age = t - (state?.plate[i] ?? -Infinity);
      const active = age < openTime;
      const color = active ? (blocks ? 0xe98760 : 0x86dac7) : 0x996d65;
      const { x, y } = plate;
      // Keep the real paving visible. A chipped edge and two tiny chisel
      // cuts are the only tells until the stone sinks under a runner.
      floor.fillStyle(0x694451, active ? 0.28 : 0.07).fillRect(x - 30, y - 30, 60, 60);
      floor
        .fillStyle(0x674556, 0.4)
        .fillRect(x - 30, y + 28, 52, 2)
        .fillRect(x + 28, y - 22, 2, 50);
      floor
        .fillStyle(0xffdaa7, 0.35)
        .fillRect(x - 30, y - 30, 44, 2)
        .fillRect(x - 30, y - 28, 2, 38);
      for (const side of [-1, 1]) {
        floor.fillStyle(color, active ? 1 : 0.55).fillRect(x + side * 6 - 2, y - 4, 4, 8);
        floor.fillRect(x + side * (blocks ? 6 : 3) - 2, y - 8, 4, 4);
      }
      if (active && age < 900)
        for (let k = 1; k < 8; k++) {
          floor
            .fillStyle(color, 0.8)
            .fillRect(x + ((door.x - x) * k) / 8 - 3, (blocks ? door.y : y) - 3, 6, 6);
          floor.fillRect((blocks ? x : door.x) - 3, y + ((door.y - y) * k) / 8, 6, 6);
        }
      const g = bars[i].clear();
      if (blocks) {
        if (active) floor.fillStyle(color).fillRect(door.x - 4, door.y - 64, 8, 128);
        if (closed & (1 << i)) {
          for (let j = -64; j < 64; j += 16) {
            g.fillStyle(0x352a43).fillRect(door.x - 16, door.y + j - 30, 32, 46);
            g.fillStyle(0x946073).fillRect(door.x - 12, door.y + j - 29, 24, 12);
            g.fillStyle(color).fillRect(door.x - 6, door.y + j - 26, 12, 6);
          }
          g.fillStyle(0xffdfaa).fillRect(door.x - 2, door.y - 92, 4, 128 * (1 - age / openTime));
        }
        return;
      }
      floor.fillStyle(color).fillRect(door.x - 64, door.y - 4, 128, 8);
      if (closed & (1 << i)) {
        for (let j = -56; j <= 56; j += 16) {
          g.fillStyle(0x352a43).fillRect(door.x + j - 6, door.y - 64, 12, 77);
          g.fillStyle(0x966779).fillRect(door.x + j - 4, door.y - 64, 5, 72);
        }
        g.fillStyle(0x51344b).fillRect(door.x - 64, door.y - 72, 128, 18);
        g.fillStyle(color).fillRect(door.x - 64, door.y - 69, 128, 5);
      } else if (age < openTime) {
        floor.fillStyle(0xffffff).fillRect(door.x - 64, door.y - 2, 128 * (1 - age / openTime), 4);
      }
    });
    guardians.forEach(({ x, y }, i) => {
      const age = t - (state?.guardian[i] ?? -Infinity);
      const awake = age < warning;
      sentry(
        i,
        age,
        players.some((p) => Math.abs(p.x - x) < 88 && p.y < y && p.y > y - 145),
      );
      if (age >= warning + 300) return;
      const r = radius * Math.min(1, Math.max(0, age / warning));
      for (let j = 0; j < 120; j++) {
        const tail = (j % 15) / 15;
        const angle = (j * Math.PI) / 60 + age / 800;
        const d = r + Math.sin(angle * 8) * 6 - (1 - tail) * 22;
        const u = x + Math.round(Math.cos(angle) * d);
        const v = y + Math.round(Math.sin(angle) * d);
        const alpha = tail * (awake ? 1 : 1 - (age - warning) / 300);
        floor.fillStyle(0xff7a32, alpha * 0.65).fillRect(u - 6, v - 6, 14, 14);
        floor.fillStyle(0xffeba6, alpha).fillRect(u - 3, v - 3, 7, 7);
      }
    });
  };
}

export const island = layout.paths.map((path) => path.map(([x, y]) => ({ x, y })));

// The terrain probe ends 12.5px below the center, but the foot shadow
// extends to +30. Raise only the top edge of each water span, keeping its
// bottom fixed so the opposite bank and the painted coastline don't move.
export function ruinsBanks(water: GameObject[]): GameObject[] {
  const inset = 17;
  return water.map((span) => ({ ...span, y: span.y - inset, height: span.height + inset }));
}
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
    for (const [x, y] of water) {
      if (!view.contains(x, y)) continue;
      const phase = (tick + x) % 32;
      lights.fillStyle(0x91f7fd, 0.45 * Math.sin((phase * Math.PI) / 32)).fillRect(x + phase - 16, y, 16, 3);
    }
  };
}
