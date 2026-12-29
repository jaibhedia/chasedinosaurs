import * as T from 'three';
import { modelScale } from './match.js';
import { swipeTime, recovery, tailTime, tailWhip } from './duel.js';
import { crouchTime, leapTime, plantTime, stepTime } from './turn.js';
import { items } from '../server/src/plains';

// The two sculpts share a running bind pose: right foot planted and left
// foot folded underneath. Fit a three-link leg to each side of that pose.
const smooth = T.MathUtils.smoothstep;
const tau = Math.PI * 2;
const hip = [1.342, 0.211];
function bindLeg(side, mort) {
  const knee = side > 0 ? [0.914, -0.238] : [0.816, 0.24];
  const hock = side > 0 ? [0.52, 0.309] : [0.774, 0.977];
  const heel = side > 0 ? [0.114, 0.121] : [0.442, mort ? 1.485 : 1.371];
  return [hip, knee, hock, heel];
}
/** @returns {[number[],number[],number[],number[],number]} */
function legPose(swing, amount, bob, z, rise, mort, effort) {
  const lift = Math.sin(Math.PI * swing);
  const recovery = mort ? 0.25 + 0.32 * effort : 0.36 + 0.34 * effort;
  // Tuck the heel just after toe-off, then unfold before reaching forward.
  const fold = lift * lift * (1 + 0.38 * effort * Math.cos(swing * Math.PI));
  const heel = [0.1 + rise + amount * (recovery * fold + 0.07 * lift), z];
  // Fold the ankle as the foot trails back so the knee stays under the hip.
  const hock = [heel[0] + 0.426 - 0.09 * amount * lift, 0.25 + 0.71 * heel[1] + 0.13 * amount * lift];
  const pelvis = [hip[0] + bob, hip[1]];
  const dy = hock[0] - pelvis[0],
    dz = hock[1] - pelvis[1],
    len = Math.hypot(dy, dz);
  const bend = Math.sqrt(Math.max(0.033, 0.655 ** 2 - (len / 2) ** 2));
  const knee = [pelvis[0] + dy * 0.5 - (dz / len) * bend, pelvis[1] + dz * 0.5 + (dy / len) * bend];
  return [pelvis, knee, hock, heel, -amount * lift * lift * (0.44 + 0.51 * Math.cos(swing * Math.PI))];
}
function segment(bone, a, b, c, d) {
  const y = b[0] - a[0],
    z = b[1] - a[1],
    u = d[0] - c[0],
    v = d[1] - c[1];
  const len = y * y + z * z,
    r = (y * u + z * v) / len,
    s = (y * v - z * u) / len;
  bone.matrix.set(
    1,
    0,
    0,
    0,
    0,
    r,
    -s,
    c[0] - r * a[0] + s * a[1],
    0,
    s,
    r,
    c[1] - s * a[0] - r * a[1],
    0,
    0,
    0,
    1,
  );
}

// The hip and shoulder are fused into the sculpt. Diffuse the joint weights
// across connected triangles there, without softening the toes or claws.
function smoothJoints(geo, ids, weights, boneCount) {
  const pos = geo.attributes.position,
    index = geo.index.array;
  const neighbors = Array.from({ length: pos.count }, () => []);
  const values = new Float32Array(pos.count * boneCount);
  const joints = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      z = pos.getZ(i);
    if (y > 0.64 && y < 1.52 && z > -0.89 && z < 1.45) joints.push(i);
    for (let k = i * 4; k < i * 4 + 4; k++) values[i * boneCount + ids[k]] += weights[k];
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2];
    neighbors[a].push(b, c);
    neighbors[b].push(a, c);
    neighbors[c].push(a, b);
  }
  const prev = values.slice();
  for (let pass = 0; pass < 7; pass++) {
    prev.set(values);
    for (const i of joints) {
      const offset = i * boneCount,
        links = neighbors[i];
      for (let j = 0; j < boneCount; j++) {
        let sum = prev[offset + j];
        for (const n of links) sum += prev[n * boneCount + j];
        values[offset + j] = sum / (links.length + 1);
      }
    }
  }
  for (const i of joints) {
    const row = values.subarray(i * boneCount, (i + 1) * boneCount);
    let total = 0;
    for (let k = i * 4; k < i * 4 + 4; k++) {
      let best = 0;
      for (let j = 1; j < boneCount; j++) if (row[j] > row[best]) best = j;
      ids[k] = best;
      total += weights[k] = row[best];
      row[best] = 0;
    }
    for (let k = i * 4; k < i * 4 + 4; k++) weights[k] /= total;
  }
}

export function rig(model, mort, ground, stamp) {
  const { g, body, detail, soles, shade } = model;
  const bones = Array.from({ length: 14 }, () => {
    const b = new T.Bone();
    b.matrixAutoUpdate = false;
    g.add(b);
    return b;
  });
  const skeleton = new T.Skeleton(bones);
  const binds = [bindLeg(1, mort), bindLeg(-1, mort)];
  function skin(mesh) {
    const geo = mesh.geometry,
      attr = geo.attributes.position;
    const ids = new Uint16Array(attr.count * 4),
      weights = new Float32Array(attr.count * 4);
    for (let i = 0; i < attr.count; i++) {
      const x = attr.getX(i),
        y = attr.getY(i),
        z = attr.getZ(i),
        k = i * 4;
      const side = x > 0 ? 0 : 1,
        base = 1 + side * 4;
      const blend = (a, b, w) => {
        ids[k] = a;
        ids[k + 1] = b;
        weights[k] = 1 - w;
        weights[k + 1] = w;
      };
      const arm = (z < -0.4 || (z < -0.11 && Math.abs(x) > 0.521)) && Math.abs(x) > 0.32 && y < 1.45;
      if (arm) blend(0, 9 + side, 1 - smooth(y, 1.05, 1.45));
      else if (z > 0.65 && y > (side && x < -0.2 ? 1.04 : 0.91)) {
        const t = Math.min(2.999, (z - 0.65) * 1.05),
          j = Math.floor(t);
        blend(j ? 10 + j : 0, 11 + j, t - j);
      } else if (y < 1.51 && z > (side ? -0.14 : -0.44) && z < 1.61) {
        // Classify by the actual joint positions, not by original mesh order.
        const [, knee, hock, heel] = binds[side];
        if (y > knee[0] - 0.15 && z < knee[1] + 0.265) {
          const w = (1 - smooth(y, 1.07, 1.5)) * smooth(Math.abs(x), 0.09, 0.29);
          blend(0, base, w);
        } else if (y < heel[0] + 0.175) {
          blend(base + 2, base + 3, 1 - smooth(y, heel[0] + 0.006, heel[0] + 0.124));
        } else if (y < 1.035 && Math.abs(x) > 0.145) {
          const along = (z - knee[1]) / (hock[1] - knee[1]);
          if (along < 0.45) blend(base, base + 1, smooth(along, -0.09, 0.26));
          else
            blend(
              base + 1,
              base + 2,
              smooth(along, 0.84, 1.13) * (1 - smooth(y, hock[0] + 0.015, hock[0] + 0.15)),
            );
          if (y < hock[0] - 0.07) blend(base + 1, base + 2, 1 - smooth(y, hock[0] - 0.17, hock[0]));
        } else blend(0, base, smooth(Math.abs(x), 0.21, 0.36) * (1 - smooth(y, 1.09, 1.46)));
        // Keep the belly on the torso even where it touches the bent thigh.
        const belly = (1 - smooth(Math.abs(x), 0.14, 0.32)) * smooth(y, 0.74, 0.97);
        weights[k] *= 1 - belly;
        weights[k + 1] *= 1 - belly;
        weights[k + 2] = belly;
      } else blend(0, 0, 0);
    }
    if (geo.index) smoothJoints(geo, ids, weights, bones.length);
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(ids, 4));
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
    const skinned = new T.SkinnedMesh(geo, mesh.material);
    skinned.bind(skeleton, new T.Matrix4());
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    mesh.parent.add(skinned);
    mesh.removeFromParent();
  }
  skin(body);
  for (const part of [...detail.children]) skin(part);
  g.scale.setScalar(modelScale);
  let amount = 0,
    slope = 0,
    launch = 0,
    previousSpeed = 0,
    runner;
  const anchors = [null, null];
  // Smoothed copy of the scripted wall-jump pose, and how far it has taken
  // over from the stride (0 running, 1 fully scripted).
  const script = { w: 0, bob: 0, pitch: 0, arms: 0, tail: 0, z: 0.12, lift: 0, rise: 0 };
  return function pose(player, dt, time, duel, index) {
    if (runner !== player) {
      runner = player;
      anchors.fill(null);
      amount = slope = launch = previousSpeed = 0;
      Object.assign(script, { w: 0, bob: 0, pitch: 0, arms: 0, tail: 0, z: 0.12, lift: 0, rise: 0 });
    }
    const running = player.driving || !player.ice;
    const speed = player.speed;
    // A scramble is flat-out leg work even while the body is barely moving.
    const effort = Math.max((running ? 1 : 0.54) * Math.min(1, speed / 1.6), player.spin);
    amount += (effort - amount) * (1 - Math.exp(-dt * 28));
    launch = T.MathUtils.clamp(launch * Math.exp(-dt * 9) + (speed - previousSpeed) * 0.12, -0.72, 0.85);
    previousSpeed = speed;
    const t = player.phase,
      drive = player.effort * amount;
    const stride = player.stride / modelScale;
    const c = Math.cos(player.angle),
      s = Math.sin(player.angle);
    const cut = player.cut;
    // Drift: both feet brace toward the old line while the body swings round,
    // then the legs spin in place before the launch.
    const drift = cut && !cut.wall ? cut.side : 0;
    const brace = drift ? player.slide * amount : 0;
    const scramble = Math.max(player.spin, drift ? player.skid * 0.35 : 0) * amount;
    // Wall jump choreography. The caller lifts and tilts the whole model;
    // here both legs leave the stride and follow one scripted path: sink onto
    // the hind legs, spring with the legs trailing then swinging to the wall,
    // plant both feet and compress, push off trailing, gather for the landing.
    const lifted = player.air > 0.02 || player.fall > 0.05;
    const wj = cut?.wall;
    const k = wj ? cut.age - wj.phaseAt : 0;
    /** @type {{bob:number,pitch:number,arms:number,tail:number,z?:number,lift?:number,rise?:number}|null} */
    let jump = null;
    if (wj?.phase === 'crouch') {
      const c = smooth(k, 0, crouchTime);
      jump = { bob: -0.36 * c, pitch: -0.12 * c, arms: -0.55 * c, tail: 0.4 * c, z: 0.12, lift: 0, rise: 0 };
    } else if (wj?.phase === 'leap') {
      const u = Math.min(1, k / leapTime);
      jump = {
        bob: -0.36 + 0.5 * smooth(u, 0, 0.35),
        pitch: 0.24 * (1 - u),
        arms: 0.85 * smooth(u, 0, 0.5),
        tail: 0.4 * (1 - u),
        // Push back off the crouch, then swing both feet forward to the wall.
        z: 0.12 + 0.38 * smooth(u, 0, 0.3) - 0.7 * smooth(u, 0.35, 1),
        lift: 0.45 * Math.sin(Math.PI * u),
        rise: 0.05,
      };
    } else if (wj?.phase === 'plant') {
      const u = Math.min(1, k / plantTime);
      jump = {
        bob: -0.22 + 0.32 * smooth(u, 0.4, 1),
        pitch: 0,
        arms: 0.35,
        tail: 0.15,
        z: 0.05,
        lift: 0,
        rise: 0,
      };
    } else if (wj?.phase === 'air') {
      const u = Math.min(1, k / stepTime);
      jump = {
        bob: 0.1,
        pitch: 0.16 - 0.32 * u,
        arms: 0.75 - 0.9 * u,
        tail: -0.2 + 0.35 * u,
        z: 0.5 - 0.85 * smooth(u, 0.15, 1),
        lift: 0.5 - 0.3 * u,
        rise: 0.12,
      };
    } else if (wj?.phase === 'landed' && k < 0.16) {
      // Absorb the landing, then straight back into the run.
      jump = { bob: -0.24 * (1 - k / 0.16), pitch: -0.06 * (1 - k / 0.16), arms: 0, tail: 0 };
    } else if (!wj && player.fall > 0.12) {
      // Off an edge: legs trail from the take-off, then reach down for the
      // ground as the fall speeds up; arms out and tail up for balance.
      const u = Math.min(1, -player.vy / 9);
      jump = {
        bob: 0.08,
        pitch: 0.12 - 0.26 * u,
        arms: 0.7 - 0.45 * u,
        tail: -0.25 + 0.2 * u,
        z: 0.42 - 0.75 * smooth(u, 0.1, 1),
        lift: 0.48 - 0.22 * u,
        rise: 0.1,
      };
    } else if (!wj && player.landing > 0.05) {
      // Soak up the landing, harder from higher.
      jump = {
        bob: -0.36 * player.landing,
        pitch: -0.08 * player.landing,
        arms: -0.2 * player.landing,
        tail: 0.2,
      };
    }
    const scripted = jump?.z !== undefined;
    // Ease every scripted value between phases and blend the scripted legs
    // in and out of the stride, so no single frame jumps.
    const follow = 1 - Math.exp(-dt * 26);
    for (const key of ['bob', 'pitch', 'arms', 'tail'])
      script[key] += ((jump?.[key] ?? 0) - script[key]) * follow;
    if (scripted)
      for (const key of ['z', 'lift', 'rise'])
        script[key] += (jump[key] - script[key]) * (script.w < 0.02 ? 1 : follow);
    script.w += ((scripted ? 1 : 0) - script.w) * (1 - Math.exp(-dt * (scripted ? 24 : 11)));
    const blend = script.w;
    const sway = 1 - blend;
    // At speed the alternating run becomes a bound, like a cheetah's hind
    // legs: both feet strike almost together, then the body leaps. Mort keeps
    // a wider stagger, closer to a heavy half-bound.
    // The leg timing never sees the wall-jump blend (that would jump the
    // second leg through its cycle); only the body motion fades with it.
    const gait = smooth(drive, 0.3, 0.85) * (1 - scramble) * (1 - brace);
    const bound = gait * sway;
    const stagger = 0.5 - (0.5 - (mort ? 0.11 : 0.055)) * gait;
    const stance = Math.min(
      (mort ? 0.48 : 0.42) - 0.21 * gait,
      ((mort ? 1.58 : 1.28) + 0.25 * drive) / stride,
    );
    const step = (t - stance / 2) * tau;
    // u = 0 at the centre of the shared support, 0.5 at the top of the leap.
    // Push-off stretches the body (u ≈ 0.25); the legs gather under the
    // curled spine before landing (u ≈ 0.75).
    const u = (t - (stance - stagger * gait) / 2 + 2) % 1;
    const leap = Math.sin(u * tau);
    // Short compression on landing, a taller arc through the air.
    const vault = -Math.cos(u * tau);
    const jogBeat = Math.cos(step * 2);
    const beat = jogBeat + (Math.cos(u * tau) - jogBeat) * bound;
    const extend = bound * Math.max(0, leap);
    const gather = bound * Math.max(0, -leap);
    const weight = Math.cos(step) * amount * (1 - bound);
    const strike =
      duel && duel.from !== index
        ? smooth(duel.age, 0, swipeTime) * (1 - smooth(duel.age, swipeTime, swipeTime + recovery))
        : 0;
    // Tail swipe: cock the tail away, whip it hard across behind toward the
    // pursuer, overshoot and settle. Each segment lags the one before it.
    const tailV = player.tail > 0 ? 1 - player.tail / tailTime : 1;
    const whipAt = tailWhip;
    const whip = player.tail > 0 ? player.side * whipAt(tailV) : 0;
    const coil = player.tail > 0 ? smooth(tailV, 0, 0.25) * (1 - smooth(tailV, 0.45, 0.9)) : 0;
    // Hit: thrown off balance toward reelX/Z, a wobble back over the feet,
    // then the stride returns. `thrown` peaks fast and fades; `wobble`
    // swings back the other way as the runner catches itself.
    const reelU = player.reel > 0 ? 1 - player.reel / player.reelTime : 1;
    const thrown = player.reel > 0 ? smooth(reelU, 0, 0.12) * (1 - smooth(reelU, 0.3, 0.95)) : 0;
    const wobble =
      player.reel > 0 ? Math.sin(reelU * Math.PI * 2.6) * (1 - reelU) * smooth(reelU, 0.1, 0.3) : 0;
    // The hit direction in body terms: across (+ right) and along (+ forward).
    const across = c * player.reelX + s * player.reelZ,
      ahead = s * player.reelX - c * player.reelZ;
    const dive = player.dashLeft ? Math.sin((Math.PI * player.remaining * 1000) / items.dash.ms) : 0;
    // Mort sinks into a heavy plant and rocks shoulder to shoulder. Doux
    // folds the heels higher, lowers the head and tucks the arms at speed.
    const bob =
      (mort ? -0.115 * jogBeat - 0.029 * Math.cos(step * 4) : -0.086 * jogBeat) *
        amount *
        (1 - bound) *
        sway +
      bound * (vault > 0 ? (mort ? 0.24 : 0.32) * vault : (mort ? 0.1 : 0.08) * vault) -
      0.04 * drive -
      0.14 * brace -
      0.1 * scramble +
      script.bob -
      0.1 * coil -
      0.14 * thrown -
      0.085 * dive -
      0.075 * Math.abs(launch) +
      0.018 * Math.sin(time * (mort ? 2.2 : 3)) * (1 - amount);
    const sample = (x, z) => ground({ x: player.x + c * x - s * z, z: player.z + s * x + c * z });
    const incline = Math.atan2(sample(0, -0.35) - sample(0, 0.35), 0.7);
    shade.rotation.set(-Math.PI / 2 + incline, 0, Math.atan2(sample(0.3, 0) - sample(-0.3, 0), 0.6), 'ZXY');
    // The contact shadow lives on the model; a separate ground blob takes over in the air.
    shade.visible = !lifted;
    slope += (T.MathUtils.clamp(incline, -0.36, 0.36) - slope) * (1 - Math.exp(-dt * 13));
    // Load the supporting hip, then let the shoulders and tail counter-rotate.
    // Move the upper leg with the hip; the foot anchors stay in world space.
    const shift = weight * (mort ? 0.132 : 0.107) + 0.1 * player.bank * amount;
    const bank = (player.turn * 0.65 + player.bank * 3.7) * amount;
    const lean =
      bank * 0.053 +
      player.bank * 0.11 * scramble +
      // Lean back against the slide.
      drift * 0.46 * brace +
      weight * (mort ? 0.091 : 0.057) +
      0.14 * whip +
      across * (0.62 * thrown - 0.2 * wobble);
    const twist =
      Math.sin(step - 0.32) * amount * (mort ? 0.042 : 0.065) * (1 - bound) * sway -
      bank * 0.024 -
      0.3 * whip +
      across * 0.28 * thrown;
    // Nose lifts as the legs drive back, then dips as the spine curls.
    const pitch =
      slope * 0.63 +
      (mort ? -0.065 : -0.128) * drive +
      (mort ? 0.038 : 0.021) * jogBeat * amount * (1 - bound) * sway +
      (mort ? 0.1 : 0.15) * extend -
      (mort ? 0.14 : 0.2) * gather +
      0.3 * brace -
      0.16 * scramble +
      script.pitch -
      ahead * 0.38 * thrown -
      0.1 * thrown -
      0.115 * launch -
      0.13 * dive -
      0.07 * strike;
    const torso = bones[0].matrix.makeRotationFromEuler(new T.Euler(pitch, twist, -lean, 'ZXY'));
    torso.setPosition(
      shift - torso.elements[4] * hip[0],
      bob + (1 - torso.elements[5]) * hip[0],
      -torso.elements[6] * hip[0],
    );
    for (let i = 0; i < 2; i++) {
      const base = 1 + 4 * i,
        phase = (t + i * stagger) % 1;
      // A braced foot stays on the ice whatever the cycle was doing; in a
      // wall jump both feet share the scripted lift.
      const strideSwing = Math.max(0, (phase - stance) / (1 - stance)) * (1 - brace);
      const swing = strideSwing + (script.lift - strideSwing) * blend;
      const reach = (stride * stance) / 2;
      const sweep = strideSwing
        ? reach * Math.cos(Math.PI * strideSwing) +
          ((mort ? 0.17 : 0.28) + 0.2 * drive + (mort ? 0.32 : 0.46) * gait) * Math.sin(tau * strideSwing)
        : stride * phase - reach;
      const side = i ? -0.326 : 0.348;
      const outside = side * player.bank < 0;
      let z =
          0.105 + amount * sweep * (1 - 0.46 * scramble) * (1 - brace) + (outside ? 0.32 : -0.12) * scramble,
        // Braced feet splay out toward the slide.
        // Braced feet splay out toward the slide; a hit sends both feet out
        // toward it to catch the fall, the far one crossing over.
        lateral =
          scramble * (side * 0.58 - player.bank * 0.23) +
          brace * (side * 0.22 - drift * 0.42) +
          across * thrown * (0.3 + (Math.sign(side) === -Math.sign(across) ? 0.28 : 0));
      z -= ahead * 0.28 * thrown;
      // Pin the ball of the foot in the world through stance. Release it
      // early on a hard pivot rather than stretching the leg across the body.
      // A planted foot stays planted into the crouch; it lets go at take-off.
      if (
        strideSwing ||
        !running ||
        player.speed < 0.3 ||
        scramble > 0.15 ||
        brace > 0.1 ||
        lifted ||
        thrown > 0.15
      )
        anchors[i] = null;
      else if (!anchors[i]) {
        const x = player.x + modelScale * (c * side - s * (z - 0.17));
        const footZ = player.z + modelScale * (s * side + c * (z - 0.17));
        anchors[i] = { x, z: footZ };
        stamp(x, footZ, player.angle, time);
      } else {
        const dx = (anchors[i].x - player.x) / modelScale,
          dz = (anchors[i].z - player.z) / modelScale;
        const across = c * dx + s * dz - side,
          back = c * dz - s * dx + 0.17;
        if (Math.abs(across) < 0.28 && Math.abs(back - z) < 0.35) {
          lateral = across;
          z = back;
        } else anchors[i] = null;
      }
      // Off the ground the terrain no longer applies: on the wall the feet
      // sit at the body's own ground plane; in the air they tuck up.
      // Blend the stride (planted or not) into the scripted leg path.
      z += (script.z - z) * blend;
      lateral *= 1 - blend;
      const floor = lifted
        ? 0
        : (sample((side + lateral) * modelScale, (z - 0.17) * modelScale) - g.position.y) / modelScale;
      const rise = floor + script.rise * blend;
      const stepAmount = amount * (1 - 0.25 * scramble);
      const rest = binds[i],
        to = legPose(swing, stepAmount + (1 - stepAmount) * blend, bob, z, rise, mort, drive);
      soles[i].position.set(side + lateral, rise + 0.02, z - 0.17);
      soles[i].material.opacity = lifted ? 0 : 0.92 * (1 - amount * Math.sin(swing * Math.PI));
      soles[i].rotation.copy(shade.rotation);
      for (let j = 0; j < 3; j++) segment(bones[base + j], rest[j], rest[j + 1], to[j], to[j + 1]);
      bones[base].matrix.elements[12] = shift * 0.78;
      bones[base + 1].matrix.elements[12] = lateral * 0.45 + shift * 0.34;
      bones[base + 2].matrix.elements[12] = lateral;
      const foot = bones[base + 3].matrix.makeRotationX(to[4] + incline + (i ? 0.916 : 0));
      const y = foot.elements[5],
        sin = foot.elements[6];
      foot.setPosition(
        lateral,
        to[3][0] - y * rest[3][0] + sin * rest[3][1],
        to[3][1] - sin * rest[3][0] - y * rest[3][1],
      );
      // Both forearms reach together on the push and snap back on the gather.
      const arm = bones[9 + i].matrix.makeRotationX(
        -(mort ? 0.2 : 0.36) * amount * Math.cos(phase * tau - 0.3) * (1 - bound) * sway +
          (mort ? 0.5 : 0.78) * bound * leap +
          (outside ? 0.65 : -0.3) * scramble +
          // Flail on the brace, windmill through the wheel-spin, reach for a landing.
          0.85 * brace +
          0.7 * scramble * Math.sin(phase * tau * 2) +
          // Arms thrown out for balance, each a little differently.
          thrown * (0.9 + 0.45 * Math.sin(time * 19 + i * 2.2)) -
          0.35 * coil +
          script.arms -
          drive * (mort ? 0.16 : 0.48) * (1 - 0.55 * bound) +
          strike * 1.55 -
          0.45 * dive,
      );
      arm.setPosition(
        shift - twist * 0.85,
        1.4 + bob - 1.4 * arm.elements[5] - 0.85 * arm.elements[6],
        -0.85 - 1.4 * arm.elements[6] + 0.85 * arm.elements[5],
      );
    }
    for (let j = 1; j <= 3; j++) {
      const bend =
        ((Math.sin(t * tau - 0.58 * j) * (mort ? 0.085 : 0.145) * amount * (1 - 0.53 * drive) * (1 - bound) +
          Math.sin(time * 1.9) * 0.029 +
          player.turn * 0.041 -
          player.bank * (0.32 + scramble * 0.43) -
          drift * 0.55 * brace) *
          sway *
          j) /
          3 +
        // The whip, and the tail swung the other way to counter a stagger.
        ((player.tail > 0 ? player.side * whipAt(tailV - 0.05 * (j - 1)) : 0) - across * 0.9 * thrown) *
          (j / 3);
      const tail = bones[10 + j].matrix.makeRotationFromEuler(
        // The tail whips opposite the spine as a counterweight, lagging by segment.
        // A negative pitch lifts the tail, as the counterweight in a wall jump.
        new T.Euler(
          0.46 * slope -
            (script.tail * j) / 3 -
            ((0.3 * coil + 0.35 * thrown) * j) / 3 -
            0.077 * drive * Math.sin(tau * t - 0.48 * j) * (1 - bound) -
            (mort ? 0.09 : 0.13) * bound * Math.sin(u * tau - 0.55 * j),
          bend,
          0,
        ),
      );
      tail.setPosition(
        -0.58 * Math.sin(bend) + shift * (1 - j / 3),
        bob * (1 - j / 3),
        -Math.sin(0.46 * slope) * hip[0],
      );
    }
    bones.forEach((b) => (b.matrixWorldNeedsUpdate = true));
    return { amount, beat, drive, weight, launch, bound };
  };
}
