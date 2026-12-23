import * as Phaser from 'phaser';
import { creek } from './clearing';
import { iceDistance } from './fjord';
import { caughtInIce, freezeMs, icequakeEffect, planIcequake } from './icequake';
import { ruinsSignals } from './ruins';
import { stormEffect, strikeWindow } from './ruinsMagic';
import {
  activate,
  nearby,
  cooldown,
  cuts,
  fountains,
  guardians,
  closedDoors,
  warning,
  radius,
  type Ritual,
} from '../../server/src/ruins';
import { crossings, crust, deckGap, molten, riverX, ventPhase, vents } from './inferno';
import {
  collect,
  consume,
  drop,
  emptyField,
  enterGate,
  gateExit,
  gateReach,
  eventAt,
  items,
  MAGNET_REACH,
  landmarks,
  planPlains,
  type Site,
  type FieldState,
  type Item,
  type Point,
} from '../../server/src/plains';
import { usePlainsHud, itemHint, type PlainsHudState } from '@/components/PlainsHud';
import { useGameStore, type Player, type MinimapDot } from '@/store/gameStore';
import { getGameSocket } from '@/lib/socketBridge';
import { audioManager } from '@/utils/audioManager';

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const assets = [...Object.keys(items), 'glow', 'meteor', 'bamboo'];
type Strike = Point & { at: number; scale: number; frame: number; drift: number };
const mudFrame = { frameWidth: 80, frameHeight: 48 };
const instructions = {
  'Meteor shower': 'Dodge strikes and hot lava!',
  'Arcane storm': 'Dodge the violet runes!',
  Icequake: 'Dodge dark cracks! Snow is safe.',
  'Pickup rush': 'Bonus item near centre!',
  'Power surge': 'Powers recharge 2× faster!',
};
export function preloadPlains(scene: Phaser.Scene) {
  for (const key of ['magma', 'embers'])
    scene.load.spritesheet(`plains-${key}`, `${import.meta.env.BASE_URL}assets/plains/${key}.png`, {
      frameWidth: 64,
      frameHeight: 64,
    });
  scene.load.spritesheet('plains-portal', `${import.meta.env.BASE_URL}assets/plains/portal.png`, {
    frameWidth: 48,
    frameHeight: 64,
  });
  scene.load.spritesheet('plains-mud', `${import.meta.env.BASE_URL}assets/plains/mud.png`, mudFrame);
  for (const id of assets)
    scene.load.image(`plains-${id}`, `${import.meta.env.BASE_URL}assets/plains/${id}.png`);
}

export function terrain(w: number, h: number) {
  const centre = { x: w / 2, y: h / 2 };
  const mud: Point[] = [];
  for (const dx of [-1, 1])
    for (const dy of [-1, 1]) {
      for (const [x, y] of [
        [340, 215],
        [1040, 275],
        [650, 720],
        [1540, 510],
      ]) {
        if (dx === 1 && dy === -1 && x < 1540) continue; // wooded pass
        if (dx === -1 && dy === 1 && x === 1040) continue; // stream
        if (x === 1540 && dy === 1) continue; // southern forest bays
        mud.push({ x: centre.x + dx * x, y: centre.y + dy * y });
      }
    }
  return { mud };
}

interface Options {
  fjord: boolean;
  inferno: boolean;
  ruins: boolean;
  w: number;
  h: number;
  seed: number;
  online: boolean;
  roomCode: string | null;
  uid: string;
  restored?: FieldState;
  doors: (mask: number) => void;
  dash: (player: Player) => void;
  transit: (player: Player, exit: Point) => void;
  impact: (player: Player, origin: Point) => void;
  inClearing: (point: Point) => boolean;
  label: (player: Player, text: string, color: string) => void;
}

export class SummerPlains {
  private state: FieldState;
  private elapsed = 0;
  private me?: Player;
  private requestAt = -Infinity;
  private points: Site[];
  private schedule: ReturnType<typeof planPlains>['schedule'];
  private portals: Point[];
  private gates: {
    sprite?: Phaser.GameObjects.Image;
    glow: Phaser.GameObjects.Image;
    label: Phaser.GameObjects.Text;
    aura: Phaser.GameObjects.Graphics;
  }[];
  private insideGate = new Set<string>();
  private controlled: Player[] = [];
  private ground: ReturnType<typeof terrain>;
  private drops: Phaser.GameObjects.Image[];
  private radar: Phaser.GameObjects.Image[];
  private preview: Phaser.GameObjects.Text;
  private inMud = false;
  private mudMasks: Uint8ClampedArray[];
  private water: ReturnType<typeof creek>;
  private inWater = false;
  private lastEvent?: string;
  private hazards: { ground: Phaser.GameObjects.Image; rock: Phaser.GameObjects.Image }[] = [];
  private hits = new Set<string>();
  private signals?: ReturnType<typeof ruinsSignals>;
  private closed = -1;
  private attempts = new Map<string, number>();
  private strikes?: Strike[];
  private storm?: ReturnType<typeof stormEffect>;
  private quake?: ReturnType<typeof icequakeEffect>;
  private faults?: ReturnType<typeof planIcequake>;
  private craterPixels: Uint8ClampedArray;
  private stuns = new Map<string, number>();
  private prints = new Map<string, Point & { water: boolean; left: number; until: number }>();
  surge = false;

  constructor(
    private scene: Phaser.Scene,
    private opts: Options,
  ) {
    const { w, h, online, seed } = opts;
    this.state = { ...emptyField(), ...opts.restored };
    if (opts.ruins) this.signals = ruinsSignals(scene);
    // Solo snapshots from before dash may still hold the spring cap.
    const restoredBag = this.state.bags[opts.uid];
    if (restoredBag && String(restoredBag.held) === 'mushroom') restoredBag.held = 'dash';
    if (restoredBag && String(restoredBag.active) === 'mushroom') delete restoredBag.active;
    this.ground = opts.fjord || opts.inferno || opts.ruins ? { mud: [] } : terrain(w, h);
    this.water = creek(w, h);
    const plan = planPlains(seed, online, w, h);
    this.points = plan.points;
    this.schedule = plan.schedule;
    this.portals = landmarks(
      w,
      h,
      opts.ruins ? 'ruins' : opts.fjord ? 'fjord' : opts.inferno ? 'inferno' : 'map-1',
    ).portals;
    if (!opts.fjord)
      for (const p of this.portals) scene.add.ellipse(p.x, p.y + 21, 60, 12, 0x472d15, 0.35).setDepth(-4);
    const arch = opts.inferno || opts.fjord;
    this.gates = this.portals.map((p) => ({
      sprite: arch
        ? undefined
        : scene.add
            .image(p.x, p.y, opts.ruins ? 'ruins-gate' : 'plains-portal')
            .setOrigin(0.5, opts.ruins ? 96 / 112 : 0.92)
            .setScale(2)
            .setDepth(-3),
      glow: scene.add
        .image(p.x, p.y - 48, 'plains-glow')
        .setScale(2)
        .setDepth(arch ? p.y + 0.1 : -3.5)
        .setBlendMode(Phaser.BlendModes.ADD),
      aura: scene.add.graphics({ x: p.x, y: p.y }).setDepth(arch ? p.y + 0.2 : -2.5),
      label: scene.add
        .text(p.x, p.y + (opts.ruins || opts.fjord || opts.inferno ? 78 : 34), '', {
          fontFamily: 'VT323',
          fontSize: '18px',
          color: '#ffe29a',
          stroke: '#472916',
          strokeThickness: 5,
        })
        .setOrigin(0.5, 0)
        .setDepth(-2),
    }));
    // Cache the individual silhouettes once, avoiding texture reads during movement.
    const canvas = document.createElement('canvas');
    canvas.width = mudFrame.frameWidth;
    canvas.height = mudFrame.frameHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    this.mudMasks = this.ground.mud.map((p, i) => {
      const { frame } = scene.add.image(p.x, p.y, 'plains-mud', i).setScale(3).setDepth(-5);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        frame.source.image as HTMLImageElement,
        frame.cutX,
        frame.cutY,
        canvas.width,
        canvas.height,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    });
    canvas.width = 512;
    canvas.height = 64;
    ctx.drawImage(scene.textures.get('plains-magma').getSourceImage() as HTMLImageElement, 0, 0);
    this.craterPixels = ctx.getImageData(0, 0, 512, 64).data;
    this.drops = this.points.map((p) =>
      scene.add
        .image(p.x, p.y, 'plains-pepper')
        .setScale(3)
        .setVisible(false)
        .setDepth(p.y + 10),
    );
    this.radar = this.points.map((p) =>
      scene.add.image(p.x, p.y, 'plains-pepper').setScale(2).setDepth(9000).setVisible(false),
    );
    this.preview = scene.add
      .text(0, 0, '', {
        fontFamily: 'VT323',
        fontSize: '20px',
        color: '#fff5ce',
        stroke: '#211829',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0)
      .setDepth(7900)
      .setVisible(false);
    const socket = online ? getGameSocket() : null;
    const sync = () => socket?.emit('plains', { seed, roomCode: opts.roomCode, action: 'sync' });
    const receive = (msg: {
      seed: number;
      field: FieldState;
      recharge?: string;
      transit?: { uid: string; index: number; route?: number };
    }) => {
      if (msg.seed !== seed) return;
      const old = this.state.bags[opts.uid];
      this.state = msg.field;
      if (msg.recharge) {
        const p = this.controlled.find((q) => (q.id === 'player' ? opts.uid : q.userId) === msg.recharge);
        if (p) this.recharge(p);
      }
      const trip = msg.transit;
      if (trip) {
        const exit = gateExit(trip.index, trip.route);
        this.riftBurst(trip.index, exit);
        const p = this.controlled.find((q) => (q.id === 'player' ? opts.uid : q.userId) === trip.uid);
        if (p) this.travel(p, trip.index, exit);
      }
      const next = this.state.bags[opts.uid];
      if (next?.held && !old?.held) this.acquired(next.held);
      if (old?.held && next?.active && !next.held && next.until > this.elapsed) this.apply(next.active);
    };
    socket?.on('plains', receive);
    socket?.on('connect', sync);
    sync();
    window.addEventListener('plains-use', this.use);
    scene.events.once('shutdown', () => {
      socket?.off('plains', receive);
      socket?.off('connect', sync);
      window.removeEventListener('plains-use', this.use);
      usePlainsHud.setState({}, true);
    });
  }

  snapshot() {
    return { seed: this.opts.seed, field: this.state };
  }

  private acquired(item: Item) {
    if (this.me) this.opts.label(this.me, items[item].name.toUpperCase(), '#ffc93c');
    audioManager.play('beep');
  }

  private apply(item: Item) {
    if (!this.me) return;
    if (item === 'dash') this.opts.dash(this.me);
    audioManager.play('power-use');
  }

  use = () => {
    const store = useGameStore.getState();
    if (!this.me || this.stunned(this.me) || store.paused || store.gamePhase !== 'playing') return;
    const { online, roomCode, seed, uid } = this.opts;
    const bag = this.state.bags[uid];
    if (!bag?.held || bag.until > this.elapsed) return;
    if (online) {
      const socket = getGameSocket();
      if (socket?.connected) socket.emit('plains', { roomCode, seed, action: 'use' });
    } else if (consume(this.state, uid, this.elapsed)) this.apply(bag.held);
  };

  active(p: Player) {
    const bag = this.state.bags[p.id === 'player' ? this.opts.uid : (p.userId ?? '')];
    return bag?.until > this.elapsed ? bag.active : undefined;
  }

  reach(p: Player) {
    return this.active(p) === 'magnet' ? MAGNET_REACH : 0;
  }

  private travel(p: Player, index: number, exit: number) {
    if (!this.opts.online) this.riftBurst(index, exit);
    this.insideGate.add(p.id);
    this.opts.transit(p, this.portals[exit]);
  }

  private riftBurst(index: number, exit: number) {
    this.portals.forEach((p, i) => {
      if (i !== index && i !== exit) return;
      const entering = i === index;
      const flare = this.scene.add
        .image(p.x, p.y - 42, 'plains-glow')
        .setDepth(7800)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(entering ? 1.4 : 0.2, 1.7);
      this.scene.tweens.add({
        targets: flare,
        scaleX: entering ? 0.1 : 2.2,
        alpha: 0,
        duration: 210,
        onComplete: () => flare.destroy(),
      });
      for (let n = 0; n < 12; n++) {
        const a = (n * Math.PI) / 6,
          dx = 62 * Math.cos(a),
          dy = 51 * Math.sin(a);
        const mote = this.scene.add
          .rectangle(
            p.x + (entering ? dx : 0),
            p.y - 32 + (entering ? dy : 0),
            10,
            3,
            n % 2 ? 0xffecac : 0xffa436,
          )
          .setRotation(a)
          .setDepth(7801);
        this.scene.tweens.add({
          targets: mote,
          x: p.x + (entering ? 0 : dx),
          y: p.y - 32 + (entering ? 0 : dy),
          alpha: 0,
          duration: 230,
          onComplete: () => mote.destroy(),
        });
      }
    });
  }

  private gateColor(index: number) {
    if (this.opts.fjord) return '#1947a4';
    if (!this.opts.ruins) return '#ffa63a';
    return index === 0 || gateExit(index, this.state.route) === 0 ? '#65fff2' : '#ff9bff';
  }

  private updateGates(t: number) {
    const remaining = Math.max(0, Math.ceil((this.state.gateUntil - t) / 1000));
    this.gates.forEach(({ sprite, label, aura, glow }, i) => {
      const color = this.gateColor(i);
      const tint = this.opts.ruins ? parseInt(color.slice(1), 16) : 0xffffff;
      sprite?.setTint(remaining ? 0x716b80 : tint);
      glow.setTint(this.opts.fjord ? 0x5bcfff : this.opts.inferno ? 0xff6021 : tint);
      sprite
        ?.setFrame(remaining ? 0 : Math.floor(t / 105) % 16)
        .setY(this.portals[i].y + (this.opts.ruins ? 0 : Math.round(4 * Math.sin(t / 410))));
      const destination = ['← West gate', 'East gate →', '↑ North gate', '↓ South gate'][
        gateExit(i, this.state.route)
      ];
      if (this.opts.ruins) label.setColor(color);
      label.setText(remaining ? `${remaining}s` : destination);
      aura.clear();
      glow.setAlpha(remaining ? 0 : 0.4 + 0.13 * Math.sin(t / 490));
      if (remaining) return;
      if (this.opts.ruins && this.me && this.active(this.me) === 'feather') {
        aura.lineStyle(3, tint, 0.7).strokeCircle(0, 0, gateReach(true, 'feather'));
      }
      const tick = Math.floor(t / 85);
      // Wisps drifting off the fracture.
      for (let n = 0; n < 16; n++) {
        const rise = (tick + 13 * n) % 59;
        const x = (n % 2 ? -1 : 1) * Math.round(21 + 5 * Math.sin(n + tick / 8)) * 2;
        const y = 12 - rise * 2;
        aura.fillStyle(
          this.opts.ruins ? tint : this.opts.fjord ? 0xceffff : n % 3 ? 0xfff4ba : 0xffb638,
          Math.sin((Math.PI * rise) / 59),
        );
        aura.fillRect(x, y, 2, 2);
        if ((rise + n) % 31 < 3) aura.fillRect(x - 2, y, 6, 2).fillRect(x, y - 2, 2, 6);
      }
    });
    for (const p of this.controlled) {
      if (this.stunned(p)) continue;
      const reach = gateReach(this.opts.ruins, this.active(p));
      const index = this.portals.findIndex((g) => distance(g, p) <= reach);
      if (index < 0) {
        this.insideGate.delete(p.id);
        continue;
      }
      // Trigger on entry only. A dino waiting on the exit never bounces back.
      if (this.insideGate.has(p.id)) continue;
      this.insideGate.add(p.id);
      if (remaining) continue;
      const { online, seed, roomCode } = this.opts;
      if (online) {
        const socket = getGameSocket();
        if (socket?.connected)
          socket.emit('plains', {
            seed,
            roomCode,
            action: 'gate',
            index,
            bot: p.isBot ? p.userId : undefined,
          });
      } else {
        const exit = gateExit(index, this.state.route);
        if (enterGate(this.state, this.portals, index, p, t, 0, p.id)) this.travel(p, index, exit);
      }
    }
  }

  private onMud(p: Point) {
    const { frameWidth: w, frameHeight: h } = mudFrame;
    return this.ground.mud.some((m, i) => {
      const x = Math.floor((p.x - m.x) / 3 + w / 2),
        y = Math.floor((p.y + 22 - m.y) / 3 + h / 2);
      if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) return false;
      // Ignore detached flecks and the grass fringe at the edge.
      const alpha = (offset: number) => this.mudMasks[i][4 * (y * w + x + offset) + 3];
      return !!(alpha(0) && alpha(-2) && alpha(2) && alpha(-2 * w) && alpha(2 * w));
    });
  }

  wading(x: number, y: number) {
    return !this.opts.fjord && !this.opts.inferno && !this.opts.ruins && this.water.wet(x, y + 22); // sprite's feet
  }

  private trail(p: Player, t: number) {
    const snow = this.opts.fjord && !this.skating(p);
    if (snow && !this.prints.has(p.id)) {
      this.prints.set(p.id, { x: p.x, y: p.y, water: false, left: 6, until: t + 3000 });
      return;
    }
    if (this.opts.fjord && !snow) {
      this.prints.delete(p.id);
      return;
    }
    const water = this.wading(p.x, p.y);
    if (water || this.onMud(p)) {
      this.prints.set(p.id, { x: p.x, y: p.y, water, left: 3, until: t + 1600 });
      return;
    }
    const mark = this.prints.get(p.id);
    if (!mark) return;
    const d = distance(mark, p);
    if (t >= mark.until || d > 145) {
      this.prints.delete(p.id);
      return;
    }
    if (d < 36) return;
    const angle = Math.atan2(p.y - mark.y, p.x - mark.x);
    const side = mark.left % 2 ? 8 : -8;
    const foot = this.scene.add
      .graphics({ x: p.x - side * Math.sin(angle), y: p.y + 22 + side * Math.cos(angle) })
      .setRotation(angle)
      .setDepth(-3.8)
      .setAlpha(snow ? 0.65 : 0.28 * mark.left);
    foot
      .fillStyle(snow ? 0x4e8ca5 : mark.water ? 0x4baeb9 : 0x704129)
      .fillRect(-6, -4, 9, 9)
      .fillRect(3, -2, 6, 4)
      .fillRect(3, -7, 4, 4)
      .fillRect(3, 4, 4, 4)
      .fillRect(-11, 3, 3, 3);
    foot.fillStyle(snow || mark.water ? 0xc5f8fc : 0xc08546).fillRect(-4, -3, 5, 2);
    this.scene.tweens.add({
      targets: foot,
      alpha: 0,
      duration: snow ? 2400 : 1050,
      onComplete: () => foot.destroy(),
    });
    mark.x = p.x;
    mark.y = p.y;
    if (!--mark.left) this.prints.delete(p.id);
  }

  stunRemaining(p: Player) {
    return (this.stuns.get(p.id) ?? -Infinity) - this.elapsed;
  }

  // Send one match-clock deadline, even for an otherwise idle runner.
  freezeUntil(p: Player) {
    if (this.opts.fjord && this.stunned(p)) return this.stuns.get(p.id);
  }

  syncFreeze(p: Player, until: unknown) {
    if (this.opts.fjord && typeof until === 'number' && Number.isFinite(until) && until > this.elapsed)
      this.stuns.set(p.id, Math.min(until, this.elapsed + freezeMs));
  }

  stunned(p: Player) {
    return this.stunRemaining(p) > 0;
  }

  private skating(p: Player) {
    return this.opts.fjord && iceDistance(p.x - this.opts.w / 2, p.y + 22 - this.opts.h / 2) < 0;
  }

  drifting(p: Player) {
    return this.skating(p) && this.active(p) !== 'feather';
  }

  speed(p: Player) {
    const item = this.active(p);
    const boost = item === 'pepper' && !p.speedBoostActive ? 1.35 : 1;
    if (this.opts.fjord) return this.skating(p) ? boost * 1.3 : boost;
    if (this.opts.inferno) return this.inLava(p) ? boost * 0.42 : boost;
    if (this.wading(p.x, p.y)) return boost * 0.35;
    if (item === 'feather') return boost;
    const muddy = this.onMud(p);
    return boost * (muddy ? (p.character.spriteId === 'tard' ? 0.9 : 0.65) : 1);
  }

  markers(): MinimapDot[] {
    const dots: MinimapDot[] = this.portals.map((p, i) => ({
      ...p,
      color: this.elapsed < this.state.gateUntil ? '#796449' : this.gateColor(i),
      kind: 'portal',
    }));
    if (this.opts.inferno && crust(this.elapsed) !== 'hot') {
      for (const p of crossings)
        dots.unshift({
          ...p,
          kind: 'crossing',
          color: crust(this.elapsed) === 'breaking' ? '#ffca5e' : '#cfbeab',
        });
      if (deckGap(this.elapsed) > 0)
        for (const side of [-1, 1]) {
          dots.unshift({
            x: this.opts.w / 2 + side * riverX(0),
            y: this.opts.h / 2,
            kind: 'crossing',
            color: '#ff8125',
          });
        }
    }
    for (const d of this.drops)
      if (d.visible) dots.push({ x: d.x, y: d.y, color: '#5fcde4', kind: 'pickup' });
    return dots;
  }

  private inLava(p: Player) {
    return molten(p.x, p.y + 22, this.elapsed) && this.active(p) !== 'feather';
  }

  private updateVents(t: number, players: Player[]) {
    vents.forEach((vent, i) => {
      if (ventPhase(t, i) !== 'eruption') return;
      for (const p of players) {
        if (distance(p, vent) > 60 || p.isInvincible || this.active(p) === 'shell' || this.stunned(p))
          continue;
        const key = `vent:${i}:${Math.floor((t + (i % 4) * 2400) / 9600)}:${p.id}`;
        if (this.hits.has(key)) continue;
        this.hits.add(key);
        this.stuns.set(p.id, t + 550);
        this.opts.impact(p, vent);
        this.opts.label(p, 'ERUPTION!', '#ffb455');
      }
    });
  }

  private recharge(p: Player) {
    p.powerUpCooldown = 0;
    p.powerUpReady = true;
    useGameStore.getState().updatePlayer(p.id, { powerUpCooldown: 0, powerUpReady: true });
    this.opts.label(p, 'POWER READY', '#91ffef');
    if (p === this.me) audioManager.play('beep');
  }

  private updateRuins(t: number, players: Player[]) {
    const { online, seed, roomCode } = this.opts;
    const trigger = (action: Ritual, index: number, p: Player) => {
      if (
        t < (this.state.ruins?.[action][index] ?? -Infinity) + cooldown[action] ||
        !nearby(action, index, p)
      )
        return;
      if (online) {
        const key = `${action}:${index}`;
        if (t < (this.attempts.get(key) ?? -Infinity)) return;
        this.attempts.set(key, t + 250);
        getGameSocket()?.emit('plains', {
          action,
          index,
          seed,
          roomCode,
          bot: p.isBot ? p.userId : undefined,
        });
      } else if (activate(this.state, action, index, p, !!p.hasEgg, t) && action === 'fountain')
        this.recharge(p);
    };
    for (const p of this.controlled) {
      if (p.hasEgg) guardians.forEach((_, i) => trigger('guardian', i, p));
      if (this.stunned(p)) continue;
      cuts.forEach((_, i) => trigger('plate', i, p));
      if ((p.powerUpCooldown ?? 0) > 0) fountains.forEach((_, i) => trigger('fountain', i, p));
    }
    const state = this.state.ruins;
    const mask = closedDoors(state, t, players, Math.max(0, this.closed));
    if (mask !== this.closed) {
      this.closed = mask;
      this.opts.doors(mask);
    }
    this.signals!(t, state, mask, players);
    guardians.forEach((origin, i) => {
      const at = state?.guardian[i];
      if (at == null || t < at + warning || t > at + warning + 300) return;
      const key = `slam:${i}:${at}`;
      if (this.hits.has(key)) return;
      this.hits.add(key);
      for (const p of this.controlled) {
        if (distance(origin, p) > radius || p.isInvincible || this.active(p) === 'shell') continue;
        this.stuns.set(p.id, t + 400);
        this.opts.impact(p, origin);
        this.opts.label(p, 'SLAM!', '#ffb455');
      }
    });
  }

  update(t: number, me: Player | undefined, controlled: Player[], players: Player[]) {
    this.elapsed = t;
    this.me = me;
    const { uid, seed, online, roomCode } = this.opts;
    this.controlled = controlled;
    if (this.signals) this.updateRuins(t, players);
    this.updateGates(t);
    const event = eventAt(this.schedule, t);
    if (event && this.lastEvent !== event.name) audioManager.play('beep');
    this.lastEvent = event?.name;
    this.surge = event?.name === 'Power surge' && event.age >= 0;
    const shower = this.schedule.find((e) => e.name === 'Meteor shower');
    if (shower) {
      const age = t - shower.start;
      if (this.opts.fjord) this.icequake(age, controlled);
      else this.meteors(age, controlled);
    }
    if (this.opts.inferno) this.updateVents(t, controlled);
    for (const p of players) if (p.character.spriteId !== 'mira') this.trail(p, t);
    const wet = !!me && this.wading(me.x, me.y);
    if (me && wet && !this.inWater) this.opts.label(me, 'WADING · SLOW', '#baf6ec');
    this.inWater = wet;
    const muddy =
      !!me && (this.opts.inferno ? this.inLava(me) : !wet && this.active(me) !== 'feather' && this.onMud(me));
    if (me && muddy && !this.inMud)
      this.opts.label(me, this.opts.inferno ? 'LAVA · SLOW' : 'MUD · SLOW', '#ffc93c');
    this.inMud = muddy;
    let nearest = 365;
    this.preview.setVisible(false);
    this.points.forEach((p, i) => {
      const item = drop(p, i, t, this.state)?.item;
      const sprite = this.drops[i].setVisible(!!item);
      const radar = this.radar[i].setVisible(false);
      if (!item) return;
      if (sprite.texture.key !== `plains-${item}`) sprite.setTexture(`plains-${item}`);
      sprite.setY(p.y + Math.round(4 * Math.sin(t / 220 + i)));
      if (!me) return;
      const dist = distance(p, me);
      if (
        !this.state.bags[uid]?.held &&
        !this.active(me) &&
        dist > 54 &&
        dist < nearest &&
        this.scene.cameras.main.worldView.contains(p.x, p.y)
      ) {
        // Never cover a chasing dino or its overhead egg marker with a hint.
        const view = this.scene.cameras.main.worldView;
        const y = [p.y + 24, p.y - 52].find(
          (top) =>
            top > view.top + 55 &&
            top < view.bottom - 30 &&
            !players.some((q) => Math.abs(p.x - q.x) < 100 && top < q.y + 52 && top > q.y - 124),
        );
        if (y !== undefined) {
          nearest = dist;
          const hint = itemHint(item, useGameStore.getState().selectedMap?.id);
          this.preview.setText(hint).setPosition(p.x, y).setVisible(true);
        }
      }
      // Vita sees the actual item beyond the camera, not just a minimap cross.
      if (me.character.spriteId === 'vita' && dist < 850) {
        const view = this.scene.cameras.main.worldView;
        const x = Phaser.Math.Clamp(p.x, view.left + 46, view.right - 46);
        const y = Phaser.Math.Clamp(p.y, view.top + 90, view.bottom - 82);
        if (!view.contains(p.x, p.y)) radar.setTexture(`plains-${item}`).setPosition(x, y).setVisible(true);
      }
      if (
        dist > 54 ||
        this.stunned(me) ||
        this.state.bags[uid]?.held ||
        this.active(me) ||
        t - this.requestAt < 140
      )
        return;
      this.requestAt = t;
      if (online) {
        const socket = getGameSocket();
        if (socket?.connected) socket.emit('plains', { seed, roomCode, action: 'collect', index: i });
      } else if (collect(this.state, uid, i, t, me, this.points)) this.acquired(item);
    });
    const bag = this.state.bags[uid];
    const active = me && this.active(me);
    // Teach the first cycle, then only warn runners close to a crossing.
    const crossing =
      this.opts.inferno &&
      !event &&
      me &&
      ((t >= 6000 && t < 7600) ||
        (crust(t) === 'breaking' && crossings.some((point) => distance(me, point) < 350)));
    const hazard = event?.name === 'Meteor shower';
    const eventName =
      hazard && this.opts.fjord ? 'Icequake' : hazard && this.opts.ruins ? 'Arcane storm' : event?.name;
    const retracting = this.opts.inferno && t % 12000 >= 4800 && t % 12000 < 6800;
    const hud: PlainsHudState = {
      meteorWarning: hazard && event.age < 0,
      held: bag?.held,
      active,
      seconds: active ? Math.ceil((bag.until - t) / 1000) : undefined,
      banner:
        this.opts.ruins && t >= 2500 && t < 6500
          ? 'Follow matching gates'
          : event
            ? `${eventName} ${
                event.age < 0
                  ? `in ${Math.ceil(-event.age / 1000)}…`
                  : `· ${Math.ceil((9000 - event.age) / 1000)}s`
              }`
            : retracting
              ? 'Center bridges retracting!'
              : crossing
                ? crust(t) === 'breaking'
                  ? 'Lava returning!'
                  : 'Lava shortcuts open'
                : undefined,
      instruction:
        this.opts.ruins && t >= 2500 && t < 6500
          ? 'Every trip switches the pairs'
          : eventName
            ? instructions[eventName]
            : retracting
              ? 'Take the upper or lower bridge'
              : crossing
                ? 'Watch the stepping stones'
                : undefined,
      showIntro: !!me && t >= 2500 && t < (this.opts.inferno ? 6000 : 7800) && !bag?.held && !active,
    };
    const prev = usePlainsHud.getState();
    if (
      prev.banner !== hud.banner ||
      prev.showIntro !== hud.showIntro ||
      prev.active !== active ||
      prev.held !== hud.held ||
      prev.seconds !== hud.seconds
    ) {
      usePlainsHud.setState(hud);
    }
  }

  private icequake(age: number, players: Player[]) {
    if (age < 0) return;
    if (age >= 9000) {
      this.quake?.destroy();
      this.quake = undefined;
      return;
    }
    this.faults ??= planIcequake(this.opts.seed, this.opts.inClearing);
    this.quake ??= icequakeEffect(this.scene);
    this.quake.draw(this.faults, age);
    for (const p of players) {
      if (!this.skating(p) || this.stunned(p) || p.isInvincible || this.active(p) === 'shell') continue;
      const feet = { x: p.x, y: p.y + 22 };
      if (!this.faults.some((fault) => caughtInIce(fault, age, feet))) continue;
      // A freeze outlasts the eruption, so a runner cannot get hit twice.
      this.stuns.set(p.id, this.elapsed + freezeMs);
      this.opts.label(p, 'FROZEN!', '#affaff');
    }
  }

  // The clock, camera and player positions never enter the random sequence.
  private planShower() {
    const { w, h, seed } = this.opts;
    let state = seed >>> 0;
    const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
    const points: Strike[] = [];
    const count = Math.round((w * h) / 190000);
    for (let attempt = 0; attempt < count * 24 && points.length < count; attempt++) {
      const point = {
        x: Math.round(random() * w),
        y: Math.round(random() * h),
        at: 1800 + Math.floor(random() * 7200),
        scale: 3 + Math.floor(random() * 3),
        frame: Math.floor(random() * 8),
        drift: 0.25 + random() * 0.55,
      };
      if (!this.opts.inClearing(point)) continue;
      // Leave a way around simultaneous craters, even when they are large.
      if (
        points.some(
          (q) => Math.abs(q.at - point.at) < 2600 && distance(q, point) < (q.scale + point.scale) * 30 + 60,
        )
      )
        continue;
      points.push(point);
    }
    return points;
  }

  private inCrater(p: Point, crater: Strike) {
    const x = Math.floor((p.x - crater.x) / crater.scale + 32);
    const y = Math.floor((p.y - crater.y) / crater.scale + 32);
    if (x < 0 || x >= 64 || y < 0 || y >= 64) return false;
    return this.craterPixels[(y * 512 + crater.frame * 64 + x) * 4 + 3] > 0;
  }

  private meteors(age: number, players: Player[]) {
    if (age < 0) return;
    if (this.opts.ruins) {
      if (age >= 9000 + strikeWindow) {
        this.storm?.clear();
        this.storm = undefined;
        return;
      }
      this.storm ??= stormEffect(this.scene);
    }
    this.storm?.clear();
    const view = this.scene.cameras.main.worldView;
    let n = 0;
    this.strikes ??= this.planShower();
    for (const point of this.strikes) {
      const sinceHit = age - point.at;
      if (sinceHit < -1800 || sinceHit >= (this.storm ? strikeWindow : 2600)) continue;
      const reach = point.scale * 25;
      if (sinceHit >= 0) {
        for (const p of players) {
          const hit = this.storm ? distance(p, point) <= reach : this.inCrater(p, point);
          if (!hit || p.isInvincible || this.active(p) === 'shell' || this.stunned(p)) continue;
          const key = `${point.at}:${point.x}:${point.y}:${p.id}`;
          if (this.hits.has(key)) continue;
          this.hits.add(key);
          this.stuns.set(p.id, this.elapsed + 1000);
          this.opts.impact(p, point);
          if (this.storm) this.opts.label(p, 'SHOCKED!', '#dec4ff');
          else this.opts.label(p, 'STUNNED!', '#ffc93c');
        }
      }
      if (
        point.x < view.left - 160 ||
        point.x > view.right + 160 ||
        point.y < view.top - 160 ||
        point.y > view.bottom + 160
      )
        continue;
      const { x: cx, y: cy } = point;
      if (this.storm) {
        this.storm.draw(cx, cy, reach, sinceHit);
        continue;
      }
      const { ground, rock } = this.hazards[n++] ?? this.addHazard();
      const hot = sinceHit >= 0;
      const pulse = 0.88 + 0.12 * Math.cos(sinceHit / 83);
      ground
        .setTexture(hot ? 'plains-magma' : 'plains-embers', point.frame)
        .setScale(point.scale)
        .setPosition(cx, cy)
        .setVisible(true)
        .setAlpha(hot ? pulse * Math.min(1, (2600 - sinceHit) / 350) : pulse)
        .setTint(hot && sinceHit < 130 ? 0xfffda0 : 0xffffff);
      const fall = Math.max(0, -sinceHit) * 0.27;
      rock
        .setPosition(cx + fall * point.drift, cy - fall)
        .setScale(point.scale - 1)
        .setVisible(!hot);
    }
    for (; n < this.hazards.length; n++) {
      this.hazards[n].ground.setVisible(false);
      this.hazards[n].rock.setVisible(false);
    }
  }

  private addHazard() {
    const hazard = {
      ground: this.scene.add.image(0, 0, 'plains-embers').setScale(4).setDepth(-2),
      rock: this.scene.add.image(0, 0, 'plains-meteor').setScale(3).setDepth(8000),
    };
    this.hazards.push(hazard);
    return hazard;
  }
}
