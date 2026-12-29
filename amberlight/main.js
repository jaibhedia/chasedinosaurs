import * as T from 'three';
import { makeFjord } from './fjord.js';
import { runner } from './dinosaurs.js';
import { animateHands } from './hands.js';
import { swipeTime, recovery, canSave } from './duel.js';
import { makeEffects, footprints, turnMarks } from './arenaFx.js';
import { makeGrade } from './grade.js';
import { controls } from './controls.js';
import { rig } from './stride.js';
import { arena, newRound, tick, duration, modelScale, wrap } from './match.js';
import { wallTilt } from './turn.js';

import { pressure } from './pressure.js';
import { gates, bridges, bounds, tablelands, ledges, fences } from './terrain.js';
import { exitTime } from './powers.js';
import { items } from '../server/src/plains';
import { fieldFx } from './fieldFx.js';

const $ = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas');
const map = /** @type {HTMLCanvasElement} */ ($('map')).getContext('2d');
const coarse = matchMedia('(pointer:coarse)').matches;
const perf = new URLSearchParams(location.search).has('stats');
const goal = 'Hold the egg longer than Mort in 45 seconds. Grab when close. Save as his claws reach in.';
const clock = (t) => `0:${String(Math.ceil(t)).padStart(2, '0')}`;
// The radar follows the runner and shows about 110 units across.
const radarScale = 2.6;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const powerLabel = document.querySelector('#power span'),
  itemLabel = document.querySelector('#item span');
function chart(world) {
  const tile = document.createElement('canvas');
  tile.width = Math.ceil(2 * bounds.x * radarScale);
  tile.height = Math.ceil(2 * bounds.z * radarScale);
  const ctx = tile.getContext('2d');
  ctx.translate(tile.width / 2, tile.height / 2);
  ctx.scale(radarScale, radarScale);
  ctx.beginPath();
  for (const path of world.paths) {
    ctx.moveTo(path[0].x, path[0].z);
    for (const p of path) ctx.lineTo(p.x, p.z);
    ctx.closePath();
  }
  ctx.strokeStyle = '#caf9ff';
  ctx.lineWidth = 0.23;
  ctx.stroke();
  ctx.clip('evenodd');
  ctx.fillStyle = '#91b9c5';
  ctx.fillRect(-bounds.x, -bounds.z, bounds.x * 2, bounds.z * 2);
  ctx.fillStyle = '#297694';
  for (let x = -bounds.x; x < bounds.x; x += 0.25)
    for (let z = -bounds.z; z < bounds.z; z += 0.25) if (world.icy({ x, z })) ctx.fillRect(x, z, 0.31, 0.31);
  ctx.fillStyle = '#cd9556';
  for (const b of bridges) ctx.fillRect(b.x - b.width / 2, b.z - b.depth / 2, b.width, b.depth);
  // High ground: pale tops, dark cliff lines, ramps as bright strokes.
  for (const t of tablelands) {
    ctx.beginPath();
    t.shape.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
    ctx.closePath();
    ctx.fillStyle = t.icy ? 'rgba(200,240,250,.35)' : 'rgba(228,242,245,.8)';
    ctx.fill();
    ctx.strokeStyle = '#f3d68b';
    ctx.lineWidth = 0.9;
    for (const r of t.ramps) {
      ctx.beginPath();
      ctx.moveTo(r.foot.x, r.foot.z);
      ctx.lineTo(r.lip.x, r.lip.z);
      ctx.stroke();
    }
  }
  ctx.lineWidth = 0.6;
  ctx.strokeStyle = '#1f2c36';
  for (const l of [...ledges, ...fences]) {
    ctx.beginPath();
    ctx.moveTo(l.ax, l.az);
    ctx.lineTo(l.bx, l.bz);
    ctx.stroke();
  }
  return tile;
}

function hud(game, input, world) {
  const [d, m] = game.players;
  $('clock').textContent = clock(game.time);
  $('yourScore').textContent = d.score.toFixed(1);
  $('botScore').textContent = m.score.toFixed(1);
  $('blue').classList.toggle('holder', game.owner === 0);
  $('red').classList.toggle('holder', game.owner === 1);
  const { duel, owner } = game;
  const incoming = duel && !duel.result && duel.from === 0;
  const save = owner === 0 && canSave(game);
  const ready = (incoming && save) || (game.canGrab && owner === 1);
  $('grab').classList.toggle('lit', !!ready);
  $('grab').classList.toggle('spent', !ready);
  $('grab').querySelector('span').textContent =
    owner === 0 ? (d.guardCooldown ? `Save ${d.guardCooldown.toFixed(1)}s` : 'Save') : 'Grab';
  const tail = owner === 0 && game.rear;
  $('tail').classList.toggle('lit', tail);
  $('tail').classList.toggle('spent', !tail);
  $('tail').querySelector('span').textContent = d.tailCooldown
    ? `Tail ${d.tailCooldown.toFixed(1)}s`
    : 'Tail swipe';
  $('cut').classList.toggle('lit', !!d.brace);
  $('cut').classList.toggle('spent', !!d.cut);
  const wall = d.cut?.wall;
  $('cut').querySelector('span').textContent = wall
    ? wall.phase === 'landed'
      ? 'Landed'
      : 'Wall jump'
    : d.cut
      ? d.cut.launchedAt < 0
        ? 'Drifting'
        : 'Recovering'
      : d.brace
        ? 'Wall jump'
        : 'Drift';
  powerLabel.textContent = d.power
    ? `Speed ${d.power.toFixed(1)}s`
    : d.cooldown
      ? `Ready in ${Math.ceil(d.cooldown)}s`
      : 'Super Speed';
  $('power').classList.toggle('spent', d.cooldown > 0);
  $('power').classList.toggle('lit', d.power > 0);
  const item = d.held || d.active;
  itemLabel.textContent = item
    ? items[item].name + (d.active ? ` ${d.remaining.toFixed(1)}s` : '')
    : 'No item';
  $('item').classList.toggle('spent', !d.held);
  $('item').classList.toggle('lit', !!d.active);
  const e = game.field.event;
  const notice = d.freeze
    ? 'Frozen'
    : d.slow
      ? 'Quick Blast · Slowed'
      : d.warp
        ? 'Portal crossed'
        : e
          ? (e.name === 'Meteor shower' ? 'Icequake' : e.name) +
            (e.age < 0 ? ` in ${Math.ceil(-e.age / 1000)}s` : '')
          : '';
  const feedback = d.tail ? 'Tail swipe!' : d.reel > 0.2 ? 'Off balance' : notice;
  $('event').hidden = !feedback || !!duel || !!ready;
  $('event').textContent = feedback;
  $('objective').textContent =
    ['Reach the egg', 'You have it · Run!', 'Catch Mort'][game.owner + 1] +
    (game.owner >= 0 && game.lock > 0
      ? ` · ${owner === 0 ? 'Safe' : 'Protected'} ${game.lock.toFixed(1)}s`
      : '');
  map.clearRect(0, 0, 288, 288);
  map.save();
  map.translate(144, 144);
  map.rotate(-input.yaw);
  map.translate(-d.x * radarScale, -d.z * radarScale);
  const dot = (p, color, r) => {
    map.beginPath();
    map.arc(p.x * radarScale, p.z * radarScale, r, 0, Math.PI * 2);
    map.fillStyle = color;
    map.fill();
  };
  map.drawImage(world.chart, -world.chart.width / 2, -world.chart.height / 2);
  for (const gate of gates)
    dot(gate, game.field.elapsed >= game.field.state.gateUntil ? '#94ffff' : '#536d80', 5);
  for (const site of game.field.sites) if (site.item) dot(site, '#ff85d1', 4);
  dot(game.players[game.owner] ?? game.egg, '#ffce4f', 10);
  dot(m, '#ff6631', 6);
  dot(d, '#36f8ff', 6);
  map.translate(d.x * radarScale, d.z * radarScale);
  map.rotate(input.yaw);
  map.beginPath();
  map.moveTo(0, -25);
  map.lineTo(-7, -12);
  map.lineTo(7, -12);
  map.fillStyle = '#fff';
  map.fill();
  map.restore();
}

async function start() {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  const scene = new T.Scene(),
    stage = new T.Group();
  scene.add(stage);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const camera = new T.PerspectiveCamera(56, 1, 0.03, 185),
    mirror = camera.clone();
  const fjord = makeFjord(scene, renderer),
    arenaData = arena(fjord);
  const world = { ...arenaData, chart: chart(arenaData) };
  const models = await Promise.all([runner(stage, false), runner(stage, true)]);
  const hands = animateHands(camera, stage);
  scene.add(camera);
  const tracks = footprints(stage, world.ground, world.icy);
  const scrape = turnMarks(stage, world.ground);
  const poses = models.map((model, i) => rig(model, i === 1, world.ground, tracks.stamp));
  const { egg, gem, flakes } = makeEffects(stage);
  const updateField = fieldFx(stage, world, models);
  const rich = renderer.extensions.has('EXT_color_buffer_float');
  if (!rich) fjord.mirrorMap.texture.type = T.UnsignedByteType;
  const finish = rich ? makeGrade(renderer, canvas, scene) : (c) => renderer.render(scene, c);
  let pixels = coarse ? 620000 : 1360000,
    reflected = -1;
  let game = newRound(),
    state = 'ready',
    last = 0;
  const lead = new T.Vector2();
  let cameraGround = world.ground(game.players[0]),
    grade = 0,
    settle = 1;
  const crossing = $('crossing');
  const tension = pressure(coarse);
  let frames = 0,
    since = 0,
    slow = 0,
    hudTime = 0;
  const input = controls(canvas, () => state === 'playing', pause, changeView);
  function changeView() {
    input.first = !input.first;
    input.pitch = 0;
    reflected = -1;
    $('camera').textContent = input.first ? 'Chase camera' : 'First person';
  }
  function size() {
    const w = innerWidth,
      h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(pixels / (w * h))));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fjord.mirrorMap.setSize(Math.round(240 * camera.aspect), 240);
    reflected = -1;
    if (state !== 'playing') draw(0, performance.now());
  }
  function draw(dt, now) {
    const [p] = game.players;
    tension(game, dt, reduced.matches);
    const time = duration - game.time;
    let gait;
    for (const [i, m] of models.entries()) {
      const actor = game.players[i],
        // Off an edge the body carries its height; on landing it dips.
        y = world.ground(actor) + (actor.fall || 0) - 0.12 * actor.landing * (reduced.matches ? 0 : 1);
      // On a wall the body tilts about the feet, which are set against the face.
      const wall = actor.cut?.wall;
      const tilt = Math.abs(actor.roll) / wallTilt;
      // Feet on the outer face of the ice columns, which stand ~0.3 proud of the line.
      const into = wall && wall.phase !== 'landed' ? 0.1 * tilt : 0;
      m.g.position.set(actor.x - (wall?.nx ?? 0) * into, y + actor.air, actor.z - (wall?.nz ?? 0) * into);
      // Positive roll puts the feet on the runner's right, leaning the body away.
      m.g.rotation.set(0, -actor.angle, actor.roll, 'YXZ');
      const step = poses[i](actor, dt, time, game.duel, i);
      const pulse = actor.entering ? 1 - actor.entering : actor.warp / exitTime;
      if (!reduced.matches) {
        m.g.scale.setScalar(modelScale * (1 - 0.77 * pulse * pulse));
        m.g.position.y += 0.48 * pulse * pulse;
      } else m.g.scale.setScalar(modelScale);
      if (!i) crossing.style.opacity = String(pulse * (reduced.matches ? 0.25 : 0.83));
      if (!i) gait = step;
    }
    tracks.fade(time);
    scrape(p, time, dt);
    const owner = game.players[game.owner];
    if (owner) {
      // Leave the carrier's head and leading foot readable from the higher camera.
      egg.position.set(owner.x, world.ground(owner) + (owner.fall || 0) + 3.85 * modelScale, owner.z);
      const duel = game.duel;
      if (duel?.result === 'taken' && !reduced.matches) {
        const from = game.players[duel.from],
          u = T.MathUtils.smoothstep(duel.age, swipeTime, swipeTime + recovery);
        egg.position.lerp(new T.Vector3(from.x, world.ground(from) + 3.85 * modelScale, from.z), 1 - u);
        egg.position.y += 0.45 * Math.sin(u * Math.PI);
      }
      egg.scale.setScalar(0.34);
    } else {
      egg.position.set(game.egg.x, world.ground(game.egg), game.egg.z);
      egg.scale.setScalar(0.72);
    }
    gem.position.y = 0.95 + 0.09 * Math.sin(time * 4);
    egg.rotation.y = time * 0.94;
    flakes.position.set(0.31 * Math.sin(time), -(time * 0.49) % 5, 0);
    const s = Math.sin(input.yaw),
      c = Math.cos(input.yaw),
      height = world.ground(p);
    const portrait = camera.aspect < 1.16;
    // Hold the view steady through drifts and wall kicks: no footfall bob,
    // lean roll or lens change, easing back in once the runner settles.
    settle += ((p.cut || p.skid ? 0 : 1) - settle) * (1 - Math.exp(-dt * (p.cut ? 12 : 3)));
    const fov =
      (input.first ? 76 : portrait ? 74 : 56) + (reduced.matches ? 0 : p.dashLeft ? 8 : p.power ? 4 : 0);
    camera.fov += dt ? (fov - camera.fov) * (1 - Math.exp(-dt * 9)) : fov - camera.fov;
    camera.updateProjectionMatrix();
    const fp = input.first;
    const ahead = world.ground({ x: p.x + s * 2, z: p.z - c * 2 });
    grade += (T.MathUtils.clamp((ahead - height) / 2, -0.32, 0.32) - grade) * (1 - Math.exp(-dt * 7));
    let pitch = input.pitch + (fp ? 0.125 : 0.56) - grade * (fp ? 0.51 : 0.29),
      roll = 0;
    // Rise partway with a wall run or jump, without bouncing the view.
    // Follow a leap off an edge most of the way down.
    cameraGround +=
      (height + 0.6 * p.air + 0.85 * (p.fall || 0) - cameraGround) *
      (1 - Math.exp(-dt * (p.air ? 8 : p.fall ? 12 : 18)));
    if (fp) {
      // One dip per plant; lateral motion alternates with the leading foot.
      const strength = reduced.matches ? 0 : gait.amount * (1 + 0.65 * gait.drive) * settle;
      // Alternating steps sway; a bound only rises and lands.
      const sway = strength * Math.sin(p.phase * Math.PI * 2) * (1 - gait.bound);
      const impact = strength * gait.beat * (1 + 0.6 * gait.bound);
      pitch += impact * 0.012;
      roll = 0.014 * sway;
      camera.position.set(
        p.x + s * 0.14 + c * sway * 0.032,
        cameraGround + 1.91 * modelScale - impact * 0.046,
        p.z - c * 0.14 + s * sway * 0.032,
      );
    } else {
      // Let the player feel the plant and shoulder shift without steering
      // the view or moving the actual contact outline off the input line.
      // A kick or drift flips the velocity; ease the look-ahead across slowly.
      const blend = 1 - Math.exp(-dt * (settle < 1 ? 2.5 : 9));
      lead.x += (p.vx * 0.043 - lead.x) * blend;
      lead.y += (p.vz * 0.043 - lead.y) * blend;
      const weight = reduced.matches ? 0 : gait.weight * settle;
      const dip = reduced.matches ? 0 : (gait.amount * gait.beat * 0.038 + gait.launch * 0.085) * settle;
      roll = weight * 0.005;
      const distance = portrait ? 7.65 : 6.85;
      const elevation = pitch + 0.16;
      const arm = distance * Math.cos(elevation);
      camera.position.set(
        p.x - s * arm + lead.x - c * weight * 0.063,
        cameraGround + 0.46 + distance * Math.sin(elevation) - dip,
        p.z + c * arm + lead.y - s * weight * 0.063,
      );
    }
    if (!reduced.matches) {
      // A hit lurches the view with the body instead of shaking it.
      if (p.reel > 0) {
        const u = 1 - p.reel / p.reelTime;
        const thrown = T.MathUtils.smoothstep(u, 0, 0.12) * (1 - T.MathUtils.smoothstep(u, 0.3, 0.95));
        roll -= (c * p.reelX + s * p.reelZ) * 0.07 * thrown;
        pitch -= (s * p.reelX - c * p.reelZ) * 0.05 * thrown;
      }
      roll -= p.bank * (fp ? 0.02 : 0.032) * settle;
    }
    camera.rotation.set(-pitch, -input.yaw, roll, 'YXZ');
    updateField(game, camera, reduced.matches, fp);
    models[0].g.visible = !fp;
    hands(game, fp, gait, egg, reduced.matches);
    const { mirrorMap, mirrorProjection, floor, base, snowfield, focus } = fjord;
    focus.set(0, 0, 0);
    if (reflected < 0 || now - reflected > 80) {
      reflected = now;
      mirror.copy(camera, false);
      mirror.position.y = 2 * cameraGround - camera.position.y;
      const v = camera.getWorldDirection(new T.Vector3());
      v.y *= -1;
      mirror.up.set(0, -1, 0);
      mirror.lookAt(v.add(mirror.position));
      mirror.updateMatrixWorld();
      mirrorProjection.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
      camera.visible = false;
      floor.visible = base.visible = snowfield.visible = false;
      renderer.setRenderTarget(mirrorMap);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(null);
      camera.visible = true;
      floor.visible = base.visible = snowfield.visible = true;
    }
    if (!fp) camera.worldToLocal(focus.set(p.x, height + 0.46, p.z));
    finish(camera);
    if (game.duel || now - hudTime > 50 || !dt) {
      hud(game, input, world);
      hudTime = now;
    }
  }
  function stop(end) {
    state = end ? 'over' : 'paused';
    input.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    $('panel').hidden = false;
    $('hud').hidden = true;
    const [a, b] = game.players;
    const result = a.score === b.score ? 'Draw' : a.score > b.score ? 'You won!' : 'Mort won';
    $('message').textContent = end
      ? `${result} · Doux ${a.score.toFixed(1)}s — Mort ${b.score.toFixed(1)}s`
      : 'Paused · ' + goal;
    $('play').textContent = end ? 'Play again' : 'Resume';
    $('restart').hidden = end;
  }
  function pause() {
    if (state === 'playing') stop(false);
  }
  function begin(reset) {
    if (state === 'playing') return;
    if (reset) {
      game = newRound();
      input.yaw = 0.37;
      input.pitch = 0;
      lead.set(0, 0);
      cameraGround = world.ground(game.players[0]);
      grade = 0;
      reflected = -1;
    }
    state = 'playing';
    $('hud').hidden = false;
    $('panel').hidden = true;
    if (!coarse) canvas.requestPointerLock?.()?.catch(() => {});
    frames = 0;
    last = since = performance.now();
    requestAnimationFrame(loop);
  }
  const step = 1 / 90;
  function loop(now) {
    if (state !== 'playing') return;
    const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
    last = now;
    // Consume the entire frame, avoiding alternating one- and two-tick
    // camera jumps when a 60 Hz display samples a 90 Hz simulation.
    const steps = Math.ceil(dt / step);
    for (let i = 0; i < steps; i++) {
      tick(game, world, input.command(dt / steps), dt / steps);
      const player = game.players[0];
      input.yaw = wrap(input.yaw + player.viewTurn);
      if (player.gateTurn) {
        input.yaw += player.gateTurn;
        lead.set(0, 0);
        grade = 0;
        cameraGround = world.ground(player);
        reflected = -1;
      }
    }
    draw(dt, now);
    frames++;
    if (perf) performance.mark('amber-frame');
    if (now - since >= 1000) {
      const fps = (1000 * frames) / (now - since);
      $('stats').textContent = `${fps.toFixed(0)} fps · ${canvas.width}×${canvas.height}`;
      slow = fps < 32 ? slow + 1 : 0;
      if (slow >= 2 && pixels > 360000) {
        pixels = Math.max(360000, pixels * 0.69);
        size();
        slow = 0;
      }
      frames = 0;
      since = now;
    }
    if (game.time <= 0) stop(true);
    else requestAnimationFrame(loop);
  }
  addEventListener('resize', size);
  $('camera').onclick = changeView;
  $('pause').onclick = pause;
  $('play').onclick = () => begin(state !== 'paused');
  $('restart').onclick = () => begin(true);
  $('stats').hidden = !perf;
  await fjord.ready;
  size();
  $('message').textContent = goal;
  $('actions').hidden = false;
}
start().catch((error) => {
  console.error(error);
  $('message').textContent = 'Could not load the Fjord. Check that WebGL 2 is enabled and reload.';
});
