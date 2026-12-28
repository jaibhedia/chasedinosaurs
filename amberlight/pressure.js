import { canSave, swipeTime } from './duel.js';

// Bake the irregular hot rim once. Only the layer transforms and opacity
// change during a chase, even on the closest approach.
function fire(canvas) {
  const ctx = canvas.getContext('2d');
  let seed = 89;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let side = 0; side < 4; side++) {
    ctx.save();
    ctx.translate(480, 270);
    ctx.rotate((side * Math.PI) / 2);
    const w = side % 2 ? 540 : 960,
      h = side % 2 ? 960 : 540;
    ctx.translate(-w / 2, -h / 2);
    ctx.scale(w / 960, h / 540);
    const heat = ctx.createLinearGradient(0, 0, 0, 110);
    heat.addColorStop(0, '#ffad38');
    heat.addColorStop(0.18, '#ff4108cb');
    heat.addColorStop(0.6, '#df14033a');
    heat.addColorStop(1, '#ff260000');
    ctx.fillStyle = heat;
    for (let x = 0; x < 960; x += 12) {
      const tip = 18 + rand() ** 2 * 84,
        dx = rand() * 36 - 18;
      ctx.beginPath();
      ctx.moveTo(x - 24, 0);
      ctx.bezierCurveTo(x - 15, tip * 0.33, x + dx + 6, tip * 0.5, x + dx, tip);
      ctx.bezierCurveTo(x + dx + 10, tip * 0.53, x + 13, tip * 0.65, x + 23, 0);
      ctx.fill();
    }
    ctx.fillStyle = '#ffb339';
    for (let i = 0; i < 60; i++) {
      ctx.beginPath();
      ctx.ellipse(rand() * 960, 10 + rand() ** 2 * 67, 0.6 + rand(), rand() * 3.5, 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function pressure(coarse) {
  const danger = document.getElementById('danger'),
    embers = document.getElementById('embers');
  const release = document.getElementById('release'),
    cue = document.getElementById('cue');
  fire(embers);
  let heat = 0,
    burst = null,
    runner,
    kicked;
  return (game, dt, reduced) => {
    const { duel, owner } = game;
    if (runner !== game.players[0]) {
      runner = game.players[0];
      burst = null;
      heat = 0;
    }
    const incoming = duel && !duel.result && duel.from === 0;
    const urgent = owner === 0 && (game.canGrab || incoming);
    const target = urgent ? 1 : game.threat * 0.76;
    if (owner !== 0) heat = 0;
    else heat += (target - heat) * (1 - Math.exp(-dt * (target > heat ? 16 : 5)));
    const beat = reduced ? 0 : (1 + Math.sin(game.field.elapsed * 0.014)) * 0.5;
    danger.style.opacity = String(heat * (urgent ? 0.82 + 0.18 * beat : 0.82));
    danger.style.transform = `scale(${1 + 0.22 * (1 - heat)})`;
    embers.style.opacity = String(urgent ? 0.88 : 0.25 * heat);
    embers.style.transform = `scale(${1 + 0.074 * (1 - beat)})`;

    // Keep the outcome readable beyond the physical hand-off. Trigger the
    // release exactly once, even if the game renders several frames per tick.
    if (duel?.result && burst?.duel !== duel) {
      const won = owner === 0;
      const word =
        duel.result === 'save'
          ? won
            ? 'Saved!'
            : 'Blocked!'
          : duel.result === 'taken'
            ? won
              ? 'Grabbed!'
              : 'Stolen!'
            : won
              ? 'Escaped!'
              : 'Missed!';
      burst = { duel, word, won, until: game.field.elapsed + 740 };
      release.classList.remove('pop');
      void release.offsetWidth;
      release.classList.add('pop');
    }
    // The same pop, smaller, the instant a foot springs off a wall.
    const cut = runner.cut;
    if (cut?.kick && cut.launched && kicked !== cut) {
      kicked = cut;
      if (!duel || duel.result) {
        burst = { duel, word: 'Wall kick!', won: true, until: game.field.elapsed + 650 };
        release.classList.remove('pop');
        void release.offsetWidth;
        release.classList.add('pop');
      }
    }
    const grabbing = owner === 1 && game.canGrab;
    let label = '',
      kind = '';
    if (incoming) {
      label = duel.saved ? 'Guarding!' : canSave(game) ? 'Save now!' : 'Recovering';
      kind = duel.saved ? 'win' : canSave(game) ? 'save' : 'wait';
    } else if (grabbing) {
      label = 'Grab now!';
      kind = 'grab';
    } else if (duel && !duel.result) {
      label = 'Grabbing!';
      kind = 'wait';
    } else if (burst && game.field.elapsed < burst.until) {
      label = burst.word;
      kind = burst.won ? 'win' : 'loss';
    } else if (owner === 0 && game.near && game.lock <= 0) {
      label = 'Mort close!';
      kind = 'wait';
    }
    if (!burst || game.field.elapsed >= burst.until || incoming || grabbing) release.classList.remove('pop');
    release.hidden = !label;
    if (!label) return;
    if (cue.textContent !== label) cue.textContent = label;
    if (release.dataset.kind !== kind) release.dataset.kind = kind;
    cue.dataset.key = coarse ? 'Tap' : navigator.getGamepads?.()[0] ? 'A' : 'Q';
    if (incoming) cue.style.setProperty('--time', `${100 * (1 - duel.age / swipeTime)}%`);
  };
}
