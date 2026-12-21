import type Phaser from 'phaser';
import { cuts, wallHeight } from '../../server/src/ruins';

// Cross sections of the same crag at different heights. Reveal the stone
// from the top down, keeping the strata fixed to the moving rock.
const steps = 32;
function carve(scene: Phaser.Scene, vertical: boolean) {
  const key = vertical ? 'ruins-ridge' : 'ruins-rampart';
  if (scene.textures.exists(key)) return key;
  const w = 84,
    h = 128;
  const texture = scene.textures.createCanvas(key, w * 8, h * 4)!;
  const ctx = texture.context;
  const blocks = vertical ? [34, 45, 36, 42, 30] : [32, 43, 37, 48, 34];
  for (let frame = 0; frame < steps; frame++) {
    const u = (frame % 8) * w,
      v = Math.floor(frame / 8) * h;
    ctx.save();
    ctx.translate(u + w / 2, v + 88);
    for (const [i, peak] of blocks.entries()) {
      const offset = (i - 2) * 13;
      const x = vertical ? [0, -2, 1, -1, 0][i] : offset;
      const z = vertical ? offset : [0, 1, -1, 0, 1][i];
      const height = Math.max(2, Math.round((peak * (frame + 1)) / steps));
      const half = vertical ? [11, 13, 10, 12, 11][i] : 8;
      const front = z + 8;
      const cap = front - height;
      const left = x - half,
        right = x + half;
      const rect = (color: string, a: number, b: number, width: number, depth: number) => {
        ctx.fillStyle = color;
        ctx.fillRect(a, b, width, depth);
      };
      // Dark rooted base, chipped side facets and recessed seams.
      rect('#392e46', left, cap - 3, half * 2, height + 4);
      rect('#604759', left + 1, cap - 2, half * 2 - 2, height + 2);
      for (let row = 0; row < height; row++) {
        const y = cap + row,
          seam = (row + 3 * i) % 12;
        const split = left + 4 + Math.floor(2 * Math.sin(row * 0.32 + i));
        rect('#ab8e88', left + 1, y, split - left, 1);
        rect(seam === 11 ? '#514052' : seam === 0 ? '#a38986' : '#826d78', split, y, right - split - 4, 1);
        rect('#58485f', right - 4 - Math.floor(seam / 3), y, 3 + Math.floor(seam / 3), 1);
        if (seam > 6) rect('#574658', x + 4 - Math.floor(seam / 2), y, 1, 1);
        if (seam < 4) rect('#614657', split + seam + 1, y, 1, 1);
        if ((row + i * 3) % 9 === 0) rect('#dbac84', left + 2, y, 2, 1);
        if (height - row < 4) rect('#402f4b77', left + 1, y, half * 2 - 2, 1);
      }
      // Uneven caps catch the light from the upper left.
      for (let k = 0; k < 15; k++) {
        const a = left + Math.max(0, 7 - i - k, k - 12);
        const b = right - Math.max(0, 2 + i - k, k - 9 - (i % 3));
        const y = cap - 14 + k;
        rect('#49384d', a, y, b - a, 1);
        if (k === 0) continue;
        rect(k < 3 ? '#e6c39f' : '#b59a92', a + 1, y, b - a - 2, 1);
        rect('#d3b295', a + 1, y, 2, 1);
        const facet = Math.min(b - a - 4, Math.floor((k + (i % 3)) / 2));
        rect('#897581', b - 1 - facet, y, facet, 1);
        if (k === 14) rect('#e3bc98', a + 1, y, b - a - 2, 1);
        if (k < 7) rect('#705964', x + (i % 3) - Math.floor(k / 2), y, 1, 1);
        if (k === 9) rect('#efd3aa', a + 4, y, 4, 1);
      }
      // Loose shale breaks up the straight contact edge as the wall lifts.
      for (let n = 0; n < 5; n++) {
        const a = left - 1 + Math.floor((n * (half * 2 - 3)) / 4);
        const size = Math.min(height, 2 + ((n * 3 + i) % 5));
        rect('#392e46', a, front - size, 5, size + 1);
        rect('#766070', a + 1, front - size, 3, size);
        rect('#caa990', a + 1, front - size, 2, 1);
      }
    }
    ctx.restore();
    texture.add(frame, 0, u, v, w, h);
  }
  texture.refresh();
  return key;
}

export function stoneWalls(scene: Phaser.Scene) {
  const walls = cuts.map(({ door, blocks }) =>
    scene.add
      .image(door.x, door.y, carve(scene, blocks), 0)
      .setOrigin(0.5, 88 / 128)
      .setScale(2)
      .setDepth(door.y + 1)
      .setVisible(false),
  );
  const grit = scene.add.graphics().setDepth(4600);
  return (i: number, age: number, closed: number) => {
    if (i === 0) grit.clear();
    const { door, blocks } = cuts[i];
    const amount = wallHeight(blocks, age);
    const visible = !!(closed & (1 << i));
    walls[i].setVisible(visible);
    if (!visible) return;
    walls[i].setFrame(Math.max(0, Math.ceil(amount * steps) - 1));
    if (amount === 1) return;
    for (let n = 0; n < 14; n++) {
      const phase = ((Math.floor(age / 55) + n * 7) % 16) / 16;
      const spread = (n % 2 ? 1 : -1) * (18 + Math.round(phase * 14));
      const along = ((n * 47) % 124) - 62;
      const x = door.x + (blocks ? spread : along),
        y = door.y + (blocks ? along : spread);
      grit
        .fillStyle(n % 3 ? 0xf2ca98 : 0x795356, 1 - phase)
        .fillRect(x, y - Math.round(12 * Math.sin(phase * Math.PI)), n % 3 ? 6 : 4, 4);
    }
  };
}
