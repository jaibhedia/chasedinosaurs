import * as Phaser from 'phaser';
import { Clearing, creekX } from './clearing';

// Bake all static foliage and water into one nearest-filtered layer. One art
// pixel covers three world pixels; only the ripples are drawn each frame.
export function paintValley(scene: Phaser.Scene, clearing: Clearing, w: number, h: number) {
  const unit = Math.max(3, Math.ceil(Math.max(w, h) / 2048));
  const width = Math.ceil(w / unit),
    height = Math.ceil(h / unit);
  const key = 'plains-valley';
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const texture = scene.textures.createCanvas(key, width, height)!;
  const ctx = texture.context;
  ctx.imageSmoothingEnabled = false;
  const trees = scene.textures.get('plains-canopy').getSourceImage() as HTMLImageElement;
  let seed = 731;
  const rnd = (n: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  };
  const block = (x: number, y: number, b: number, d: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), b, d);
  };
  const tree = (x: number, y: number, size: number, light: boolean) => {
    const frame = light ? (rnd(2) ? 0 : 2) : rnd(2) ? 1 : 3;
    ctx.drawImage(
      trees,
      frame * 64,
      rnd(2) * 64,
      64,
      64,
      Math.round(x - size / 2),
      Math.round(y - size / 2),
      size,
      size,
    );
  };
  const tuft = (x: number, y: number) => {
    const flower = rnd(7) === 0;
    for (let i = 0; i < 5; i++) {
      const a = x + rnd(9);
      const len = 2 + rnd(4);
      block(a, y - len, 1, len, '#437233');
      block(a - 1, y - len, 1, 2, '#b5cf54');
      if (flower && i === 2) {
        block(a - 1, y - len - 1, 3, 2, rnd(2) ? '#ffe48a' : '#fff5cd');
        block(a, y - len - 1, 1, 1, '#eb963d');
      }
    }
  };

  // A fern meadow west of the stream. Transparent scallops let the original
  // grass texture show through and keep the main duelling area clear.
  for (let i = 0; i < 420; i++) {
    const a = rnd(628) / 100,
      r = Math.sqrt(rnd(100) / 100);
    const x = (w / 2 - 1390 + Math.cos(a) * 440 * r) / unit;
    const y = (h / 2 - 440 + Math.sin(a) * 300 * r) / unit;
    ctx.fillStyle = rnd(2) ? '#44843d23' : '#527f362a';
    ctx.beginPath();
    ctx.ellipse(x, y, 10 + rnd(20), 6 + rnd(11), 0, 0, Math.PI * 2);
    ctx.fill();
    if (!rnd(3)) tuft(x, y);
  }
  const river = (y: number) => Math.round(creekX(w, h, y * unit) / unit);
  const bridges = [Math.round((h / 2 - 325) / unit), Math.round((h / 2 + 430) / unit)];
  const ripples: { x: number; y: number }[] = [];
  for (let y = 0; y < height; y++) {
    const x = river(y);
    const span = Math.round((57 + 10 * Math.sin((y * unit) / 83) + 7 * Math.cos((y * unit) / 46)) / unit);
    const edge = span + rnd(3);
    block(x - edge - 6, y, 2 * edge + 12, 1, '#61903c');
    block(x - edge - 2, y, 2 * edge + 4, 1, '#be995a');
    block(x - edge, y, edge * 2, 1, '#f0cf8e');
    block(x - span + 1, y, span * 2 - 2, 1, '#70d5c7');
    block(x - span + 4, y, 2 * span - 8, 1, '#47b8c4');
    block(x - span + 8, y, 2 * span - 16, 1, '#369eb4');
    if (!rnd(4)) block(x - span + 4 + rnd(2 * span - 12), y, 2 + rnd(4), 1, '#8cded0');
    if (!rnd(6)) tuft(x + (rnd(2) ? edge + 2 : -edge - 9), y);
    if (!rnd(8)) {
      const a = x + (rnd(2) ? span - 1 : -span - 1);
      block(a, y, 3, 2, '#746555');
      block(a, y, 2, 1, '#d6bd8c');
    }
    if (y % 20 === 0 && bridges.every((b) => Math.abs(b - y) > 19))
      ripples.push({ x: (x + rnd(14) - 7) * unit, y: y * unit });
  }
  for (const y of bridges) {
    const x = river(y);
    block(x - 46, y - 14, 92, 31, '#503221');
    for (let i = -45; i < 45; i += 5) {
      block(x + i, y - 13, 4, 28, rnd(2) ? '#be7441' : '#ae6338');
      block(x + i, y - 13, 1, 27, '#da9457');
      block(x + i + 2, y - 8 + rnd(9), 1, 6, '#965134');
    }
    for (const dy of [-14, 13]) {
      block(x - 46, y + dy, 92, 3, '#794022');
      block(x - 46, y + dy, 92, 1, '#f4ba6b');
      for (const dx of [-44, -15, 15, 44]) {
        block(x + dx - 3, y + dy - 3, 6, 7, '#4d3023');
        block(x + dx - 2, y + dy - 2, 4, 4, '#db9750');
        block(x + dx - 1, y + dy - 1, 2, 2, '#9d582c');
      }
    }
  }

  // The forest floor and overlapping crowns continue to every screen edge.
  // Keep the frontier brighter and vary both size and spacing to avoid a hedge.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  for (const [i, p] of clearing.path.entries()) {
    if (i === 0) ctx.moveTo(p.x / unit, p.y / unit);
    else ctx.lineTo(p.x / unit, p.y / unit);
  }
  ctx.closePath();
  ctx.clip('evenodd');
  block(0, 0, width, height, '#174630');
  for (let y = -12; y < height + 30; y += 25) {
    for (let x = -12; x < width + 30; x += 32) {
      const d = clearing.edge(x * unit, y * unit).distance;
      if (d > 130) continue;
      tree(x + rnd(20), y + rnd(12), 54 + rnd(25), d > -135 || !rnd(6));
    }
  }
  ctx.restore();
  clearing.path.forEach((p, i) => {
    const q = clearing.path[(i + 1) % clearing.path.length];
    const dx = q.x - p.x,
      dy = q.y - p.y,
      len = Math.hypot(dx, dy);
    for (let k = 0; k < len; k += 28 + rnd(30)) {
      const x = (p.x + (dx * k) / len) / unit,
        y = (p.y + (dy * k) / len) / unit;
      const size = 19 + rnd(23),
        offset = size * 0.32;
      tree(x + (dy * offset) / len, y - (dx * offset) / len, size, true);
      if (!rnd(3)) tuft(x - (dy * 12) / len, y + (dx * 12) / len);
    }
  });
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  scene.add.image(0, 0, key).setOrigin(0).setScale(unit).setDepth(-6);
  const glints = scene.add.graphics().setDepth(-5.9);
  const visible = ripples.filter((p) => clearing.edge(p.x, p.y).distance > 45);
  let last = -1;
  return (t: number) => {
    const frame = Math.floor(t / 160);
    if (frame === last) return;
    last = frame;
    glints.clear().fillStyle(0xc3f5de, 0.8);
    visible.forEach(({ x, y }, i) => {
      const phase = (frame + i * 7) % 16;
      if (phase < 9) glints.fillRect(x, y + phase * 2, unit * (1 + Math.min(phase, 8 - phase)), unit);
    });
  };
}
