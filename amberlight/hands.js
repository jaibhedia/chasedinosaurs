import { MathUtils } from 'three';
import { forearms } from './dinosaurs.js';
import { recovery, swipeTime } from './duel.js';

// The world marker and the carried egg are the same object. Keep it in
// the defender's hands until the grab resolves, then follow the winning claw.
export function animateHands(camera, stage) {
  const arms = forearms(camera),
    claws = forearms(camera, true);
  const { smoothstep, lerp } = MathUtils;
  return (game, fp, gait, egg, reduced) => {
    const { duel, owner } = game;
    const d = game.players[0];
    const age = duel?.age ?? 0;
    const wind = smoothstep(age, 0, swipeTime);
    const release = smoothstep(age, swipeTime, swipeTime + recovery);
    const reach = wind * (1 - release);
    const side = duel?.side ?? 1;
    const defending = duel?.from === 0;
    const taken = duel?.result === 'taken';
    const losing = defending && taken && release < 0.92;
    const catching = taken && !defending;
    const carrying = owner === 0 || losing;
    const motion = reduced ? 0 : 1;
    const width = Math.min(1, camera.aspect * 1.42);
    const toss = game.field.elapsed * 0.0038;
    const save = defending && duel.saved ? Math.sin(Math.PI * release) : 0;
    const shift = motion * (0.065 * Math.sin(toss) - side * 0.14 * save);
    const lift = motion * (0.045 * Math.cos(toss) ** 2 + 0.087 * save);
    for (const [i, arm] of arms.entries()) {
      const sign = i ? 1 : -1;
      const claw = claws[i];
      claw.visible = fp && defending && sign === side;
      arm.visible = fp;
      if (!fp) continue;
      if (claw.visible) {
        claw.position.set(
          sign * lerp(0.59 * camera.aspect, 0.171 * width, reach),
          -0.1 - 0.04 * reach,
          -0.37,
        );
        claw.rotation.set(-0.32, sign * (1.24 - 0.25 * reach), sign * 0.27);
        claw.scale.setScalar(1.23);
      }
      const swipe = !defending && sign === side ? reach : 0;
      const hold = carrying ? (catching ? release : losing ? 1 - release : 1) : 0;
      const pump = Math.sin(d.phase * 2 * Math.PI);
      const swing = motion * gait.amount * pump * (sign + (1 - sign) * (gait.bound ?? 0));
      const x = lerp(
        Math.min(0.315, camera.aspect * 0.204),
        0.113 * width + sign * shift * 0.55 * width,
        hold,
      );
      arm.position.set(
        sign * lerp(x, 0.12 * width, swipe),
        -0.249 + swing * 0.025 * (1 - hold) + hold * (lift * 0.61 + sign * shift * 0.35) + swipe * 0.16,
        -0.353 - swipe * 0.106 - (d.dashLeft ? 0.035 * motion : 0),
      );
      arm.scale.setScalar(1 + swipe * 0.47);
      arm.rotation.set(0.17 * swipe, sign * (0.57 + 0.19 * swipe), sign * (0.17 * hold - 0.31 * swipe));
    }
    const parent = fp && carrying ? camera : stage;
    if (egg.parent !== parent) {
      parent.add(egg);
      for (const part of egg.children) if (part.name === 'marker') part.visible = parent === stage;
    }
    egg.rotation.z = 0;
    if (parent !== camera) {
      if (fp && owner === 1) {
        egg.position.y -= 0.78 + 0.48 * reach;
        egg.scale.setScalar(0.24);
      }
      return;
    }
    const snatch = losing ? release : 0;
    const pull = catching ? 1 - release : 0;
    egg.position.set(
      shift * width + side * (snatch * 0.64 * camera.aspect + pull * 0.07),
      -0.354 + lift + 0.13 * (pull + snatch),
      -0.525 - 0.28 * pull,
    );
    egg.rotation.z = -shift * 2.1;
    egg.scale.setScalar(0.151 - 0.04 * snatch);
  };
}
