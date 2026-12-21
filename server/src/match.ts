/**
 * Server-side match state: who holds the egg, the clock, and the result.
 *
 * Clients used to decide egg ownership themselves: whoever's screen showed contact
 * broadcast "I have it now", and every other client kept whichever message arrived last.
 * Two players touching the holder in the same instant both won, and screens disagreed
 * about who had the egg and, at the buzzer, who won. Now clients only *claim*; this
 * module accepts or rejects each claim against positions the server has seen, orders the
 * accepted ones with a sequence number, and ends the match on its own clock.
 *
 * Positions are still client-reported, so this is consistency, not anti-cheat: a claim
 * is checked against where the server last heard both players were, with slack for
 * latency. See ROADMAP.md (M5) for moving the simulation itself server-side.
 */

import { collect, consume, emptyField, enterGate, gateExit, landmarks, MAGNET_REACH, ONLINE_SIZE, planPlains } from './plains';
import { activate, type Ritual } from './ruins';
import { BODY, EGG_REACH, touching } from './contact';

/** Online match length. Must match ONLINE_GAME_DURATION in src/scene/gameShared.ts. */
export const MATCH_SECONDS = 120;
export const COUNTDOWN_MS = 3000;
/**
 * Extra reach allowed for latency. Two players' last reports can each be a packet
 * (~33ms) old, at up to ~600px/s with a speed boost, plus network jitter.
 */
const LATENCY_SLACK = 65;
// Keep the longest straight-line validation limit at 120px including rounding.
const CONTACT_SLACK = EGG_REACH + LATENCY_SLACK - BODY.y - 1;
/** A fresh holder can't be robbed for this long (matches EGG_GRACE_MS). */
const GRACE_MS = 1800;
/** Minimum gap between two handoffs (matches TAG_COOLDOWN). */
const COOLDOWN_MS = 1200;
/** Positions older than this don't count as evidence of contact. */
const STALE_MS = 1500;

/**
 * Scoring for the live board and the all-time leaderboard: a point for every second with
 * the egg, 5 for each steal (taking it from another player; the first pickup off the
 * ground isn't one), 30 for holding it at the buzzer. Must match src/lib/scoring.ts.
 */
export const POINTS_PER_SECOND = 1;
export const POINTS_PER_STEAL = 5;
export const POINTS_FOR_WIN = 30;

export function matchPoints(heldMs: number, steals: number, won: boolean): number {
  return Math.floor(heldMs / 1000) * POINTS_PER_SECOND + steals * POINTS_PER_STEAL + (won ? POINTS_FOR_WIN : 0);
}

export interface Pos { x: number; y: number; t: number; invincible: boolean }

export interface EggOwner {
  ownerUserId: string | null;
  prevOwnerUserId: string | null;
  seq: number;
  /** Server time until which the new holder can't be robbed. */
  graceUntil: number;
}

export interface MatchStat {
  userId: string;
  grabs: number;
  steals: number;
  heldMs: number;
  points: number;
}

export interface MatchResult {
  winnerUserId: string | null;
  stats: MatchStat[];
}

export class Match {
  readonly startAt: number;
  readonly playAt: number;
  readonly endAt: number;
  private holder: string | null = null;
  private lastHolder: string | null = null;
  private heldSince = 0;
  private seq = 0;
  private graceUntil = 0;
  private lastTagAt = 0;
  private egg: { x: number; y: number } | null = null;
  private positions = new Map<string, Pos>();
  private grabs = new Map<string, number>();
  private steals = new Map<string, number>();
  private heldMs = new Map<string, number>();
  ended = false;
  readonly field = emptyField();
  private readonly portals: ReturnType<typeof landmarks>['portals'];
  readonly plan: ReturnType<typeof planPlains>;

  fieldAction(uid: string, action: 'collect' | 'use' | 'gate' | Ritual, index: number, now = Date.now()) {
    if (this.ended || now < this.playAt || now > this.endAt) return false;
    const t = now - this.playAt;
    if (action === 'use') return consume(this.field, uid, t);
    const pos = this.positions.get(uid);
    if (!pos || now - pos.t > STALE_MS) return false;
    if (action === 'plate' || action === 'guardian' || action === 'fountain') {
      return this.portals.length === 4 && activate(this.field, action, index, pos, uid === this.holder, t, 35);
    }
    if (action === 'gate') {
      const exit = gateExit(index, this.field.route);
      if (!enterGate(this.field, this.portals, index, pos, t, LATENCY_SLACK, uid)) return false;
      Object.assign(pos, this.portals[exit]);
      return true;
    }
    return collect(this.field, uid, index, t, pos, this.plan.points, 54 + LATENCY_SLACK);
  }

  constructor(startAt: number, mapId = 'map-1') {
    this.portals = landmarks(ONLINE_SIZE.w, ONLINE_SIZE.h, mapId === 'ruins').portals;
    this.plan = planPlains(startAt, true, ONLINE_SIZE.w, ONLINE_SIZE.h);
    this.startAt = startAt;
    this.playAt = startAt + COUNTDOWN_MS;
    this.endAt = this.playAt + MATCH_SECONDS * 1000;
  }

  report(userId: string, x: number, y: number, invincible: boolean, now = Date.now()): void {
    this.positions.set(userId, { x, y, t: now, invincible });
  }

  owner(): EggOwner {
    return { ownerUserId: this.holder, prevOwnerUserId: null, seq: this.seq, graceUntil: this.graceUntil };
  }

  /**
   * A client says `claimer` just reached the egg (on the ground, at eggX/eggY) or touched
   * its holder. Returns the new owner state if accepted, null if rejected.
   */
  claim(claimer: string, eggX: number | null, eggY: number | null, now = Date.now()): EggOwner | null {
    if (this.ended || now < this.playAt || now > this.endAt) return null;
    if (!claimer || claimer === this.holder) return null;
    const me = this.positions.get(claimer);
    // A shield only protects the holder; it doesn't stop its owner grabbing the egg
    // (their client drops the shield when they do).
    if (!me || now - me.t > STALE_MS) return null;
    const bag = this.field.bags[claimer];
    const magnet = bag?.active === 'magnet' && now - this.playAt < bag.until;
    const extra = magnet ? MAGNET_REACH : 0;

    if (this.holder === null) {
      // Every client derives the same spawn point, so the first claim tells us where it is.
      if (!this.egg && eggX !== null && eggY !== null) this.egg = { x: eggX, y: eggY };
      if (!this.egg) return null;
      if (Math.hypot(me.x - this.egg.x, me.y - this.egg.y) > EGG_REACH + LATENCY_SLACK + extra) return null;
    } else {
      if (now < this.graceUntil || now - this.lastTagAt < COOLDOWN_MS) return null;
      const h = this.positions.get(this.holder);
      if (!h || h.invincible) return null;
      if (!touching(me, h, CONTACT_SLACK + extra)) return null;
    }

    const prev = this.holder;
    if (prev) this.heldMs.set(prev, (this.heldMs.get(prev) ?? 0) + (now - this.heldSince));
    this.holder = claimer;
    this.lastHolder = claimer;
    this.heldSince = now;
    this.grabs.set(claimer, (this.grabs.get(claimer) ?? 0) + 1);
    if (prev) this.steals.set(claimer, (this.steals.get(claimer) ?? 0) + 1);
    this.seq += 1;
    this.graceUntil = now + GRACE_MS;
    this.lastTagAt = now;
    return { ownerUserId: claimer, prevOwnerUserId: prev, seq: this.seq, graceUntil: this.graceUntil };
  }

  /** Live tally for the in-match board: the current holder's run counts as it happens. */
  scores(now = Date.now()): MatchStat[] {
    const run = this.holder ? Math.max(0, Math.min(now, this.endAt) - this.heldSince) : 0;
    return this.tally(run, null);
  }

  /** Close the match. The last holder at the buzzer wins; null if nobody ever touched it. */
  finish(now = Date.now()): MatchResult {
    this.ended = true;
    const end = Math.min(now, this.endAt);
    if (this.holder) this.heldMs.set(this.holder, (this.heldMs.get(this.holder) ?? 0) + Math.max(0, end - this.heldSince));
    const winnerUserId = this.holder ?? this.lastHolder;
    return { winnerUserId, stats: this.tally(0, winnerUserId) };
  }

  /** Everyone who has touched the egg, with `run` ms added to the current holder's time. */
  private tally(run: number, winner: string | null): MatchStat[] {
    const ids = new Set([...this.grabs.keys(), ...this.heldMs.keys()]);
    return [...ids].map((userId) => {
      const heldMs = Math.round((this.heldMs.get(userId) ?? 0) + (userId === this.holder ? run : 0));
      const steals = this.steals.get(userId) ?? 0;
      return {
        userId,
        grabs: this.grabs.get(userId) ?? 0,
        steals,
        heldMs,
        points: matchPoints(heldMs, steals, userId === winner),
      };
    });
  }
}
