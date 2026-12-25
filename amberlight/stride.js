import * as T from 'three';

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
function legPose(t, amount, bob) {
  // During contact, the sole travels back exactly the distance the body
  // travels forward. Lift the heel and sweep the toes forward on recovery.
  const stance = 0.38,
    swing = Math.max(0, (t - stance) / (1 - stance));
  const lift = Math.sin(Math.PI * swing);
  const z =
    t < stance ? (t - stance / 2) * 3.25 : 0.6175 * Math.cos(Math.PI * swing) + 0.31 * Math.sin(tau * swing);
  const heel = [0.114 + amount * 0.415 * lift * lift, 0.105 + amount * z];
  const hock = [heel[0] + 0.426 - 0.09 * amount * lift, heel[1] + 0.191 + 0.18 * amount * lift];
  const pelvis = [hip[0] + bob, hip[1]];
  const dy = hock[0] - pelvis[0],
    dz = hock[1] - pelvis[1],
    len = Math.hypot(dy, dz);
  const bend = Math.sqrt(Math.max(0.033, 0.655 ** 2 - (len / 2) ** 2));
  const knee = [pelvis[0] + dy * 0.5 - (dz / len) * bend, pelvis[1] + dz * 0.5 + (dy / len) * bend];
  return [pelvis, knee, hock, heel, -amount * lift * (0.44 + 0.51 * Math.cos(swing * Math.PI))];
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

export function rig(model, mort) {
  const { g, body, detail } = model;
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
      const arm = (z < -0.47 || (z < -0.11 && Math.abs(x) > 0.521)) && Math.abs(x) > 0.32 && y < 1.45;
      if (arm) blend(0, 9 + side, 1 - smooth(y, 1.05, 1.45));
      else if (z > 0.65 && y > 0.89) {
        const t = Math.min(2.999, (z - 0.65) * 1.05),
          j = Math.floor(t);
        blend(j ? 10 + j : 0, 11 + j, t - j);
      } else if (y < 1.51 && z > -0.465 && z < 1.61) {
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
      } else blend(0, 0, 0);
    }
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
  let amount = 0;
  return function pose(player, dt, time) {
    amount += (Math.min(1, player.speed / 3) - amount) * (1 - Math.exp(-dt * 18));
    const t = player.phase;
    const bob = -Math.cos((t - 0.19) * tau * 2) * 0.054 * amount + 0.018 * Math.sin(time * 3) * (1 - amount);
    bones[0].matrix.makeTranslation(0, bob, 0);
    for (let i = 0; i < 2; i++) {
      const base = 1 + 4 * i,
        phase = (t + i * 0.5) % 1;
      const rest = binds[i],
        to = legPose(phase, amount, bob);
      for (let j = 0; j < 3; j++) segment(bones[base + j], rest[j], rest[j + 1], to[j], to[j + 1]);
      const foot = bones[base + 3].matrix.makeRotationX(to[4] + (i ? 0.916 : 0));
      const y = foot.elements[5],
        z = foot.elements[6];
      foot.setPosition(
        0,
        to[3][0] - y * rest[3][0] + z * rest[3][1],
        to[3][1] - z * rest[3][0] - y * rest[3][1],
      );
      const arm = bones[9 + i].matrix.makeRotationX(-0.37 * amount * Math.cos(phase * tau));
      arm.setPosition(
        0,
        1.4 + bob - 1.4 * arm.elements[5] - 0.85 * arm.elements[6],
        -0.85 - 1.4 * arm.elements[6] + 0.85 * arm.elements[5],
      );
    }
    for (let j = 1; j <= 3; j++) {
      const bend =
        ((Math.sin(t * tau - 0.58 * j) * 0.12 * amount + Math.sin(time * 1.9) * 0.029 + player.turn * 0.041) *
          j) /
        3;
      bones[10 + j].matrix.makeRotationY(bend).setPosition(-0.58 * Math.sin(bend), bob * (1 - j / 3), 0);
    }
    bones.forEach((b) => (b.matrixWorldNeedsUpdate = true));
  };
}
