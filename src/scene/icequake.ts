import type Phaser from 'phaser';
import { ONLINE_SIZE, type Point } from '../../server/src/plains';
import { iceDistance } from './fjord';

export const warningMs = 1500;
export const eruptionMs = 420;
export const freezeMs = 750;
const fadeMs = 300;
const reach = 46;
type Fault = { at: number; line: Point[] };

// Four staggered waves. Start one fracture at the junction, then spread the
// others across the circuits. No camera or player positions enter the seed.
export function planIcequake(seed: number, inClearing: (p: Point) => boolean) {
  const { w, h } = ONLINE_SIZE;
  const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const faults: Fault[] = [];
  for (let wave = 0; wave < 4; wave++) {
    const centers: Point[] = [];
    for (let attempt = 0; attempt < 600 && centers.length < 10; attempt++) {
      const x = Math.round((roll() - 0.5) * (centers.length ? 4400 : 540));
      const y = Math.round((roll() - 0.5) * (centers.length ? 1900 : 450));
      if (iceDistance(x, y) > -90 || centers.some((p) => Math.hypot(x - p.x, y - p.y) < 520)) continue;
      const angle = roll() * Math.PI;
      const dx = Math.cos(angle),
        dy = Math.sin(angle);
      const line: Point[] = [];
      for (let j = -3; j <= 3; j++) {
        const offset = (roll() - 0.5) * 40;
        const u = Math.round(x + j * reach * dx - offset * dy);
        const v = Math.round(y + j * reach * dy + offset * dx);
        const p = { x: w / 2 + u, y: h / 2 + v };
        if (iceDistance(u, v) > -reach || !inClearing(p)) break;
        line.push(p);
      }
      if (line.length !== 7) continue;
      centers.push({ x, y });
      faults.push({ at: warningMs + wave * 2090 + Math.floor(roll() * 500), line });
    }
  }
  return faults;
}

export function caughtInIce(fault: Fault, age: number, feet: Point) {
  const dt = age - fault.at;
  return (
    dt >= 0 &&
    dt < eruptionMs &&
    fault.line.some((p) => (p.x - feet.x) ** 2 + (p.y - feet.y) ** 2 <= reach ** 2)
  );
}

// Pixel facets are also used on the runner's feet while frozen.
export function iceShard(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, lean: number) {
  const step = 4;
  for (let row = 0; row < size; row++) {
    const half = Math.min(5, 1 + Math.floor((size - row) / 2));
    const left = x + step * Math.round((lean * row) / 4);
    const top = y - step * row;
    g.fillStyle(0x253e80).fillRect(left - half * step, top, half * step * 2, step);
    if (half < 2) continue;
    g.fillStyle(row < 3 ? 0x4675c5 : 0x68ccf2).fillRect(
      left - (half - 1) * step,
      top,
      (half - 1) * step * 2,
      step,
    );
    g.fillStyle(row > size - 9 ? 0xf4ffff : 0xbafaff).fillRect(
      left - (half - 1) * step,
      top,
      (half - 1) * step,
      step,
    );
  }
}

export function icequakeEffect(scene: Phaser.Scene) {
  const ground = scene.add.graphics().setDepth(-2);
  // Bake the upright crystals once. They rise behind the runners so the
  // carrier is readable even at the peak of an eruption.
  const key = 'fjord-shards';
  if (!scene.textures.exists(key)) {
    const g = scene.add.graphics();
    iceShard(g, 45, 112, 28, -1);
    iceShard(g, 60, 116, 18, 1);
    iceShard(g, 28, 120, 11, -1);
    g.generateTexture(key, 104, 124);
    g.destroy();
  }
  const spikes: Phaser.GameObjects.Image[] = [];
  let used = 0;
  function vein(a: Point, b: Point, width: number, light: boolean) {
    const steps = Math.ceil(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) / 4);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round((a.x + ((b.x - a.x) * i) / steps) / 4) * 4;
      const y = Math.round((a.y + ((b.y - a.y) * i) / steps) / 4) * 4;
      ground.fillStyle(0x193369).fillRect(x - width, y - width, width * 2, width * 2);
      ground.fillStyle(light ? 0xffffff : 0x6af5ff).fillRect(x - 2, y - width, 4, 4);
    }
  }
  return {
    draw(faults: Fault[], age: number) {
      ground.clear();
      used = 0;
      const view = scene.cameras.main.worldView;
      for (const { at, line } of faults) {
        const dt = age - at;
        if (dt < -warningMs || dt >= eruptionMs + fadeMs) continue;
        const { x, y } = line[3];
        if (x < view.left - 210 || x > view.right + 210 || y < view.top - 180 || y > view.bottom + 280)
          continue;
        const size = Math.min(1, (dt + 100) / 180, 1 - (dt - eruptionMs) / fadeMs);
        const pulse = dt > -500 && Math.floor(dt / 90) % 2 === 0;
        for (let i = 0; i < line.length; i++) {
          if (dt + warningMs < Math.abs(i - 3) * 140) continue;
          const p = line[i],
            sign = i % 2 ? -1 : 1;
          if (i !== 3) {
            const prev = line[i + Math.sign(3 - i)];
            vein(prev, p, pulse ? 9 : 6, pulse);
            vein(
              p,
              { x: p.x + sign * (p.y - prev.y) * 0.65, y: p.y - sign * (p.x - prev.x) * 0.65 },
              4,
              true,
            );
          }
          if (dt < 0) continue;
          const spike = (spikes[used++] ??= scene.add.image(0, 0, key).setOrigin(0.5, 0.94).setDepth(-1));
          spike
            .setPosition(p.x, p.y)
            .setFlipX(sign > 0)
            .setScale(0.85, size * (i % 3 === 0 ? 1 : 0.68))
            .setVisible(true);
        }
      }
      for (let i = used; i < spikes.length; i++) spikes[i].setVisible(false);
    },
    destroy() {
      ground.destroy();
      for (const spike of spikes) spike.destroy();
    },
  };
}
