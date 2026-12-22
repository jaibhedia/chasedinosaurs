import type Phaser from 'phaser';
import { ONLINE_SIZE } from '../../server/src/plains';
import {
  bank,
  bridges,
  crossings,
  crust,
  deckGap,
  keepCoast,
  keepRuins,
  riverX,
  ventPhase,
  vents,
} from './inferno';

// Carved tyrant heads facing the courtyard. The bottom two courses are the plinth.
const tyrant = [
  '       ######',
  '  ##  #bbbbbb#######',
  ' #ba##bbaaabbbbbbbbb##',
  ' #abaabaaddaaaaaaabbab#',
  '  #aabaaddddaaaaaaaaaa##',
  ' ##daaaad##ddaaaaaaa#aaa#',
  '#baadaaad#y#daaaaaaa#daa#',
  ' #addaaaddodddaaaaaaaaaa#',
  '  #dddaaadddddaabbbbbbbb#',
  ' ##addaaddaaaaddddddddd#',
  '#baaddadddaaa##########',
  ' #adddaaddaa#bb#b#b#b#',
  '  #daadddaa##a##a###',
  ' ##aadddaa##       #',
  '#baadddaa##   #  ##',
  ' #aadddaa#  #ab##bb#',
  ' #addaadaa##aaaaaaa#',
  ' #dddaadaddddddddd#',
  ' #dddaaaa#########',
  '#ddaabaaaad#',
  '#ddaaabaaadd#',
  '#daaaaabaaaaa#',
];

export function paintKeep(scene: Phaser.Scene) {
  const { w, h } = ONLINE_SIZE,
    W = w / 4,
    H = h / 4;
  const rocks = keepRuins();
  const key = 'keep-floor';
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, W, H)!;
    const c = tex.context;
    let seed = 813;
    function rand(n: number) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 4294967296) * n);
    }
    function box(color: string, x: number, y: number, a: number, b: number) {
      c.fillStyle = color;
      c.fillRect(Math.floor(x), Math.floor(y), a, b);
    }
    // Basalt islands floating on a deep red caldera.
    box('#7e2534', 0, 0, W, H);
    for (let i = 0; i < 19000; i++) {
      const x = rand(W),
        y = rand(H);
      box(i % 2 ? '#a53030' : '#d64a26', x, y, rand(21) + 4, 2);
      if (i % 5 === 0) box('#ff942e', x, y, rand(9) + 1, 1);
      if (i % 13 === 0) {
        box('#391e30', x, y, 18, 10);
        box('#542637', x - 2, y + 2, 22, 4);
        box('#ff6925', x + 1, y + 10, 15, 1);
      }
    }
    for (const [offset, color] of [
      [26, '#ff8725'],
      [23, '#211524'],
      [14, '#492638'],
      [6, '#261b2d'],
      [0, '#b65e46'],
    ] as const) {
      c.beginPath();
      for (const p of keepCoast[0]) c.lineTo(p.x / 4, p.y / 4 + offset);
      c.closePath();
      c.lineWidth = 6;
      c.strokeStyle = c.fillStyle = color;
      c.stroke();
      c.fill();
    }
    c.clip();
    // Staggered worn paving, with occasional seams of fire.
    box('#453042', 0, 0, W, H);
    for (let y = 0; y < H; y += 14)
      for (let x = -rand(20); x < W;) {
        const a = 17 + rand(14);
        box(['#573f4c', '#563e50', '#513b4d', '#60434e'][rand(4)], x + 1, y + 1, a - 1, 13);
        box('#71505a', x + 2, y + 1, a - 4, 1);
        box('#453042', x + 1, y + 1, 1, 2);
        box('#493546', x + rand(a), y + rand(13), 3, 1);
        if (rand(20) === 0) {
          let u = x;
          for (let j = 0; j < 11; j++) {
            box('#371f32', u - 1, y + j, 5, 2);
            box(j % 3 ? '#d7552e' : '#ff9e36', u, y + j, 2, 1);
            u += rand(4) - 1;
          }
        }
        x += a;
      }
    // Red earth in the side galleries; leave a paved processional road
    // down the center and across the three permanent bridge levels.
    const earth = scene.textures.get('inferno-terrain').getSourceImage() as HTMLImageElement;
    for (const side of [-1, 1]) {
      const x = side < 0 ? 0 : W / 2 + 166;
      for (const [row, depth] of [
        [0, 218],
        [278, 140],
        [478, 140],
        [678, 218],
      ]) {
        c.drawImage(earth, x, row, W / 2 - 166, depth, x, row, W / 2 - 166, depth);
      }
    }
    // The egg mosaic serves as a compass when cutting back through the middle.
    for (let y = -91; y <= 91; y++)
      for (let x = -91; x <= 91; x++) {
        const r = Math.hypot(x, y);
        if (r > 91) continue;
        const angle = Math.atan2(y, x);
        const band = r > 88 || (r < 78 && r > 75) || (r < 52 && r > 50);
        const rune = r > 79 && r < 87 && Math.cos(angle * 24) > 0;
        const egg = Math.hypot(x / (1 + y * 0.009), y * 0.75);
        if (band || rune || egg < 19)
          box(egg < 16 ? '#694551' : rune ? '#9e6155' : '#c68252', W / 2 + x, H / 2 + y, 1, 1);
      }
    // Match the exact bank profile used for movement. Draw horizontal spans
    // instead of issuing one canvas command per lava pixel.
    for (const side of [-1, 1]) {
      for (let y = 0; y < H; y++) {
        const x = W / 2 + (side * riverX(y * 4 - h / 2)) / 4;
        for (const [r, color] of [
          [29, '#322032'],
          [26, '#862e32'],
          [23, '#ffce48'],
          [21, '#ff8023'],
          [18, '#e84921'],
        ] as const)
          box(color, x - r, y, 2 * r, 1);
        for (let i = 0; i < 4; i++)
          box(['#bd3025', '#ff6920', '#ffa82a'][rand(3)], x + rand(31) - 17, y, rand(6) + 1, 2);
      }
      for (const row of bridges) {
        if (row === 0) continue;
        const x = W / 2 + (side * riverX(row)) / 4 - 54,
          y = H / 2 + row / 4;
        box('#291c2b', x, y - 24, 108, 54);
        box('#a86242', x, y - 23, 108, 46);
        for (let j = 0; j < 9; j++) {
          box('#43283a', x + j * 12, y - 21, 12, 42);
          box('#88605c', x + j * 12, y - 20, 11, 40);
          box('#af7b63', x + j * 12, y - 20, 2, 40);
          for (const d of [-18, 17]) box('#e8af61', x + j * 12 + 4, y + d, 3, 2);
        }
      }
    }
    for (const rock of rocks) {
      if (rock.id.startsWith('bastion-')) continue;
      const x = rock.x / 4,
        y = rock.y / 4,
        a = rock.width / 4,
        b = rock.height / 4;
      for (let n = 0; n < 25; n++) {
        const u = x - 14 + rand(a + 28),
          v = y - 9 + rand(b + 22);
        const size = 2 + rand(4);
        box('#392837', u, v, size, size);
        box('#86605e', u, v, size - 1, size - 2);
      }
      box('#342337', x - 2, y + 2, a + 5, b + 1);
      box('#241929', x, y - 8, a, b + 8);
      for (let j = 0; j < b + 4; j += 5)
        for (let i = 0; i < a - 2; i += 9) {
          box('#634052', x + i + 1, y - 7 + j, Math.min(8, a - i - 2), 4);
          box('#905558', x + i + 1, y - 7 + j, Math.min(7, a - i - 2), 1);
        }
      box('#251929', x - 1, y - 12, a + 2, b + 1);
      box('#91605c', x, y - 12, a, b - 2);
      box('#64434e', x + 1, y - 10, a - 2, b - 5);
      if (rock.id.startsWith('idol')) {
        const palette: Record<string, string> = {
          '#': '#241727',
          a: '#986655',
          d: '#593748',
          b: '#db9b69',
          y: '#fff890',
          o: '#ff6c1e',
        };
        tyrant.forEach((line, j) =>
          [...line].forEach((p, i) => {
            if (p !== ' ') box(palette[p], x + 2 + (x < W / 2 ? i : 24 - i), y - 25 + j, 1, 1);
          }),
        );
        box('#f0933b', x + 3, y + b - 6, a - 6, 1);
      } else {
        for (let i = 0; i < a - 5; i += 12)
          for (let j = 0; j < b - 5; j += 12) {
            box('#322237', x + i, y + j - 15, 9, 10);
            box('#b27760', x + i, y + j - 15, 9, 6);
            box('#886060', x + i + 1, y + j - 14, 7, 5);
          }
        if (rock.id.startsWith('wall')) {
          // Torn red standards with a gold claw mark.
          const u = x + Math.floor(a / 2),
            v = y + b - 14;
          box('#281528', u - 7, v, 14, 17);
          box('#9f2c38', u - 6, v, 12, 16);
          box('#ce4142', u - 5, v, 3, 15);
          box('#e89645', u - 8, v, 16, 2);
          for (let j = -1; j <= 1; j++) {
            box('#ffd776', u + j * 3 - 1, v + 4, 2, 5 - Math.abs(j));
            box('#9f2c38', u + j * 4 - 2, v + 15, 3, rand(5) + 1);
          }
          box('#ffc363', u - 2, v + 9, 4, 3);
        }
      }
    }
    tex.refresh();
  }
  scene.add.image(0, 0, key).setOrigin(0).setScale(4).setDepth(-10);
  const fx = scene.add.graphics().setDepth(-8);
  const flames = scene.add.graphics().setDepth(-7);
  let last = -1;
  function animate(t: number) {
    const tick = Math.floor(t / 80);
    if (tick === last) return;
    last = tick;
    fx.clear();
    flames.clear();
    const phase = crust(t);
    const view = scene.cameras.main.worldView;
    for (const side of [-1, 1])
      for (let i = 0; i < 55; i++) {
        const y = h / 2 - 1210 + ((i * 97 + tick * 5) % 2420);
        const x = w / 2 + side * riverX(y - h / 2) + ((i * 41) % 130) - 65;
        if (
          !view.contains(x, y) ||
          bridges.some((row) => row !== 0 && Math.abs(y - h / 2 - row) < 125) ||
          bank(x, y) > 0
        )
          continue;
        fx.fillStyle(0xffdb54)
          .fillRect(x, y, 12, 4)
          .fillRect(x + 4, y - 4, 4, 4);
      }
    const gap = deckGap(t);
    const alert = t % 12000 >= 4800 && t % 12000 < 6000;
    for (const side of [-1, 1]) {
      const mid = w / 2 + side * riverX(0),
        top = h / 2 - 90;
      for (const dir of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          const offset = gap + j * 36;
          if (offset >= 216) break;
          const width = Math.min(36, 216 - offset);
          const x = mid + (dir < 0 ? -offset - width : offset);
          fx.fillStyle(0x291b2a).fillRect(x, top, width, 190);
          fx.fillStyle(0x875955).fillRect(x, top + 4, Math.max(0, width - 3), 172);
          fx.fillStyle(0xc38a61).fillRect(x, top + 4, Math.min(5, width), 172);
          for (const dy of [12, 148]) {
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
            fx.fillStyle(0x301f32).fillRect(x - 23, y - 18, 46, 36);
            fx.fillStyle(0x817280).fillRect(x - 22, y - 17, 43, 32);
            fx.fillStyle(phase === 'breaking' && tick % 6 < 3 ? 0xff8b29 : 0xbb9e89).fillRect(
              x - 22,
              y - 17,
              43,
              5,
            );
          }
      }
    for (const rock of rocks)
      if (rock.id.startsWith('pillar')) {
        const x = rock.x + 40,
          y = rock.y - 20;
        flames.fillStyle(0x241627).fillRect(x - 32, y, 64, 16);
        for (let j = -2; j <= 2; j++) {
          const length = 28 + Math.round(15 * Math.sin(tick + j * 7)) - Math.abs(j) * 6;
          flames.fillStyle(0xff5923).fillRect(x + j * 10 - 5, y - length, 10, length);
          flames.fillStyle(0xffdd62).fillRect(x + j * 10 - 5, y - length / 2, 10, length / 2);
        }
      }
    vents.forEach(({ x, y }, i) => {
      const state = ventPhase(t, i);
      const warning = state === 'warning',
        hot = state === 'eruption';
      fx.fillStyle(0x2e1929).fillCircle(x, y, 58);
      for (let j = 0; j < 12; j++) {
        const a = (j * Math.PI) / 6;
        fx.fillStyle(warning && tick % 4 < 2 ? 0xffef86 : hot ? 0xff8f22 : 0x985049).fillRect(
          x + Math.cos(a) * 54 - 8,
          y + Math.sin(a) * 54 - 8,
          16,
          16,
        );
      }
      fx.fillStyle(hot ? 0xff7620 : warning ? 0x882f29 : 0x201729).fillCircle(x, y, 42);
      if (state === 'idle') {
        for (let j = 0; j < 8; j++) {
          const u = x - 32 + j * 8,
            v = y + Math.round(7 * Math.sin(j * 2));
          fx.fillStyle(0x6c3035).fillRect(u, v, 10, 12);
          fx.fillStyle((tick + j) % 8 === 0 ? 0xff9428 : 0xc04b2e).fillRect(u, v + 3, 8, 4);
        }
        return;
      }
      if (warning)
        fx.fillStyle(0xffe16a)
          .fillRect(x - 6, y - 28, 12, 34)
          .fillRect(x - 6, y + 13, 12, 12);
      for (let j = -2; j <= 2; j++) {
        const rise = (tick * 11 + 37 * j + 210) % 100;
        if (!warning)
          flames
            .fillStyle(j % 2 ? 0xffec68 : 0xff9428)
            .fillRect(x + j * 12 - 5, y - (hot ? rise : 6), 10, hot ? rise + 8 : 12);
      }
    });
  }
  animate(0);
  return { rocks, animate };
}
