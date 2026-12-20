import type { Player } from '@/store/gameStore';
import type { Point } from '../../server/src/plains';
import { BODY } from '../../server/src/contact';

export type Split = Point & { angle: number; seed: number; started: number };
type Runner = { body: Player; angle: number; vx: number; vy: number };
const STEP = 10;
const BURST = 200;

// Only the owner is a match participant. The other bodies are projections for
// rendering and perception; they never enter the roster or the egg ledger.
export class Mirage {
  readonly copies: Runner[];
  private guesses = new Map<string, Player>();
  private tick = 0;
  private chasing = false;
  private flank = 0;
  private state: number;
  private random() {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state / 4294967296;
  }

  constructor(readonly owner: Player, readonly split: Split, bots: Player[]) {
    this.state = split.seed;
    this.copies = [-1, 1].map((side, i) => ({
      body: { ...owner, id: `mirage-${owner.id}-${i}`, x: split.x, y: split.y },
      angle: split.angle + side * (1.75 + this.random() * 0.7),
      vx: 0, vy: 0,
    }));
    // Deal indistinguishable targets without replacement. A bot sticks to
    // its guess instead of recalculating against the true carrier each frame.
    const candidates = [owner, ...this.copies.map(c => c.body)];
    const pathState = this.state;
    for (const bot of bots) {
      if (bot === owner || !candidates.length) continue;
      const [target] = candidates.splice(Math.floor(this.random() * candidates.length), 1);
      this.guesses.set(bot.id, target);
    }
    // A different local bot roster must never alter the paths on a peer.
    this.state = pathState;
  }

  perceive(bot: Player, player: Player) {
    return player === this.owner ? this.guesses.get(bot.id) ?? player : player;
  }

  // A moving carrier is seen at slightly different times on each client.
  // Relay the caster's paths alongside their movement to keep bots and peers in sync.
  positions() {
    return this.copies.map(({body, vx, vy}) => [body.x, body.y, vx, vy].map(Math.round));
  }

  sync(positions: number[][], age: number) {
    if (!Array.isArray(positions) || positions.length !== 2 ||
        !positions.every(p => Array.isArray(p) && p.length === 4 && p.every(Number.isFinite))) return;
    this.copies.forEach((copy, i) => {
      [copy.body.x, copy.body.y, copy.vx, copy.vy] = positions[i];
      copy.angle = Math.atan2(copy.vy, copy.vx);
    });
    this.tick = Math.floor(age / STEP);
  }

  advance(age: number, moveOwner: ((dx: number, dy: number) => void) | undefined,
    blocked: (x: number, y: number) => boolean, target?: Point | null) {
    while ((this.tick + 1) * STEP <= Math.min(age, this.owner.character.powerUp.duration)) {
      const ms = ++this.tick * STEP;
      if (ms <= BURST && moveOwner) {
        moveOwner(Math.cos(this.split.angle) * 8, Math.sin(this.split.angle) * 8);
      }
      if (target && !this.chasing) {
        this.flank = Math.atan2(target.y - this.owner.y, target.x - this.owner.x) + Math.PI / 2;
      }
      for (const [i, copy] of this.copies.entries()) {
        const side = i === 0 ? -1 : 1;
        let speed = ms <= BURST ? 800 : this.owner.character.speed * 108;
        if (target) {
          // Stay within tag range without stacking both sprites on the carrier.
          const fx = Math.cos(this.flank), fy = Math.sin(this.flank);
          const radius = 1 / Math.max(Math.abs(fx) / BODY.x, Math.abs(fy) / BODY.y);
          const x = target.x + side * radius * fx;
          const y = target.y + side * radius * fy;
          const aim = blocked(x, y) ? target : { x, y };
          const dx = aim.x - copy.body.x, dy = aim.y - copy.body.y;
          const distance = Math.hypot(dx, dy);
          // Fan out toward the carrier, then close in without overshooting.
          const spread = ms <= BURST ? 0.65 : 0.16;
          copy.angle = Math.atan2(dy, dx) + side * spread * Math.min(1, distance / 120);
          speed = Math.min(speed, distance * 1000 / STEP);
        } else if (this.chasing) {
          copy.angle = this.split.angle + side * (1.75 + this.random() * 0.7);
        } else if (ms % 620 === 0) copy.angle += (this.random() - 0.5) * 1.65;
        const heading = copy.angle;
        for (let attempt = 0; attempt < 8; attempt++) {
          // Try both sides of a blocked line before turning back.
          copy.angle = heading + side * (attempt % 2 ? 1 : -1) * Math.ceil(attempt / 2) * Math.PI / 4;
          copy.vx = Math.cos(copy.angle) * speed;
          copy.vy = Math.sin(copy.angle) * speed;
          const x = copy.body.x + copy.vx * STEP / 1000;
          const y = copy.body.y + copy.vy * STEP / 1000;
          if (!blocked(x, y)) {
            copy.body.x = x;
            copy.body.y = y;
            break;
          }
          copy.vx = copy.vy = 0;
        }
      }
      this.chasing = !!target;
    }
  }

  get bursting() { return this.tick * STEP < BURST; }
}
