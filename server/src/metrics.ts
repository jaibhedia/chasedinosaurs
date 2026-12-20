import { monitorEventLoopDelay } from 'node:perf_hooks';
import type { Socket } from 'socket.io';

type Sample = { at: number; frames: number; slow: number; elapsed: number; ping: number };
type Traffic = { messages: number; bytes: number };
const empty = (): Traffic => ({ messages: 0, bytes: 0 });

// Count encoded Engine.IO messages, including each recipient of a broadcast.
// No JSON re-serialization or payload retention on the movement path.
function count(t: Traffic, packet: { type: string; data?: unknown }) {
  if (packet.type !== 'message') return;
  t.messages++;
  const data = packet.data;
  if (typeof data === 'string') t.bytes += Buffer.byteLength(data);
  else if (ArrayBuffer.isView(data) || data instanceof ArrayBuffer) t.bytes += data.byteLength;
}

export function summarize(samples: Map<string, Sample>, now: number) {
  const fps: number[] = [], ping: number[] = [];
  let frames = 0, slow = 0;
  for (const [id, s] of samples) {
    if (now - s.at > 15_000) {
      samples.delete(id);
      continue;
    }
    fps.push(1000 * s.frames / s.elapsed);
    ping.push(s.ping);
    frames += s.frames;
    slow += s.slow;
  }
  fps.sort((a, b) => a - b);
  ping.sort((a, b) => a - b);
  const percentile = (values: number[], p: number) =>
    values.length ? Math.round(values[Math.ceil(values.length * p) - 1]) : null;
  return {
    reportingPlayers: fps.length,
    fpsMedian: percentile(fps, 0.5), fpsP10: percentile(fps, 0.1),
    pingMsMedian: percentile(ping, 0.5), pingMsP95: percentile(ping, 0.95),
    slowFramePercent: frames ? Math.round(slow * 10000 / frames) / 100 : null,
  };
}

export function createMetrics() {
  const totals = { started: 0, completed: 0, abandoned: 0, disconnects: 0, rejoins: 0 };
  const samples = new Map<string, Sample>();
  const lag = monitorEventLoopDelay({ resolution: 10 });
  lag.enable();
  let cpu = process.cpuUsage(), last = performance.now();
  let inbound = empty(), outbound = empty();
  function sample() {
    const now = performance.now(), elapsed = now - last;
    const current = process.cpuUsage();
    const used = current.user - cpu.user + current.system - cpu.system;
    const rates = (t: Traffic) => ({
      messagesPerSec: Math.round(t.messages * 1000 / elapsed),
      bytesPerSec: Math.round(t.bytes * 1000 / elapsed),
    });
    const result = {
      sampledAt: Date.now(), windowMs: Math.round(elapsed),
      cpuPercentOneCore: Math.round(used / elapsed * 10) / 100,
      rssBytes: process.memoryUsage.rss(),
      loopDelayP99Ms: Math.round(lag.percentile(99) / 1e4) / 100,
      inbound: rates(inbound), outbound: rates(outbound),
      clients: summarize(samples, now),
    };
    last = now;
    cpu = current;
    lag.reset();
    inbound = empty();
    outbound = empty();
    return result;
  }
  let latest: ReturnType<typeof sample> | null = null;
  setInterval(() => { latest = sample(); }, 5000).unref();
  return {
    totals,
    snapshot() {
      const resolved = totals.completed + totals.abandoned;
      return { totals, completionRate: resolved ? totals.completed / resolved : null, latest };
    },
    observe(socket: Socket, playing: () => boolean) {
      socket.conn.on('packet', packet => count(inbound, packet));
      socket.conn.on('packetCreate', packet => count(outbound, packet));
      socket.once('disconnect', () => samples.delete(socket.id));
      socket.on('client-performance', (s: Sample) => {
        const at = performance.now();
        if (at - (samples.get(socket.id)?.at ?? -Infinity) < 4000 || !playing() || !s) return;
        const { frames, slow, elapsed, ping } = s;
        if (![frames, slow, elapsed, ping].every(Number.isFinite) ||
            !Number.isInteger(frames) || !Number.isInteger(slow) ||
            elapsed < 4500 || elapsed > 10000 || frames < 1 || frames > elapsed / 2 ||
            slow < 0 || slow > frames || ping < 0 || ping > 3000) return;
        samples.set(socket.id, { at, frames, slow, elapsed, ping });
      });
    },
  };
}
