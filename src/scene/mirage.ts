import type { Player } from '@/store/gameStore';
import type { Point } from '../../server/src/plains';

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

  // Fixed steps give all clients identical paths despite different frame
  // rates and packet arrival times. Only the controlling client moves Mira.
  advance(age: number, controlsOwner: boolean, blocked: (x: number, y: number) => boolean) {
    while ((this.tick + 1) * STEP <= Math.min(age, this.owner.character.powerUp.duration)) {
      const ms = ++this.tick * STEP;
      if (ms <= BURST && controlsOwner) {
        const x = this.owner.x + Math.cos(this.split.angle) * 8;
        const y = this.owner.y + Math.sin(this.split.angle) * 8;
        if (!blocked(x,y)) { this.owner.x = x; this.owner.y = y; }
      }
      for (const copy of this.copies) {
        if (ms % 620 === 0) copy.angle += (this.random() - 0.5) * 1.65;
        const speed = ms <= BURST ? 800 : this.owner.character.speed * 108;
        for (let attempt = 0; attempt < 8; attempt++) {
          copy.vx = Math.cos(copy.angle) * speed;
          copy.vy = Math.sin(copy.angle) * speed;
          const x = copy.body.x + copy.vx * STEP / 1000;
          const y = copy.body.y + copy.vy * STEP / 1000;
          if (!blocked(x, y)) {
            copy.body.x = x;
            copy.body.y = y;
            break;
          }
          copy.angle += Math.PI / 4;
        }
      }
    }
  }

  get bursting() { return this.tick * STEP < BURST; }
}
