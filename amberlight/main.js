import * as T from 'three';
import { makeFjord } from './fjord.js';
import { runner, forearms } from './dinosaurs.js';
import { makeEffects, footprints } from './arenaFx.js';
import { makeGrade } from './grade.js';
import { controls } from './controls.js';
import { rig } from './stride.js';
import { arena, newRound, tick, duration, modelScale } from './match.js';
import { bounds } from './terrain.js';

const $ = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas');
const map = /** @type {HTMLCanvasElement} */ ($('map')).getContext('2d');
const energy = document.querySelector('meter');
const coarse = matchMedia('(pointer:coarse)').matches;
const perf = new URLSearchParams(location.search).has('stats');
const goal = 'Keep the golden egg longer than Mort in 45 seconds. Bump him to steal it back.';
const clock = (t) => `0:${String(Math.ceil(t)).padStart(2, '0')}`;
const radarScale = 127 / Math.hypot(bounds.x, bounds.z);

function hud(game, input, world) {
  const [d, m] = game.players;
  $('clock').textContent = clock(game.time);
  $('yourScore').textContent = d.score.toFixed(1);
  $('botScore').textContent = m.score.toFixed(1);
  $('blue').classList.toggle('holder', game.owner === 0);
  $('red').classList.toggle('holder', game.owner === 1);
  energy.value = d.energy;
  $('objective').textContent = ['Grab the egg', 'You have it · Run!', 'Tag Mort to steal'][game.owner + 1];
  map.clearRect(0, 0, 288, 288);
  map.save();
  map.translate(144, 144);
  map.rotate(-input.yaw);
  const dot = (p, color, r) => {
    map.beginPath();
    map.arc(p.x * radarScale, p.z * radarScale, r, 0, Math.PI * 2);
    map.fillStyle = color;
    map.fill();
  };
  map.strokeStyle = '#acd7dd88';
  map.strokeRect(
    -bounds.x * radarScale,
    -bounds.z * radarScale,
    2 * bounds.x * radarScale,
    2 * bounds.z * radarScale,
  );
  for (const w of world.walls) dot(w, '#88bfc7aa', w.r * radarScale);
  dot(game.players[game.owner] ?? game.egg, '#ffce4f', 14);
  dot(m, '#ff7744', 9);
  dot(d, '#77f7ff', 9);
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
    world = arena(fjord);
  const models = await Promise.all([runner(stage, false), runner(stage, true)]);
  const arms = forearms(camera);
  scene.add(camera);
  const tracks = footprints(stage, world.ground);
  const poses = models.map((model, i) => rig(model, i === 1, world.ground, tracks.stamp));
  const { egg, gem, flakes } = makeEffects(stage);
  const rich = renderer.extensions.has('EXT_color_buffer_float');
  if (!rich) fjord.mirrorMap.texture.type = T.UnsignedByteType;
  const finish = rich ? makeGrade(renderer, canvas, scene) : (c) => renderer.render(scene, c);
  let pixels = coarse ? 620000 : 1360000,
    reflected = -1;
  let game = newRound(),
    state = 'ready',
    last = 0;
  const lead = new T.Vector2();
  let cameraGround = world.ground(game.players[0]);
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
    const time = duration - game.time;
    for (const [i, m] of models.entries()) {
      const actor = game.players[i],
        y = world.ground(actor);
      m.g.position.set(actor.x, y, actor.z);
      m.g.rotation.y = -actor.angle;
      poses[i](actor, dt, time);
    }
    tracks.fade(time);
    const owner = game.players[game.owner];
    if (owner) {
      // Leave the carrier's head and leading foot readable from the higher camera.
      egg.position.set(owner.x, world.ground(owner) + 3.85 * modelScale, owner.z);
      egg.scale.setScalar(0.34);
    } else {
      egg.position.set(game.egg.x, 0, game.egg.z);
      egg.scale.setScalar(0.72);
    }
    gem.position.y = 0.95 + 0.09 * Math.sin(time * 4);
    egg.rotation.y = time * 0.94;
    flakes.position.set(0.31 * Math.sin(time), -(time * 0.49) % 5, 0);
    const s = Math.sin(input.yaw),
      c = Math.cos(input.yaw),
      height = world.ground(p);
    const portrait = camera.aspect < 1.16;
    const fov = (input.first ? 76 : portrait ? 74 : 56) + (p.boost ? 3 : 0);
    camera.fov += dt ? (fov - camera.fov) * (1 - Math.exp(-dt * 9)) : fov - camera.fov;
    camera.updateProjectionMatrix();
    const fp = input.first;
    const pitch = input.pitch + (fp ? 0.125 : 0.56);
    cameraGround += (height - cameraGround) * (1 - Math.exp(-dt * 18));
    if (fp) {
      camera.position.set(p.x + s * 0.14, cameraGround + 1.91 * modelScale, p.z - c * 0.14);
    } else {
      // Follow immediately. Only the short look-ahead and terrain height ease.
      const blend = 1 - Math.exp(-dt * 9);
      lead.x += (p.vx * 0.068 - lead.x) * blend;
      lead.y += (p.vz * 0.068 - lead.y) * blend;
      const distance = portrait ? 7.65 : 6.85;
      const elevation = pitch + 0.16;
      const arm = distance * Math.cos(elevation);
      camera.position.set(
        p.x - s * arm + lead.x,
        cameraGround + 0.46 + distance * Math.sin(elevation),
        p.z + c * arm + lead.y,
      );
    }
    camera.rotation.set(-pitch, -input.yaw, 0, 'YXZ');
    models[0].g.visible = !fp;
    arms.forEach((arm, i) => {
      const side = i ? 1 : -1;
      arm.visible = fp;
      arm.position.set(
        side * (game.owner === 0 ? 0.131 : Math.min(0.322, camera.aspect * 0.23)),
        -0.259 + Math.sin(time * 2 + p.phase * 6.28 * side) * 0.011,
        -0.353,
      );
    });
    const holding = fp && game.owner === 0;
    if (holding) {
      if (egg.parent !== camera) camera.add(egg);
      egg.position.set(0, -0.351, -0.51);
      egg.scale.setScalar(0.166);
    } else if (egg.parent !== stage) stage.add(egg);
    const { mirrorMap, mirrorProjection, floor, base, snowfield, focus } = fjord;
    focus.set(0, 0, 0);
    if (reflected < 0 || now - reflected > 80) {
      reflected = now;
      mirror.copy(camera, false);
      mirror.position.y *= -1;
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
    if (now - hudTime > 50 || !dt) {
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
    for (let i = 0; i < steps; i++) tick(game, world, input.command(dt / steps), dt / steps);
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
