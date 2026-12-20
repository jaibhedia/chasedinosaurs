import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from './metrics';

test('client metrics weight slow frames by frame count and expire idle clients', () => {
  const samples = new Map([
    ['desktop', { at: 18000, frames: 300, slow: 0, elapsed: 5000, ping: 20 }],
    ['mobile', { at: 19000, frames: 100, slow: 80, elapsed: 5000, ping: 180 }],
    ['idle', { at: 1000, frames: 10, slow: 10, elapsed: 5000, ping: 2000 }],
  ]);
  const summary = summarize(samples, 20000);
  assert.equal(summary.reportingPlayers, 2);
  assert.equal(summary.slowFramePercent, 20);
  assert.equal(summary.fpsP10, 20);
  assert.equal(summary.pingMsP95, 180);
  assert.equal(samples.has('idle'), false);
  const empty = summarize(samples, 40000);
  assert.equal(empty.reportingPlayers, 0);
  assert.equal(empty.slowFramePercent, null);
  assert.equal(empty.fpsMedian, null);
  assert.equal(empty.pingMsP95, null);
});
