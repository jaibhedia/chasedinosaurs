import { getGameSocket } from '@/lib/socketBridge';

/** Measure actual scene updates, not Phaser's smoothed simulation delta. */
export function frameReporter() {
  let start = 0, previous = 0, frames = 0, slow = 0;
  return (now: number) => {
    if (document.hidden || !start) {
      start = previous = document.hidden ? 0 : now;
      frames = slow = 0;
      return;
    }
    frames++;
    if (now - previous > 1000 / 30) slow++;
    previous = now;
    const elapsed = now - start;
    if (elapsed < 5000) return;
    const socket = getGameSocket();
    if (socket?.connected && elapsed <= 10000) {
      const sample = { elapsed, frames, slow };
      const sent = performance.now();
      socket.timeout(3000).emit('time-sync', Date.now(), (error: unknown) => {
        if (!error && socket.connected && !document.hidden) {
          socket.volatile.emit('client-performance', { ...sample, ping: performance.now() - sent });
        }
      });
    }
    start = now;
    frames = slow = 0;
  };
}
