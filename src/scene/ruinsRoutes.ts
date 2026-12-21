import type { Point } from '../../server/src/plains';

// A local steering probe can't see the far end of a canal. Rasterize the
// solid footprints once, then ask for a short visible waypoint along the
// shortest walkable route. No network or physics state lives in this grid.
export class RuinsRoutes {
  private cols: number;
  private open: Uint8Array;
  private queue: Int32Array;
  private parents: Int32Array;
  private cache = new Map<string, { until: number; point: Point }>();

  constructor(
    w: number,
    h: number,
    private blocked: (x: number, y: number) => boolean,
  ) {
    this.cols = w / 32;
    this.open = new Uint8Array(this.cols * (h / 32));
    this.queue = new Int32Array(this.open.length);
    this.parents = new Int32Array(this.open.length);
    for (let i = 0; i < this.open.length; i++) {
      const p = this.center(i);
      this.open[i] = blocked(p.x, p.y) ? 0 : 1;
    }
  }

  private center(i: number) {
    return { x: (i % this.cols) * 32 + 16, y: Math.floor(i / this.cols) * 32 + 16 };
  }

  private visible(a: Point, b: Point) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const steps = Math.ceil(Math.hypot(dx, dy) / 4);
    for (let k = 1; k <= steps; k++)
      if (this.blocked(a.x + (dx * k) / steps, a.y + (dy * k) / steps)) return false;
    return true;
  }

  steer(bot: Point & { id: string }, target: Point, now: number) {
    const prev = this.cache.get(bot.id);
    if (
      prev &&
      prev.until > now &&
      Math.hypot(bot.x - prev.point.x, bot.y - prev.point.y) > 45 &&
      this.visible(bot, prev.point)
    )
      return prev.point;
    if (this.visible(bot, target)) {
      this.cache.delete(bot.id);
      return target;
    }
    const cell = Math.floor(bot.y / 32) * this.cols + Math.floor(bot.x / 32);
    const dirs = [1, -1, this.cols, -this.cols];
    this.parents.fill(-1);
    this.queue[0] = cell;
    this.parents[cell] = cell;
    let tail = 1,
      best = cell,
      distance = Infinity;
    for (let head = 0; head < tail; head++) {
      const i = this.queue[head];
      const p = this.center(i);
      const d = (p.x - target.x) ** 2 + (p.y - target.y) ** 2;
      if (d < distance) {
        best = i;
        distance = d;
      }
      if (d <= 512) break;
      for (const step of dirs) {
        const next = i + step;
        if (!this.open[next] || this.parents[next] !== -1) continue;
        this.parents[next] = i;
        this.queue[tail++] = next;
      }
    }
    // Projected intercepts can be in water. Aim for the nearest reachable
    // bank, never a waypoint on the opposite side of an impassable edge.
    while (best !== cell) {
      const point = this.center(best);
      if (Math.hypot(point.x - bot.x, point.y - bot.y) < 360 && this.visible(bot, point)) {
        this.cache.set(bot.id, { until: now + 180, point });
        return point;
      }
      best = this.parents[best];
    }
    // At an inside corner even the first hop can cut across water.
    // Finish centering on this tile before making that turn.
    const center = this.center(cell);
    return this.open[cell] && this.visible(bot, center) ? center : target;
  }
}
