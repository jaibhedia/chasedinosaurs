import type Phaser from 'phaser';
import { cooldown, guardians, radius, warning } from '../../server/src/ruins';

// Draw one half of the carving, from the outer wingtip to the spine.
// The wings hinge out and the head lifts before the ground strike.
const wing = [
  '...........#',
  '.........##h#',
  '.......##hhs#',
  '.....##hlss#',
  '....#hlsddsl#',
  '...#hlsdppds#',
  '..#hlsdpddpss#',
  '..#lsdpdssdps#',
  '.#hldpdslssds#',
  '.#lsppslsdssd#',
  '.#ldpslsdpdsd#',
  '#hspslsdpdpds#',
  '#lspssdpsdpss#',
  '#spsldpssdpds#',
  '#spsdpssdpssd#',
  '#dpddpsdpssdd#',
  '#d##psdpsddp#',
  '##..#dpdpp##',
  '#...##pp##',
  '....#p##',
  '....##',
];
const spread = [
  '.#',
  '.#h#',
  '..#lh##',
  '...#llh###',
  '....#sllhhh##',
  '....#ddsslllh##',
  '.....#ppddssllh#',
  '.....#ppppddslhh#',
  '.....#pppddllshls#',
  '....#ppddllsdpsll#',
  '....#ddllsddpppsls#',
  '...#dllsddpppdpsls#',
  '...#llsddpppddpdsl#',
  '..#lsddppppdsdpdls#',
  '..#sddppppdsldpdsl#',
  '.#sddppppdslldpdsl#',
  '.#ddppppdslldpddsl#',
  '#ddppppdslldpddssl#',
  '####ppdslsdpddsslls#',
  '....##slsdpddsslllss#',
  '....#slsdpddssllsdsl#',
  '....#lsdppdssllsdpsls#',
  '...#sd###dssllsdppdsls#',
  '...##....#slsddppddslss#',
  '.........#lsdpppddssllss#',
  '........#sd####ddssdddsls#',
  '........##.....##sddppdss#',
  '...............#sd####dds#',
  '...............##.....###',
];
const head = [
  '...#',
  '...#h#',
  '...#hl#',
  '....#ls#..##',
  '....#hls##hl',
  '#....#llslhl',
  '#h##.#sslhls',
  '.#ls#dllhslh',
  '..#sdshhlsls',
  '...##sdllsds',
  '....#d##ssd#',
  '....#ls#eee#',
  '...#hlss###l',
  '....#ssdlhlh',
  '.....#dls#ss',
  '.....#s####d',
  '......#h#h##',
  '......#l#dss',
  '.......##ssl',
  '.........###',
];
const body = [
  '.......#######',
  '.....##hllllss',
  '....#hlsssssdd',
  '...#llssd#dddd',
  '...#lssd#slsss',
  '..#hlsddshllsl',
  '..#llsd#lsllss',
  '..#ssd#dsssddd',
  '...#sd#dssddsl',
  '..##sd#dddslls',
  '.#hl#sd#ddssds',
  '#hll#ss#dsddss',
  '#lss#ls#ddssdd',
  '#ssd#hl#dsddss',
  '.#dd#lls#dddss',
  '..##hlss#ddddd',
  '..#llslsd#d###',
  '.#hshshss#hsh#',
  '.#l#l#ls#l#l##',
  '.###########..',
];

function carve(scene: Phaser.Scene) {
  if (scene.textures.exists('stone-sentry')) return;
  const sheet = scene.textures.createCanvas('stone-sentry', 64 * 4, 52)!;
  const ctx = sheet.context;
  const ink: Record<string, string> = {
    '#': '#2b233a',
    p: '#49354e',
    d: '#51465e',
    s: '#75697a',
    l: '#a69a98',
    h: '#dec6a6',
    e: '#ffda78',
  };
  for (let frame = 0; frame < 4; frame++) {
    const mid = frame * 64 + 32;
    ink.e = ['#ffda78', '#ff692d', '#fff7ba', '#42344b'][frame];
    function stamp(rows: string[], x: number, y: number) {
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          if (row[i] === '.') continue;
          ctx.fillStyle = ink[row[i]];
          ctx.fillRect(mid - x + i, y + j, 1, 1);
          ctx.fillRect(mid + x - i - 1, y + j, 1, 1);
        }
      });
    }
    const rise = [0, 5, 9, -1][frame];
    if (rise > 0) stamp(spread, 31, 11 - rise);
    else stamp(wing, 21, 15);
    stamp(['....#######', '...#llssssd', '..#llssddds', '.#llssddssl', '#llssddssll', '#ssdddsslls'], 11, 25);
    stamp(body, 14, 29);
    stamp(head, 12, 17 - Math.min(6, rise));
    sheet.add(frame, 0, frame * 64, 0, 64, 52);
  }
  sheet.refresh();
}

// Broken, double-stranded bands. Bake the stepped pixel edges and sigils
// once; moving sparks follow the same irregular perimeter as the stonework.
function seal(scene: Phaser.Scene, key: string, reach: number, hot: boolean) {
  if (scene.textures.exists(key)) return;
  const mid = Math.ceil(reach / 2) + 10;
  const sheet = scene.textures.createCanvas(key, mid * 2, mid * 2)!;
  const ctx = sheet.context;
  const light = hot ? '#ffda86' : '#c4fff1';
  const glow = hot ? '#ff5b33' : '#40e7ce';
  const size = reach / 2;
  for (let y = -mid; y < mid; y++) {
    for (let x = -mid; x < mid; x++) {
      const a = Math.atan2(y, x);
      const r = Math.hypot(x, y);
      const d = r - size + 2 + 1.5 * Math.sin(8 * a) + Math.sin(17 * a);
      const fleck = Math.sin(x * 73 + y * 31);
      const gap = Math.cos(12 * a);
      ctx.fillStyle = glow;
      ctx.globalAlpha = hot && r < size ? 0.15 : 0;
      if (Math.abs(d) < 6) ctx.globalAlpha = (6 - Math.abs(d)) * 0.08;
      if (gap < 0.68 && Math.abs(d) < 1.3) {
        ctx.globalAlpha = 0.9;
        if (fleck > 0.1) ctx.fillStyle = light;
      } else if (gap < -0.25 && Math.abs(d + 5 + 2 * Math.cos(12 * a)) < 0.8) ctx.globalAlpha = 0.85;
      else if (Math.abs(d) < 8 && fleck > 0.993) ctx.globalAlpha = 0.7;
      if (ctx.globalAlpha) ctx.fillRect(mid + x, mid + y, 1, 1);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const x = mid + Math.round((size - 3) * Math.cos(a)),
      y = mid + Math.round((size - 3) * Math.sin(a));
    ctx.globalAlpha = 1;
    ctx.fillStyle = light;
    for (let k = -4; k <= 4; k++) {
      const w = 4 - Math.abs(k);
      ctx.fillRect(x - w, y + k, 1, 1);
      ctx.fillRect(x + w, y + k, 1, 1);
    }
    ctx.fillStyle = glow;
    ctx.fillRect(x - 1, y - 1, 3, 3);
    if (i % 3 === 0) ctx.fillRect(x, y - 7, 1, 15);
  }
  sheet.refresh();
}

export function ruinsMagic(scene: Phaser.Scene) {
  carve(scene);
  seal(scene, 'spring-seal', 136, false);
  seal(scene, 'slam-seal', radius, true);
  const sentries = guardians.map(({ x, y }) => {
    const shadow = scene.add.graphics().setDepth(-2);
    shadow.fillStyle(0x33233d, 0.42).fillEllipse(x, y, 100, 24);
    const statue = scene.add
      .image(x, y + 8, 'stone-sentry', 0)
      .setOrigin(0.5, 1)
      .setScale(3)
      .setDepth(y);
    const sigil = scene.add.image(x, y, 'slam-seal').setDepth(-1).setScale(2).setVisible(false);
    return { statue, sigil };
  });
  return (i: number, age: number, obscured: boolean) => {
    const { statue, sigil } = sentries[i];
    const awake = age < warning;
    const impact = Math.max(0, age - warning);
    const pose = awake ? (age < warning * 0.5 ? 1 : 2) : age < cooldown.guardian ? 3 : 0;
    statue.setFrame(pose).setAlpha(obscured ? 0.43 : 1);
    statue.y = guardians[i].y + 8 - (awake ? Math.round((age / warning) * 14) : 0);
    sigil
      .setVisible(impact < 300)
      .setAlpha(awake ? 0.65 + (0.35 * age) / warning : Math.max(0, 1 - impact / 300));
  };
}
