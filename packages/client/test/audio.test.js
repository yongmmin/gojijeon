/**
 * 소리 규칙 테스트.
 *
 * 클라에는 테스트 러너가 없다. 대신 audio/의 순수 모듈을 typecheck가 내놓는
 * dist-ts에서 그대로 읽는다 — shared 테스트가 dist를 읽는 것과 같은 방식이다.
 * 그래서 `npm run typecheck`가 먼저 돌아 있어야 한다.
 *
 * 소리가 "좋은가"는 귀로만 안다. 여기서 보는 것은 귀로 확인하기 전에 깨지면
 * 안 되는 것들이다: 사건마다 소리가 있는가, 먼 소리가 작아지는가, 겹치면 합쳐지는가.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RARITIES, REVEAL, RarityId, TILES, Tile, WEAPONS } from '@gojijeon/shared';
import { eventCue, hardness, strikeCue } from '../dist-ts/audio/cues.js';
import { VoiceGate, mergeFrame, place } from '../dist-ts/audio/mix.js';
import { RECIPES } from '../dist-ts/audio/recipes.js';
// AudioContext는 첫 사용자 입력 전에는 만들지 않으므로 노드에서도 그대로 읽힌다. 소리는 안 나고 판정만 돈다.
import { GameSfx } from '../dist-ts/audio/gameSfx.js';

const SPACE = { nearPx: 100, farPx: 1000, cullPx: 1000, panWidthPx: 500, panMax: 0.8 };

const ctx = (over = {}) => ({
  youId: 1,
  myTeam: 1,
  ownerBefore: null,
  pos: (id) => ({ x: id * 10, y: 0 }),
  corePos: () => null,
  ...over,
});

const player = (over = {}) => ({
  id: 2, name: 'p', team: 2, x: 0, y: 0, aim: 0, hp: 100, alive: true, weapon: null,
  swing: 0, ore: 0, shard: 0, kills: 0, deaths: 0, connected: true, spectating: false,
  mining: -1, respawnIn: 0, bot: false, ...over,
});

// ── 사건 → 소리 ───────────────────────────────────────────────────────────────

test('내가 맞은 소리는 남이 맞은 소리와 다르고, 거리와 상관없이 귀에 붙는다', () => {
  const mine = eventCue({ t: 'hit', x: 900, y: 900, dmg: 10, target: 1, by: 2 }, ctx());
  const other = eventCue({ t: 'hit', x: 900, y: 900, dmg: 10, target: 3, by: 2 }, ctx());
  assert.equal(mine.id, 'hurt');
  assert.equal(mine.x, null, '내 피격이 멀리서 들리면 맞은 줄 모른다');
  assert.equal(other.id, 'hit');
  assert.equal(other.x, 900);
});

test('고지 점령은 우리 팀이면 승리음, 우리 것을 빼앗기면 경고음이다', () => {
  const cap = (team, ownerBefore) => eventCue({ t: 'capture', team, x: 0, y: 0 }, ctx({ ownerBefore }));
  assert.equal(cap(1, null).id, 'capture');
  assert.equal(cap(1, null).tone, 1);
  assert.equal(cap(2, 1).id, 'captureLost', '빼앗긴 순간을 소리로 모르면 고지를 다시 볼 이유가 없다');
  assert.equal(cap(2, 3).id, 'capture');
  assert.equal(cap(2, 3).tone, 0, '남끼리 주고받은 점령은 우리 팀 점령과 다르게 들려야 한다');
});

test('라운드 결과는 내 팀 기준으로 승리·패배, 관전 중이면 중립이다', () => {
  assert.equal(eventCue({ t: 'roundEnd', winner: 1 }, ctx()).id, 'victory');
  assert.equal(eventCue({ t: 'matchEnd', winner: 2 }, ctx()).id, 'defeat');
  assert.equal(eventCue({ t: 'roundEnd', winner: null }, ctx()).id, 'roundEnd');
  assert.equal(eventCue({ t: 'roundEnd', winner: 2 }, ctx({ myTeam: null })).id, 'roundEnd');
});

test('남이 줍는 소리는 나지 않는다 — 봇이 광석을 쓸어 담을 때 시끄럽지 않게', () => {
  assert.equal(eventCue({ t: 'pickup', id: 2, kind: 'ore', weapon: null, amount: 3 }, ctx()), null);
  assert.equal(eventCue({ t: 'pickup', id: 1, kind: 'ore', weapon: null, amount: 3 }, ctx()).id, 'pickup');
  assert.equal(eventCue({ t: 'pickup', id: 1, kind: 'health', weapon: null, amount: 30 }, ctx()), null,
    '구급품은 heal 사건이 따로 울린다. 둘 다 울리면 두 번 들린다');
});

test('전투 개시에만 개시음이 난다', () => {
  assert.equal(eventCue({ t: 'phase', phase: 'combat', endTick: 0, round: 1 }, ctx()).id, 'combatStart');
  assert.equal(eventCue({ t: 'phase', phase: 'prep', endTick: 0, round: 1 }, ctx()), null);
});

test('빛기둥이 서는 등급부터는 팡파르, 그 밑은 평소 전리품 소리다', () => {
  const loot = (rarity) => eventCue({ t: 'loot', x: 0, y: 0, weapon: 'dagger', rarity }, ctx());
  for (const r of RARITIES) {
    assert.equal(
      loot(r.id).id, r.reveal >= REVEAL.beam ? 'fanfare' : 'loot',
      `${r.name.ko}: 화면의 빛기둥과 귀의 팡파르가 어긋나면 "좋은 게 나왔다"가 한쪽으로만 전해진다`,
    );
  }
  assert.ok(loot(RarityId.LEGENDARY).tone > loot(RarityId.EPIC).tone, '전설과 영웅이 같은 팡파르다');
});

// ── 휘두르기 → 소리 (kind·타일 속성으로만 갈린다) ───────────────────────────────

test('휘두르기 소리는 무기 id가 아니라 kind로 갈린다', () => {
  const byKind = {};
  for (const def of Object.values(WEAPONS)) {
    const id = strikeCue(player({ weapon: def.id }), null, null).id;
    byKind[def.kind] ??= id;
    assert.equal(id, byKind[def.kind], `${def.name}: 같은 kind는 같은 소리여야 한다`);
  }
  assert.equal(byKind.ranged, 'shoot');
  assert.equal(byKind.throwable, 'throw');
  assert.equal(byKind.melee, 'swing');
});

test('광맥은 흙벽보다 단단하게 들리고, 못 파는 벽은 튕긴다', () => {
  assert.ok(hardness(Tile.ORE_VEIN) > hardness(Tile.SOFT_WALL), '단단함이 타일 hp를 따라가야 한다');
  const soft = strikeCue(player({ weapon: 'pickaxe' }), Tile.SOFT_WALL, null);
  const ore = strikeCue(player({ weapon: 'pickaxe' }), Tile.ORE_VEIN, null);
  assert.equal(soft.id, 'dig');
  assert.ok(ore.tone > soft.tone);
  assert.equal(strikeCue(player({ weapon: 'pickaxe' }), null, Tile.HARD_WALL).id, 'clank');
  assert.equal(strikeCue(player({ weapon: 'pickaxe' }), null, Tile.SOFT_WALL).id, 'swing',
    '팔 수 있는 벽 앞의 헛스윙이 튕기는 소리를 내면 "못 파는 벽"으로 오해한다');
});

test('모든 타일의 단단함이 0..1 안에 있다', () => {
  for (const def of Object.values(TILES)) {
    const h = hardness(def.id);
    assert.ok(h >= 0 && h <= 1, `${def.name}: ${h}`);
  }
});

// ── 공간 ──────────────────────────────────────────────────────────────────────

test('먼 소리일수록 작고, 아주 멀면 아예 내지 않는다', () => {
  const at = (x) => place({ id: 'hit', x, y: 0, tone: 0 }, 0, 0, SPACE);
  assert.equal(at(50).gain, 1, '가까운 소리는 줄이지 않는다');
  assert.ok(at(300).gain > at(700).gain);
  assert.equal(at(1500), null, '안 들릴 소리에 노드를 만들 이유가 없다');
});

test('오른쪽 소리는 오른쪽 귀로, 팬은 최대치를 넘지 않는다', () => {
  assert.ok(place({ id: 'hit', x: 200, y: 0, tone: 0 }, 0, 0, SPACE).pan > 0);
  assert.ok(place({ id: 'hit', x: -200, y: 0, tone: 0 }, 0, 0, SPACE).pan < 0);
  assert.equal(place({ id: 'hit', x: 900, y: 0, tone: 0 }, 0, 0, SPACE).pan, 0.8);
});

test('화면에 붙은 소리는 감쇠도 팬도 없다', () => {
  const p = place({ id: 'victory', x: null, y: null, tone: 0 }, 5000, 5000, SPACE);
  assert.deepEqual([p.gain, p.pan], [1, 0]);
});

// ── 동시 발음 ─────────────────────────────────────────────────────────────────

test('한 프레임의 같은 소리는 가장 큰 것 하나로 합쳐지고, 개수만큼 조금 커진다', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ id: 'tileBreak', gain: 0.1 + i * 0.05, pan: 0, tone: 0 }));
  const out = mergeFrame([...many, { id: 'hit', gain: 0.5, pan: 0, tone: 0 }], 0.25);
  assert.equal(out.length, 2, '폭탄 하나에 벽 아홉 칸이면 부서지는 소리는 하나다');
  const brk = out.find((p) => p.id === 'tileBreak');
  assert.ok(brk.gain > 0.5 && brk.gain <= 1, `합친 소리는 가장 큰 것보다 조금 크되 1을 넘지 않는다: ${brk.gain}`);
});

test('같은 소리는 최소 간격 안에 다시 나지 않고, 전체 목소리 수에 상한이 있다', () => {
  const gate = new VoiceGate(50, 2);
  assert.ok(gate.admit('dig', 0));
  assert.ok(!gate.admit('dig', 20), '봇 여럿의 곡괭이가 드릴 소리가 되면 안 된다');
  assert.ok(gate.admit('hit', 20));
  assert.ok(!gate.admit('swing', 30), '상한을 넘으면 새 소리를 버린다');
  gate.release();
  assert.ok(gate.admit('swing', 30));
});

// ── 스냅샷에서 잡는 순간들 ─────────────────────────────────────────────────────

const fakeWorld = () => {
  const w = {
    youId: 1,
    tiles: new Uint8Array(64 * 64),
    snapshot: null,
    get me() { return this.snapshot.players.find((p) => p.id === 1) ?? null; },
    tileAt: () => Tile.EMPTY,
  };
  return w;
};

const snap = (tick, players, outpost = {}) => ({
  tick, players, cores: [],
  outpost: { owner: null, capturing: null, progress: 0, contested: false, ...outpost },
});

test('휘두르기 소리는 판정 순간에 한 번만 난다 — 같은 스냅샷을 여러 프레임 봐도', () => {
  const sfx = new GameSfx();
  const w = fakeWorld();
  const heard = [];
  for (const [tick, swing] of [[1, 2], [2, 1], [3, 0], [4, 0]]) {
    w.snapshot = snap(tick, [player({ id: 1, team: 1, swing })]);
    // 프레임은 스냅샷보다 세 배 자주 돈다.
    for (let f = 0; f < 3; f++) heard.push(...sfx.update([], w, 0, 0).map((p) => p.id));
  }
  assert.deepEqual(heard, ['swing']);
});

test('후딜 없이 다음 선딜로 바로 넘어가도 판정 순간을 놓치지 않는다', () => {
  const sfx = new GameSfx();
  const w = fakeWorld();
  const heard = [];
  for (const [tick, swing] of [[1, 2], [2, 1], [3, 2], [4, 1]]) {
    w.snapshot = snap(tick, [player({ id: 1, team: 1, swing })]);
    heard.push(...sfx.update([], w, 0, 0).map((p) => p.id));
  }
  assert.deepEqual(heard, ['swing']);
});

test('곡괭이가 흙벽을 깎은 판정은 휘두름이 아니라 굴착 소리다', () => {
  const sfx = new GameSfx();
  const w = fakeWorld();
  w.tiles[5] = Tile.SOFT_WALL;
  w.snapshot = snap(1, [player({ id: 1, team: 1, swing: 1, weapon: 'pickaxe' })]);
  sfx.update([], w, 0, 0);
  w.snapshot = snap(2, [player({ id: 1, team: 1, swing: 0, weapon: 'pickaxe', mining: 5 })]);
  assert.deepEqual(sfx.update([], w, 0, 0).map((p) => p.id), ['dig']);
});

test('고지 진행음은 칸이 오를 때만, 우리 팀과 남의 팀이 다르게 난다', () => {
  const sfx = new GameSfx();
  const w = fakeWorld();
  const heard = [];
  const me = player({ id: 1, team: 1 });
  for (const [tick, capturing, progress] of [[1, 1, 0.05], [2, 1, 0.15], [3, 1, 0.16], [4, 2, 0.12], [5, 2, 0.25]]) {
    w.snapshot = snap(tick, [me], { capturing, progress });
    heard.push(...sfx.update([], w, 0, 0).map((p) => p.id));
  }
  assert.deepEqual(heard, ['captureTick', 'captureTickEnemy']);
});

test('내가 눕힌 처치는 거리와 상관없이 처치음이 내 귀에 붙는다', () => {
  const kill = eventCue({ t: 'death', id: 3, by: 1, weapon: null }, ctx());
  assert.equal(kill.id, 'kill');
  assert.equal(kill.x, null, '멀리서 화살로 잡으면 확인이 안 온다');
  assert.equal(eventCue({ t: 'death', id: 3, by: 2, weapon: null }, ctx()).id, 'death');
  assert.equal(eventCue({ t: 'death', id: 1, by: 1, weapon: null }, ctx()).id, 'death', '내 자폭은 처치가 아니다');
});

test('심장 박동은 점령 마지막 몇 칸에서만, 진행음에 겹쳐 난다', () => {
  const sfx = new GameSfx();
  const w = fakeWorld();
  const me = player({ id: 1, team: 1 });
  const beats = [];
  for (let step = 1; step < 10; step++) {
    w.snapshot = snap(step, [me], { capturing: 2, progress: step / 10 + 0.01 });
    if (sfx.update([], w, 0, 0).some((p) => p.id === 'heartbeat')) beats.push(step);
  }
  assert.deepEqual(beats, [7, 8, 9], '처음부터 뛰면 긴장이 아니라 소음이다');
});

// ── 소리표 ────────────────────────────────────────────────────────────────────

test('모든 소리가 실제로 울릴 목소리를 하나 이상 갖고, 주파수·길이가 정상 범위다', () => {
  for (const [id, recipe] of Object.entries(RECIPES)) {
    for (const tone of [0, 0.5, 1]) {
      const voices = recipe(tone);
      assert.ok(voices.length > 0, `${id}(${tone}): 목소리가 없다`);
      for (const v of voices) {
        // 지수 램프는 0 이하 주파수에서 예외를 던진다. 가청 대역 밖은 안 들릴 뿐이다.
        assert.ok(v.f0 >= 20 && v.f0 <= 20000 && v.f1 >= 20 && v.f1 <= 20000, `${id}: 주파수 ${v.f0}→${v.f1}`);
        assert.ok(v.dur > 0 && v.dur <= 2, `${id}: 길이 ${v.dur}`);
        assert.ok(v.gain >= 0 && v.gain <= 1, `${id}: 볼륨 ${v.gain}`);
      }
    }
  }
});
