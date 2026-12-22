import type Phaser from 'phaser';
import type { Clearing } from './clearing';
import { iceDistance, spires } from './fjord';
import { ruinsBanks } from './ruins';

// Bake the shelf at one texel per 4 world pixels, including the facets and
// cracks. No per-frame terrain drawing or random layout between clients.
export function paintFjord(scene: Phaser.Scene, shelf: Clearing, w: number, h: number) {
  const rocks = spires(w, h);
  const key = `fjord-${w}-${h}`;
  if (!scene.textures.exists(key)) {
    const W = w / 4,
      H = h / 4;
    const texture = scene.textures.createCanvas(key, W, H)!;
    const c = texture.context;
    let seed = 101;
    const rand = (n: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 4294967296) * n);
    };
    function box(color: string, x: number, y: number, a: number, b: number) {
      c.fillStyle = color;
      c.fillRect(Math.floor(x), Math.floor(y), a, b);
    }
    // Polar sea, streaks of reflected sky and broken floes.
    box('#193864', 0, 0, W, H);
    for (let i = 0; i < 5200; i++) {
      const x = rand(W),
        y = rand(H);
      box(i % 2 ? '#22517a' : '#163159', x, y, rand(20) + 3, 2);
      if (i % 23) continue;
      const size = rand(26) + 8;
      box('#3577a0', x, y, size, 8);
      box('#8ac6df', x - 2, y - 3, size + 3, 6);
      box('#d6f6fc', x + 3, y - 5, size - 5, 5);
    }
    // Stack the coastline to give the snow shelf a vertical, blue cut face.
    for (const [offset, color] of [
      [21, '#102b52'],
      [17, '#395392'],
      [10, '#5e93c2'],
      [4, '#91cce4'],
      [0, '#f2ffff'],
    ] as const) {
      c.beginPath();
      for (const p of shelf.paths[0]) c.lineTo(p.x / 4, p.y / 4 + offset);
      c.closePath();
      c.fillStyle = c.strokeStyle = color;
      c.lineWidth = 6;
      c.stroke();
      c.fill();
    }
    c.clip();
    c.drawImage(scene.textures.get('fjord-terrain').getSourceImage() as HTMLImageElement, 0, 0);
    const pixels = c.getImageData(0, 0, W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const d = iceDistance(x * 4 - w / 2, y * 4 - h / 2);
        if (d > 28) continue;
        const ripples = Math.sin(x / 17 + y / 7) + Math.sin(y / 13 - x / 29);
        const shade =
          d > 0
            ? 0xf2ffff
            : d > -9
              ? 0x488bb8
              : d > -22
                ? 0x80e2eb
                : ripples > 1.25
                  ? 0x76d7eb
                  : ripples < -1.3
                    ? 0x53b6da
                    : 0x64c8e3;
        const j = 4 * (y * W + x);
        pixels.data[j] = shade >> 16;
        pixels.data[j + 1] = (shade >> 8) & 255;
        pixels.data[j + 2] = shade & 255;
      }
    // putImageData ignores clips; composite the pixels through the shelf path.
    const layer = document.createElement('canvas');
    layer.width = W;
    layer.height = H;
    layer.getContext('2d')!.putImageData(pixels, 0, 0);
    c.drawImage(layer, 0, 0);
    for (let i = 0; i < 4100; i++) {
      const x = rand(W),
        y = rand(H);
      if (iceDistance(x * 4 - w / 2, y * 4 - h / 2) < -28) {
        if (i % 6 === 0) {
          // Fractures with a bright lip and a branching hairline.
          let a = x,
            b = y;
          const direction = rand(2) ? 1 : -1,
            length = 6 + rand(8);
          for (let k = 0; k < length; k++) {
            box('#489fca', a, b, 4, 1);
            box('#acf4fb', a, b + 1, 4, 1);
            if (k === 4) for (let j = 1; j < 6; j++) box('#489fca', a + j, b - j, 2, 1);
            a += 3;
            b += direction * (k < length / 2 ? 1 : -1) * (1 + rand(2));
          }
        } else {
          for (let k = 0; k < 5; k++) box('#99e8f3', x - k * 2, y + k, rand(5) + 3, 1);
        }
      } else {
        box('#a4c5e1', x, y, 4, 1);
        box('#f3fcff', x + 1, y - 1, 5, 1);
        box('#f3fcff', x + 6, y + 2, 2, 1);
      }
    }
    // Draw each crystal as stepped scanlines. Dark bases mark solid footprints.
    for (const rock of rocks) {
      if (rock.id.startsWith('woods-')) continue;
      const x = rock.x / 4,
        y = rock.y / 4,
        a = rock.width / 4,
        b = rock.height / 4;
      box('#88aaca', x - 2, y + b - 4, a + 5, 7);
      box('#31366b', x, y + 5, a, b - 6);
      box('#31366b', x + 4, y, a - 8, b);
      box('#5562aa', x + 2, y + 6, a - 4, b - 9);
      for (const [pos, height, radius] of [
        [0.26, 1.35, 0.21],
        [0.72, 1.12, 0.24],
        [0.49, 1.8, 0.24],
        [0.18, 0.72, 0.17],
        [0.8, 0.59, 0.14],
      ]) {
        const cx = x + a * pos,
          base = y + b - 2,
          length = Math.round(height * b);
        for (let j = 0; j < length; j++) {
          const r = Math.ceil(a * radius * Math.min(1, (length - j) / 12));
          box('#30376d', cx - r - 1, base - j, 2 * r + 2, 1);
          box(j < length * 0.25 ? '#574492' : '#796bd2', cx - r, base - j, 2 * r, 1);
          box(j < length * 0.25 ? '#827bd6' : '#9da8fc', cx - r, base - j, r, 1);
          box('#554da5', cx + r * 0.55, base - j, Math.ceil(r * 0.45), 1);
          if (j > length * 0.4) box('#defaff', cx - r, base - j, Math.min(2, r), 1);
        }
        box('#ffffff', cx - 1, base - length, 3, 2);
      }
      box('#f1ffff', x + 2, y + b - 2, 7, 2);
      box('#f1ffff', x + a - 12, y + b - 1, 9, 2);
    }
    texture.refresh();
  }
  scene.add.image(0, 0, key).setOrigin(0).setScale(4).setDepth(-10);
  return rocks.concat(ruinsBanks(shelf.forest));
}
