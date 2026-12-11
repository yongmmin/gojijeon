/**
 * 휘두르기 모션과 걸음의 규칙. 모양은 눈으로(/motion.html), 약속은 여기서 본다.
 * tsc가 내보낸 dist-ts를 읽는다(npm run typecheck 뒤에 돈다).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { TICK_MS, WEAPONS } from '@gojijeon/shared';
import { SwingAnim, swingPose } from '../dist-ts/render/swingPose.js';
import { SWING } from '../dist-ts/render/visualConfig.js';
import { charFrame, MotionTracker } from '../dist-ts/render/pixel/charAnim.js';
import { CHAR_VIS } from '../dist-ts/render/visualConfig.js';

const melee = Object.values(WEAPONS).filter((d) => d.kind === 'melee');
const recoverMs = (d) => d.recoverTicks * TICK_MS;

test('근접 무기는 평소에 치켜들고, 선딜에는 그보다 더 젖힌다 — 들었다가 내려친다', () => {
  for (const def of melee) {
    const rest = swingPose(def, 0, Infinity).angle;
    const top = swingPose(def, 1, Infinity).angle; // 판정 1틱 전 = 가장 젖힌 때
    assert.ok(rest <= 0, `${def.id}: 평소 자세가 아래를 향한다(${rest})`);
    assert.ok(top < rest - 0.2, `${def.id}: 선딜에 거의 안 젖힌다(rest ${rest.toFixed(2)} → ${top.toFixed(2)})`);
  }
});

test('근접 타격은 조준선을 넘어 반대편까지 내려치고, 후딜이 끝나면 평소 자세로 돌아온다', () => {
  for (const def of melee) {
    const rest = swingPose(def, 0, Infinity).angle;
    const endOfStrike = swingPose(def, 0, recoverMs(def) * SWING.strikeRatio * 0.99).angle;
    assert.ok(endOfStrike > 0, `${def.id}: 조준선까지 내려오지 않는다(${endOfStrike})`);
    const done = swingPose(def, 0, recoverMs(def) + 1).angle;
    assert.equal(done, rest, `${def.id}: 후딜 뒤 자세가 평소와 다르다`);
  }
});

test('맞힌 타격은 베는 도중 잠깐 멈추고(히트스톱), 빗나간 타격은 멈추지 않는다', () => {
  const def = WEAPONS.pickaxe;
  const stopAt = recoverMs(def) * SWING.strikeRatio * 0.55;
  const a = swingPose(def, 0, stopAt + 5, true).angle;
  const b = swingPose(def, 0, stopAt + SWING.hitstopMs - 5, true).angle;
  assert.equal(a, b, '맞혔는데 무기가 멈칫하지 않는다');
  const c = swingPose(def, 0, stopAt + 5, false).angle;
  const d = swingPose(def, 0, stopAt + SWING.hitstopMs - 5, false).angle;
  assert.notEqual(c, d, '빗나갔는데 멈칫한다 — 맞았는지 손끝으로 갈리지 않는다');
  // 히트스톱이 후딜 전체를 늘리면 서버 타이밍과 어긋난다.
  assert.equal(swingPose(def, 0, recoverMs(def) + 1, true).angle, swingPose(def, 0, Infinity).angle);
});

test('타격 직후에만 실제 판정 범위를 보여 주고, 맞음 여부를 함께 싣는다', () => {
  const def = WEAPONS.pickaxe;
  const hit = swingPose(def, 0, 10, true);
  assert.ok(hit.flash > 0.9 && hit.connected);
  const miss = swingPose(def, 0, 10, false);
  assert.ok(miss.flash > 0.9 && !miss.connected);
  assert.equal(swingPose(def, 0, SWING.strikeFlashMs + 1).flash, 0, '판정 범위가 사라지지 않는다');
  assert.equal(swingPose(WEAPONS.bow, 0, 10, true).flash, 0, '원거리에 근접 판정 범위를 그린다');
});

test('hit 이벤트의 때린 사람이 타격 시각과 가까우면 그 타격은 맞힌 것이다', () => {
  const anim = new SwingAnim();
  const p = (swing) => ({ id: 7, swing });
  anim.observe([p(2)], 0);
  anim.observe([p(0)], 100); // 100ms에 타격
  anim.ingest([{ t: 'hit', x: 0, y: 0, dmg: 5, target: 3, by: 7 }], 120);
  assert.equal(anim.poseOf(p(0), WEAPONS.pickaxe, 130).connected, true);

  const other = new SwingAnim();
  other.observe([p(2)], 0);
  other.observe([p(0)], 100);
  other.ingest([{ t: 'hit', x: 0, y: 0, dmg: 5, target: 3, by: 9 }], 110); // 남이 맞혔다
  assert.equal(other.poseOf(p(0), WEAPONS.pickaxe, 130).connected, false);
});

test('걸음은 간 거리로 세서, 빠른 무기를 들면 같은 시간에 다리가 더 많이 움직인다', () => {
  const steps = (speed) => {
    const m = new MotionTracker();
    let last = null;
    let changes = 0;
    for (let t = 0; t <= 2000; t += 16) {
      const { moving, stride } = m.observe(1, (speed * t) / 1000, 0, 0, t);
      const legs = charFrame(moving, t, 0, stride).legs;
      if (last !== null && legs !== last) changes++;
      last = legs;
    }
    return changes;
  };
  const base = 168;
  const speeds = Object.values(WEAPONS).map((d) => d.speedMultiplier);
  assert.ok(
    steps(base * Math.max(...speeds)) > steps(base * Math.min(...speeds)),
    '가장 빠른 무기와 가장 느린 무기의 걸음 박자가 같다 — 속도 차이가 눈에 안 보인다',
  );
  assert.ok(CHAR_VIS.stridePx > 0);
});
