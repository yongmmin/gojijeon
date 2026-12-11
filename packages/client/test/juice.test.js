/**
 * 손맛(juice)의 순수 규칙 — 연속 처치, 점령 카운트다운, 피격 흔들림.
 *
 * 연출이 "멋진가"는 눈으로 본다. 여기서는 틀리면 거짓말이 되는 것만 잡는다:
 * 따로 싸운 두 번을 더블 킬이라 부르는 것, 멈춘 시계 위에 3·2·1이 뜨는 것,
 * 폭탄 한 방에 조준이 날아갈 만큼 흔들리는 것.
 * tsc가 내보낸 dist-ts를 읽는다(npm run typecheck 뒤에 돈다).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { OUTPOST, TICK_HZ } from '@gojijeon/shared';
import { KillStreaks, streakKey } from '../dist-ts/render/killStreak.js';
import { captureCountdown, captureKind, hitShake } from '../dist-ts/render/pixel/fx.js';
import { CLIMAX, HIT_JUICE, STREAK } from '../dist-ts/render/visualConfig.js';

test('창 안에 또 죽이면 단계가 오르고, 창을 넘기면 처음부터다', () => {
  const s = new KillStreaks();
  assert.equal(s.kill(1, 10, 0), null, '한 명은 그냥 처치다 — 알리면 매번 배너가 뜬다');
  assert.deepEqual(s.kill(1, 11, STREAK.windowMs - 1), { killer: 1, level: 2 });
  assert.deepEqual(s.kill(1, 12, STREAK.windowMs * 2 - 2), { killer: 1, level: 3 }, '창은 직전 처치부터 잰다');
  assert.equal(s.kill(1, 13, STREAK.windowMs * 4), null, '한참 뒤 처치를 이어 붙이면 따로 싸운 걸 더블 킬이라 부르게 된다');
});

test('죽은 사람의 연속 처치는 끊긴다 — 살아나서 이은 것은 연속이 아니다', () => {
  const s = new KillStreaks();
  s.kill(1, 10, 0);
  s.kill(2, 1, 100);
  assert.equal(s.kill(1, 11, 200), null, '죽였다가 죽고 살아나서 또 죽인 것이 더블 킬로 뜬다');
  s.kill(3, 20, 0);
  s.died(3);
  assert.equal(s.kill(3, 21, 100), null, '구역에서 죽어도 사슬이 끊겨야 한다');
});

test('연속 처치 말은 2·3·4단이 각각 다르고 5단부터는 같다', () => {
  assert.deepEqual([2, 3, 4, 5, 9].map(streakKey), ['double', 'triple', 'rampage', 'unstoppable', 'unstoppable']);
});

const outpost = (over = {}) => ({
  tx: 0, ty: 0, owner: null, capturing: 1, progress: 0, contested: false, radius: 100, hold: {}, holdToWin: 0, ...over,
});
const capSec = OUTPOST.captureTicks / TICK_HZ;
const at = (secLeft) => 1 - secLeft / capSec;

test('점령 카운트다운은 마지막 3초에만 3·2·1로 뜬다', () => {
  assert.equal(captureCountdown(outpost({ progress: at(CLIMAX.countdownSec + 0.5) }), true), null, '너무 일찍 세면 정작 끝이 안 무겁다');
  assert.equal(captureCountdown(outpost({ progress: at(2.9) }), true), 3);
  assert.equal(captureCountdown(outpost({ progress: at(1.5) }), true), 2);
  assert.equal(captureCountdown(outpost({ progress: at(0.05) }), true), 1);
});

test('멈췄거나 되돌아가는 시계 위에는 카운트다운이 뜨지 않는다', () => {
  const near = at(1);
  assert.equal(captureCountdown(outpost({ progress: near, contested: true }), true), null, '경합으로 멈췄는데 1이 떠 있으면 곧 끝나는 줄 안다');
  assert.equal(captureCountdown(outpost({ progress: near }), false), null, '점령자가 내려가 되돌아가는 중이다');
  assert.equal(captureCountdown(outpost({ progress: 1, owner: 1 }), true), null, '주인이 서 있을 뿐이다');
  assert.equal(captureCountdown(outpost({ progress: near, capturing: null }), true), null);
});

test('점령 사건은 내 팀이면 내 것, 내 것을 가져가면 빼앗김, 나머지는 남의 일이다', () => {
  assert.equal(captureKind(1, null, 1), 'mine');
  assert.equal(captureKind(2, 1, 1), 'lost');
  assert.equal(captureKind(2, 3, 1), 'other');
  assert.equal(captureKind(2, 1, null), 'other', '관전자는 빼앗길 것이 없다');
});

test('피격 흔들림은 피해가 클수록 세지되 상한을 넘지 않는다', () => {
  const pick = hitShake(8, HIT_JUICE.hurtShakeBase, HIT_JUICE.hurtShakePerDmg);
  const spear = hitShake(30, HIT_JUICE.hurtShakeBase, HIT_JUICE.hurtShakePerDmg);
  assert.ok(spear > pick, `창(${spear})이 곡괭이(${pick})보다 안 무겁다`);
  assert.equal(hitShake(10000, HIT_JUICE.hurtShakeBase, HIT_JUICE.hurtShakePerDmg), HIT_JUICE.shakeMaxPx, '폭탄 한 방에 조준이 날아간다');
});
