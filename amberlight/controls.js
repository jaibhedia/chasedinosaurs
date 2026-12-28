import { wrap } from './match.js';

export function controls(canvas, active, pause, changeView) {
  const keys = new Set();
  const pad = document.querySelector('#stick'),
    thumb = pad.querySelector('i');
  const requests = new Set();
  const pressed = new Set();
  const actions = ['grab', 'power', 'item', 'tail', 'cut'];
  document.getElementById('cue').onpointerdown = () => {
    if (active()) requests.add('grab');
  };
  // The drift button is held, not tapped: track the finger until it lifts.
  let drifting;
  for (const name of actions) {
    const button = document.getElementById(name);
    button.onpointerdown = (e) => {
      if (!active()) return;
      requests.add(name);
      if (name === 'cut') {
        drifting = e.pointerId;
        button.setPointerCapture(e.pointerId);
      }
    };
    button.onclick = (e) => {
      if (!e.detail && active()) requests.add(name);
    };
  }
  const cutButton = document.getElementById('cut');
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    cutButton.addEventListener(type, (e) => {
      if (/** @type {PointerEvent} */ (e).pointerId === drifting) drifting = undefined;
    });
  let joystick,
    drag,
    axisX = 0,
    axisY = 0,
    lastX,
    lastY;
  const input = {
    yaw: 0.37,
    pitch: 0,
    first: false,
    clear() {
      keys.clear();
      requests.clear();
      pressed.clear();
      axisX = axisY = 0;
      joystick = drag = drifting = undefined;
      thumb.style.transform = '';
    },
    command(dt) {
      let turn = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
      let forward =
        Number(keys.has('KeyW') || keys.has('ArrowUp')) -
        Number(keys.has('KeyS') || keys.has('ArrowDown')) -
        axisY;
      let right = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + axisX;
      let drift = keys.has('Space') || drifting !== undefined;
      const pad = navigator.getGamepads?.()[0];
      if (pad) {
        const dead = (v) => (Math.abs(v) > 0.18 ? v : 0);
        right += dead(pad.axes[0]);
        forward -= dead(pad.axes[1]);
        turn += dead(pad.axes[2]);
        for (const [index, name] of actions.entries()) {
          if (pad.buttons[index]?.pressed) {
            if (!pressed.has(name)) requests.add(name);
            pressed.add(name);
          } else pressed.delete(name);
        }
        drift ||= !!pad.buttons[actions.indexOf('cut')]?.pressed;
      }
      input.yaw = wrap(input.yaw + turn * dt * 2.72);
      const throttle = Math.min(1, Math.hypot(right, forward));
      return {
        yaw: input.yaw,
        forward: forward < -0.2 ? -throttle : throttle,
        steer: Math.max(-1, Math.min(1, right)),
        cut: requests.delete('cut'),
        drift,
        grab: requests.delete('grab'),
        tail: requests.delete('tail'),
        power: requests.delete('power'),
        item: requests.delete('item'),
      };
    },
  };
  function look(x, y, rate) {
    input.yaw = wrap(input.yaw + x * rate);
    input.pitch = Math.min(0.59, Math.max(-0.33, input.pitch + y * rate * 0.75));
  }
  addEventListener('keydown', (e) => {
    if (!active() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Space') e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'Space') requests.add('cut');
      if (e.code === 'KeyE') requests.add('power');
      if (e.code === 'KeyQ') requests.add('item');
      if (e.code === 'KeyF') requests.add('grab');
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') requests.add('tail');
      if (e.code === 'KeyC') changeView();
      if (e.code === 'KeyP' || e.code === 'Escape') pause();
      if (e.code === 'Backquote') document.querySelector('#stats').toggleAttribute('hidden');
    }
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) pause();
  });
  document.addEventListener('mousemove', (e) => {
    if (active() && document.pointerLockElement === canvas) look(e.movementX, e.movementY, 0.0029);
  });
  // With the mouse captured, a left click grabs or saves.
  document.addEventListener('mousedown', (e) => {
    if (active() && e.button === 0 && document.pointerLockElement === canvas) requests.add('grab');
  });
  function move(e) {
    if (e.pointerId === joystick) {
      const r = pad.getBoundingClientRect();
      let x = e.clientX - r.x - r.width / 2,
        y = e.clientY - r.y - r.height / 2;
      const d = Math.hypot(x, y),
        m = d / 36;
      const throttle = m <= 0.15 ? 0 : 0.35 + 0.65 * Math.min(1, (m - 0.15) / 0.45);
      axisX = (x * throttle) / (d || 1);
      axisY = (y * throttle) / (d || 1);
      const reach = Math.min(1, 36 / (d || 1));
      thumb.style.transform = `translate(${x * reach}px,${y * reach}px)`;
    } else if (e.pointerId === drag && !document.pointerLockElement) {
      look(e.clientX - lastX, e.clientY - lastY, 0.007);
      lastX = e.clientX;
      lastY = e.clientY;
    }
  }
  for (const el of [canvas, pad]) {
    el.addEventListener('pointerdown', (e) => {
      if (!active() || document.pointerLockElement) return;
      el.setPointerCapture(e.pointerId);
      if (el === pad) joystick = e.pointerId;
      if (el === canvas) {
        drag = e.pointerId;
        lastX = e.clientX;
        lastY = e.clientY;
      }
      move(e);
    });
    el.addEventListener('pointermove', move);
    el.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId === joystick) {
        joystick = undefined;
        axisX = axisY = 0;
        thumb.style.transform = '';
      }
      if (e.pointerId === drag) drag = undefined;
    });
  }
  return input;
}
