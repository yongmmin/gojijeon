/**
 * 성장(경험치·레벨·외형 해금·일일 미션) 규칙.
 *
 * 숫자가 "적당한가"는 플레이로 안다. 여기서 잡는 것은 숫자를 고치다 조용히 깨지면
 * 재방문 이유 자체가 사라지는 것들이다: 첫 판에 레벨이 안 오른다, 외형 칸이 전부 잠긴다,
 * 미션 보상이 두 번 나간다, 깨진 저장값에 게임이 멈춘다.
 *
 * typecheck가 내놓은 dist-ts를 읽는다(다른 클라 테스트와 같다).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { TICK_HZ, TILE } from '@gojijeon/shared';
import { MISSIONS, MISSIONS_PER_DAY, SKIN_UNLOCK, XP_PER } from '../dist-ts/progress/config.js';
import { levelCost, levelOf, nextUnlock, skinUnlocked, skinsUnlockedBetween, usableSkin } from '../dist-ts/progress/level.js';
import { dayKey, rollMissions } from '../dist-ts/progress/missions.js';
import { advanceMissions, freshProfile, parseProfile } from '../dist-ts/progress/profile.js';
import { ProgressTracker, rowsOf, zeroTally } from '../dist-ts/progress/tracker.js';
import { SKINS } from '../dist-ts/render/pixel/skins.js';

const DAY = '2026-12-12';
const ME = { id: 1, team: 1, x: 500, y: 500, hold: 0 };

const tracker = (p = freshProfile(DAY)) => {
  const saves = [];
  const tr = new ProgressTracker(p, (q) => saves.push(q.xp), () => DAY);
  return { p, tr, saves };
};

test('평범하게 진 첫 판 하나로 2레벨이 된다', () => {
  // 개인전 4인 3라운드, 라운드 승리 없이 처치·발굴 조금, 고지 10초. 시뮬레이터 기준 하위권 플레이.
  const t = { ...zeroTally(), rounds: 3, matches: 1, kills: 3, digs: 5, holdSec: 10, captures: 1 };
  const xp = rowsOf(t).reduce((s, r) => s + r.xp, 0);
  assert.ok(levelOf(xp).level >= 2, `진 첫 판이 ${xp}XP뿐이라 2레벨(${levelCost(1)})에 못 닿는다 — 첫 판 끝에 LEVEL UP이 안 보인다`);
});

test('레벨이 오를수록 다음 레벨까지 드는 경험치가 늘어난다', () => {
  for (let l = 1; l < 20; l++) {
    assert.ok(levelCost(l + 1) > levelCost(l), `${l}→${l + 1}보다 다음 칸이 짧지 않아야 "뒤로 갈수록 느리다"가 된다`);
  }
});

test('레벨 경계에 딱 닿으면 다음 레벨의 0부터다', () => {
  assert.deepEqual(levelOf(0), { level: 1, into: 0, need: levelCost(1) });
  assert.deepEqual(levelOf(levelCost(1) - 1).level, 1);
  assert.deepEqual(levelOf(levelCost(1)), { level: 2, into: 0, need: levelCost(2) });
  assert.equal(levelOf(-50).level, 1, '음수 경험치(깨진 저장값)도 1레벨로 읽혀야 한다');
});

test('처음부터 고를 수 있는 외형이 둘 이상 있다', () => {
  const open = SKINS.filter((_, i) => skinUnlocked(i, 1));
  assert.ok(open.length >= 2, '1레벨에서 열린 외형이 하나뿐이면 고르는 칸이 자물쇠뿐이다');
});

test('해금 표의 외형 이름은 전부 실제 외형이다', () => {
  const ids = new Set(SKINS.map((s) => s.id));
  for (const id of Object.keys(SKIN_UNLOCK)) {
    assert.ok(ids.has(id), `${id}는 없는 외형이다 — 오타면 그 외형이 조용히 처음부터 열린다`);
  }
});

test('잠긴 외형은 열린 외형으로 바뀌고 열린 외형은 그대로다', () => {
  const locked = SKINS.findIndex((_, i) => !skinUnlocked(i, 1));
  assert.ok(locked >= 0);
  const fallback = usableSkin(locked, 1);
  assert.ok(skinUnlocked(fallback, 1), '잠긴 외형의 대체가 또 잠겨 있으면 잠긴 얼굴로 판에 들어간다');
  assert.equal(usableSkin(0, 1), 0);
  assert.equal(usableSkin(locked, 99), locked, '레벨이 충분하면 고른 외형을 그대로 쓴다');
});

test('레벨 업 구간에서 열리는 외형만 해금 카드에 나온다', () => {
  const max = Math.max(...Object.values(SKIN_UNLOCK));
  const all = skinsUnlockedBetween(1, max);
  assert.equal(all.length, Object.keys(SKIN_UNLOCK).length);
  assert.deepEqual(skinsUnlockedBetween(3, 3), [], '레벨이 안 올랐으면 새 외형도 없다');
  assert.equal(nextUnlock(max), null, '다 열었으면 다음 목표가 없다');
});

test('같은 날이면 몇 번을 열어도 같은 미션이고, 같은 것을 세는 미션은 겹치지 않는다', () => {
  for (const day of ['2026-01-01', '2026-06-15', DAY]) {
    const a = rollMissions(day).map((m) => m.id);
    assert.deepEqual(rollMissions(day).map((m) => m.id), a, '새로고침으로 미션을 다시 뽑을 수 있으면 안 된다');
    assert.equal(a.length, MISSIONS_PER_DAY);
    const stats = rollMissions(day).map((m) => m.stat);
    assert.equal(new Set(stats).size, stats.length, `${day}: 같은 걸 세는 미션 둘은 사실상 하나다`);
  }
});

test('날이 바뀌면 미션도 바뀐다', () => {
  const days = Array.from({ length: 14 }, (_, i) => dayKey(new Date(2026, 0, 1 + i)));
  const sets = new Set(days.map((d) => rollMissions(d).map((m) => m.id).sort().join()));
  assert.ok(sets.size > 3, '2주 내내 같은 미션이면 매일 올 이유가 안 된다');
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('미션 보상은 목표를 넘겨도 한 번만 나간다', () => {
  const m = rollMissions(DAY)[0];
  const p = freshProfile(DAY);
  const done1 = advanceMissions(p, m.stat, m.target + 5, DAY);
  const done2 = advanceMissions(p, m.stat, 10, DAY);
  assert.deepEqual(done1.map((d) => d.id), [m.id]);
  assert.deepEqual(done2, [], '이미 받은 미션이 또 끝나면 경험치가 무한히 쌓인다');
  assert.equal(p.xp, m.xp);
});

test('깨진 저장값에도 멈추지 않고, 살릴 수 있는 경험치는 살린다', () => {
  for (const raw of [null, '', '{', 'null', '42', '[]', '{"xp":"a"}', '{"xp":-3}', '{"xp":1e999}']) {
    assert.deepEqual(parseProfile(raw, DAY), freshProfile(DAY), `${raw}`);
  }
  const p = parseProfile(JSON.stringify({ xp: 321.7, day: DAY, missions: 'oops' }), DAY);
  assert.equal(p.xp, 321, '미션 칸이 깨졌다고 쌓은 경험치까지 버리면 안 된다');
  assert.deepEqual(p.missions, {});
  const kept = parseProfile(JSON.stringify({ xp: 5, day: DAY, missions: { kill5: 2, bad: 'x' } }), DAY);
  assert.deepEqual(kept.missions, { kill5: 2 });
});

test('어제 미션 진행은 오늘로 넘어오지 않는다', () => {
  const p = parseProfile(JSON.stringify({ xp: 10, day: '2026-12-11', missions: { kill5: 4 } }), DAY);
  assert.deepEqual(p.missions, {});
  assert.equal(p.xp, 10);
});

test('내가 한 처치·내 근처에서 나온 무기·우리 팀 점령만 센다', () => {
  const { tr } = tracker();
  tr.observe([], ME);
  tr.observe([
    { t: 'death', id: 2, by: 1, weapon: null },
    { t: 'death', id: 3, by: 2, weapon: null },
    { t: 'death', id: 1, by: 1, weapon: null },
    { t: 'loot', x: ME.x + TILE, y: ME.y, weapon: 'bow' },
    { t: 'loot', x: ME.x + TILE * 10, y: ME.y, weapon: 'bow' },
    { t: 'capture', team: 1, x: 0, y: 0 },
    { t: 'capture', team: 2, x: 0, y: 0 },
  ], ME);
  const { award } = tr.observe([{ t: 'roundEnd', winner: 2 }], ME);
  const by = Object.fromEntries(award.rows.map((r) => [r.stat, r.amount]));
  assert.deepEqual(by, { rounds: 1, kills: 1, digs: 1, captures: 1 }, '남의 처치·자살·먼 곳의 발굴·남의 점령이 섞였다');
});

test('점령 시간은 라운드가 바뀌어도 이어 세고, 중간에 들어오기 전 몫은 세지 않는다', () => {
  const { tr } = tracker();
  tr.observe([], { ...ME, hold: 30 * TICK_HZ }); // 중간 합류: 이미 30초 쌓인 팀
  tr.observe([], { ...ME, hold: 40 * TICK_HZ });
  tr.observe([], { ...ME, hold: 5 * TICK_HZ }); // 새 라운드: 서버가 0부터 다시 셌다
  const { award } = tr.observe([{ t: 'roundEnd', winner: 1 }], { ...ME, hold: 5 * TICK_HZ });
  const hold = award.rows.find((r) => r.stat === 'holdSec');
  assert.equal(hold.amount, 15, '합류 전 30초가 내 몫으로 들어가거나 라운드 리셋에서 음수가 됐다');
});

test('매치 정산은 라운드 정산의 합에 매치 보상을 더한 것이고, 라운드마다 저장된다', () => {
  const { p, tr, saves } = tracker();
  tr.observe([], ME);
  const r1 = tr.observe([{ t: 'death', id: 2, by: 1, weapon: null }, { t: 'roundEnd', winner: 1 }], ME).award;
  const r2 = tr.observe([{ t: 'roundEnd', winner: 2 }], ME).award;
  const m = tr.observe([{ t: 'matchEnd', winner: 1 }], ME).award;
  assert.equal(r1.toXp, r2.fromXp);
  assert.equal(m.fromXp, 0);
  assert.equal(m.toXp, p.xp);
  const rowSum = m.rows.reduce((s, r) => s + r.xp, 0);
  assert.equal(rowSum + m.missionXp, m.toXp - m.fromXp, '결과 화면의 내역 합과 실제로 오른 경험치가 다르다');
  assert.ok(m.rows.some((r) => r.stat === 'matchWins' && r.xp === XP_PER.matchWins));
  assert.ok(saves.length >= 3, '라운드가 끝날 때마다 저장해야 판 중간에 닫아도 끝난 라운드 몫이 남는다');
});

test('관전자(내 캐릭터가 없음)는 아무것도 벌지 않는다', () => {
  const { p, tr } = tracker();
  const out = tr.observe([{ t: 'roundEnd', winner: 1 }], null);
  assert.equal(out.award, null);
  assert.equal(p.xp, 0);
});

test('미션이 판 도중에 끝나면 그 프레임에 알리고 보상은 정산에 따로 잡힌다', () => {
  const kill = MISSIONS.find((m) => m.stat === 'kills' && m.target === 5);
  const day = Array.from({ length: 60 }, (_, i) => dayKey(new Date(2026, 0, 1 + i)))
    .find((d) => rollMissions(d).some((m) => m.id === kill.id));
  const p = freshProfile(day);
  const tr = new ProgressTracker(p, () => {}, () => day);
  tr.observe([], ME);
  const kills = Array.from({ length: 5 }, (_, i) => ({ t: 'death', id: 10 + i, by: 1, weapon: null }));
  const out = tr.observe(kills, ME);
  assert.deepEqual(out.completed.map((m) => m.id), [kill.id]);
  const { award } = tr.observe([{ t: 'roundEnd', winner: 2 }], ME);
  assert.equal(award.missionXp, kill.xp);
});
