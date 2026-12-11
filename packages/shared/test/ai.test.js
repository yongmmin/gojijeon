/**
 * 봇 규칙 테스트.
 *
 * 봇이 "이기는가"는 시뮬레이터(npm run sim)가 본다. 여기서는 봇이 **사람처럼
 * 보이려고 지키기로 한 규칙**을 못 박는다 — 벽 너머를 보지 않는다, 다치면
 * 물러난다 같은 것들. 깨지면 플레이어 눈에 바로 "봇 티"가 난다.
 *
 * 사전 조건: `npm run build:shared && npm run build:server`
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BOT, OUTPOST, Phase, STRUCTURES, TILE, Tile, WeaponId,
  createPlayer, createWorld, stepWorld, teamMode, tileCenter, tileIndex,
  BotBrain, getMode, startRound, TICK_HZ,
} from '@gojijeon/shared';

// ── 도우미 ───────────────────────────────────────────────────────────────────

const combatWorld = () => {
  const w = createWorld({ seed: 1234, mode: teamMode.id, spawnCount: teamMode.spawnCount });
  w.phase = Phase.COMBAT;
  w.phaseEndTick = 1_000_000;
  return w;
};

const place = (w, id, team, tx, ty, weapon, bot = true) => {
  const p = createPlayer(w, id, `p${id}`, team, bot);
  p.alive = true;
  p.spectating = false;
  p.x = tileCenter(tx);
  p.y = tileCenter(ty);
  p.weapon = weapon;
  p.invulnUntilTick = 0;
  return p;
};

const fill = (w, tx0, ty0, tx1, ty1, tile) => {
  for (let y = ty0; y <= ty1; y++) {
    for (let x = tx0; x <= tx1; x++) {
      const i = tileIndex(x, y);
      w.tiles[i] = tile;
      w.tileHp[i] = tile === Tile.SOFT_WALL ? 20 : 0;
    }
  }
};

/** 봇만 생각하고, 세계는 그대로 굴린다. 사람 쪽은 아무 입력도 없다. */
const run = (w, brains, ticks) => {
  for (let i = 0; i < ticks; i++) {
    for (const [p, b] of brains) b.think(w, p);
    stepWorld(w, teamMode);
  }
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** 고지 북쪽 20칸, 사방 7칸을 비운 빈터. 고지(남쪽)와 다른 방향에 적을 둘 수 있다. */
const arena = (w) => {
  const cx = w.outpost.tx, cy = w.outpost.ty - 20;
  fill(w, cx - 7, cy - 7, cx + 7, cy + 7, Tile.EMPTY);
  return { cx, cy };
};

const settle = BOT.difficulty.normal.reactionTicks + BOT.difficulty.normal.thinkTicks * 2;

/**
 * 시야·반응 시간처럼 "보는 능력"만 따질 때는 준비 페이즈에 둔다. 전투 중이면 고지가
 * 목표라 봇이 반응 시간 동안 고지 쪽으로 걸어가 버려, 보는 능력과 추격 판단이 섞인다.
 */
const perceptionWorld = () => {
  const w = combatWorld();
  w.phase = Phase.PREP;
  return w;
};

// ── 시야 ─────────────────────────────────────────────────────────────────────

test('벽 너머의 적은 쫓지 않는다', () => {
  const w = perceptionWorld();
  const { cx, cy } = arena(w);
  const me = place(w, 1, 0, cx, cy, WeaponId.DAGGER);
  const foe = place(w, 2, 1, cx - 4, cy, WeaponId.DAGGER, false);
  fill(w, cx - 2, cy - 7, cx - 2, cy + 7, Tile.SOFT_WALL);
  const brain = new BotBrain(me.id);

  run(w, [[me, brain]], settle);
  assert.notEqual(brain.intent, 'fight',
    '벽에 가린 적을 쫓으면 봇이 벽에 대고 삽질한다. 사람은 못 보는 적을 쫓지 않는다');
  assert.ok(me.x >= tileCenter(cx) - TILE, '적 쪽(서쪽)으로 다가가면 벽 너머를 본 것이다');

  // 같은 자리에서 벽만 치우면 알아채야 한다. 그래야 위 결과가 "못 봐서"라는 게 증명된다.
  fill(w, cx - 2, cy - 7, cx - 2, cy + 7, Tile.EMPTY);
  me.x = tileCenter(cx); me.y = tileCenter(cy); foe.x = tileCenter(cx - 4); foe.y = tileCenter(cy);
  run(w, [[me, brain]], settle);
  assert.equal(brain.intent, 'fight', '보이는 무장한 적을 무시하면 시야 판정이 아니라 인지 자체가 고장 난 것이다');
});

test('알아채는 데에는 반응 시간이 걸린다', () => {
  const w = perceptionWorld();
  const { cx, cy } = arena(w);
  const me = place(w, 1, 0, cx, cy, WeaponId.DAGGER);
  place(w, 2, 1, cx - 3, cy, WeaponId.DAGGER, false);
  const brain = new BotBrain(me.id, 'easy');
  run(w, [[me, brain]], 1);
  assert.notEqual(brain.intent, 'fight', '첫 틱에 반응하면 사람이 아니라 기계처럼 보인다');
  run(w, [[me, brain]], BOT.difficulty.easy.reactionTicks + BOT.difficulty.easy.thinkTicks);
  assert.equal(brain.intent, 'fight');
});

// ── 생존 ─────────────────────────────────────────────────────────────────────

test('체력이 낮으면 적에게서 멀어진다', () => {
  const w = combatWorld();
  const { cx, cy } = arena(w);
  const me = place(w, 1, 0, cx, cy, WeaponId.DAGGER);
  me.hp = 15;
  const foe = place(w, 2, 1, cx - 3, cy, WeaponId.SPEAR, false);
  const before = dist(me, foe);
  run(w, [[me, new BotBrain(me.id)]], settle + 20);
  assert.ok(dist(me, foe) > before + TILE,
    `거의 죽은 봇이 맞서면 무기까지 적에게 넘어간다 (${before.toFixed(0)} → ${dist(me, foe).toFixed(0)}px)`);
});

test('곡괭이만 들었으면 무장한 적을 피한다', () => {
  const w = combatWorld();
  const { cx, cy } = arena(w);
  const me = place(w, 1, 0, cx, cy, WeaponId.PICKAXE);
  const foe = place(w, 2, 1, cx - 3, cy, WeaponId.DAGGER, false);
  const before = dist(me, foe);
  run(w, [[me, new BotBrain(me.id)]], settle + 20);
  assert.ok(dist(me, foe) > before, '곡괭이로 단검에게 덤비는 건 선택이 아니라 자살이다');
});

// ── 무기별 전술 ──────────────────────────────────────────────────────────────

test('원거리 무기는 붙은 적에게서 물러나며 쏜다', () => {
  const w = combatWorld();
  const { cx, cy } = arena(w);
  const me = place(w, 1, 0, cx, cy, WeaponId.BOW);
  const foe = place(w, 2, 1, cx - 2, cy, WeaponId.DAGGER, false);
  foe.invulnUntilTick = 1_000_000; // 맞아 죽어서 테스트가 끝나지 않게
  const before = dist(me, foe);
  let shots = 0;
  const brain = new BotBrain(me.id);
  for (let i = 0; i < settle + 40; i++) {
    run(w, [[me, brain]], 1);
    shots += w.projectiles.filter((pr) => pr.owner === me.id).length > 0 ? 1 : 0;
  }
  assert.ok(dist(me, foe) > before, '활을 든 채 붙어 있으면 활의 장점을 버리는 것이다');
  assert.ok(shots > 0, '물러나기만 하고 쏘지 않으면 도망이지 카이팅이 아니다');
});

test('싸울 일도 팔 벽도 없으면 버튼을 누르고 있지 않는다', () => {
  const w = combatWorld();
  const c = { x: tileCenter(w.outpost.tx), y: tileCenter(w.outpost.ty) };
  fill(w, w.outpost.tx - 5, w.outpost.ty - 5, w.outpost.tx + 5, w.outpost.ty + 5, Tile.EMPTY);
  w.tiles[tileIndex(w.outpost.tx, w.outpost.ty)] = Tile.OUTPOST;
  const me = place(w, 1, 0, w.outpost.tx, w.outpost.ty, WeaponId.DAGGER);
  const brain = new BotBrain(me.id);
  let pressed = 0;
  for (let i = 0; i < 60; i++) {
    run(w, [[me, brain]], 1);
    if (me.input.buttons & 1) pressed++;
  }
  assert.ok(dist(me, c) <= OUTPOST.radius, '고지 위에서 할 일이 없으면 고지를 지킨다');
  assert.equal(pressed, 0, '허공에 칼질하는 봇은 사람 눈에 바로 봇으로 보인다');
});

// ── 건설 ─────────────────────────────────────────────────────────────────────

test('망치와 광석이 있으면 우리 고지 둘레에 짓는다', () => {
  const w = combatWorld();
  fill(w, w.outpost.tx - 5, w.outpost.ty - 5, w.outpost.tx + 5, w.outpost.ty + 5, Tile.EMPTY);
  w.tiles[tileIndex(w.outpost.tx, w.outpost.ty)] = Tile.OUTPOST;
  w.outpost.owner = 0;
  w.outpost.capturing = 0;
  w.outpost.progress = 1;
  const me = place(w, 1, 0, w.outpost.tx + 1, w.outpost.ty, WeaponId.HAMMER);
  me.res.ore = STRUCTURES.campfire.cost.ore + BOT.oreReserve;
  run(w, [[me, new BotBrain(me.id)]], 60);
  const mine = [...w.structures.values()].filter((s) => s.owner === me.id);
  assert.equal(mine.length, 1, '망치를 든 봇이 짓지 않으면 기지·건설 경제가 봇 판에서 통째로 사라진다');
  assert.equal(mine[0].type, 'campfire');
});

test('쉬움 봇은 건설·폭탄 같은 보조 행동을 하지 않는다', () => {
  const w = combatWorld();
  fill(w, w.outpost.tx - 5, w.outpost.ty - 5, w.outpost.tx + 5, w.outpost.ty + 5, Tile.EMPTY);
  w.tiles[tileIndex(w.outpost.tx, w.outpost.ty)] = Tile.OUTPOST;
  w.outpost.owner = 0; w.outpost.capturing = 0; w.outpost.progress = 1;
  const me = place(w, 1, 0, w.outpost.tx + 1, w.outpost.ty, WeaponId.HAMMER);
  me.res.ore = 500;
  run(w, [[me, new BotBrain(me.id, 'easy')]], 60);
  assert.equal([...w.structures.values()].filter((s) => s.owner === me.id).length, 0,
    '쉬움이 어려움과 같은 판단을 하면 난이도가 조준 오차 하나로 줄어든다');
});

// ── 고지를 목표로 ───────────────────────────────────────────────────────────

test('고지가 목표면 고지를 등지고 멀리 있는 적을 쫓아가지 않는다', () => {
  const w = combatWorld();
  const cx = w.outpost.tx, cy = w.outpost.ty;
  fill(w, cx - 3, cy - 18, cx + 3, cy + 3, Tile.EMPTY);
  // 나는 고지 바로 북쪽, 적은 그보다 한참 북쪽(고지에서 먼 쪽).
  const me = place(w, 1, 0, cx, cy - 3, WeaponId.DAGGER);
  place(w, 2, 1, cx, cy - 16, WeaponId.DAGGER, false);
  const brain = new BotBrain(me.id, 'hard');
  run(w, [[me, brain]], settle * 2);
  assert.notEqual(brain.intent, 'fight',
    '고지를 비우고 멀리 적을 쫓으면 고지를 내준다 — 실측으로 전투 판단의 37%가 고지 8칸 밖이었다');
});

test('고지로 가는 길목의 무장한 적은 상대한다', () => {
  const w = combatWorld();
  const cx = w.outpost.tx, cy = w.outpost.ty;
  fill(w, cx - 3, cy - 18, cx + 3, cy + 3, Tile.EMPTY);
  // 나는 북쪽 멀리, 적은 나와 고지 사이.
  const me = place(w, 1, 0, cx, cy - 16, WeaponId.DAGGER);
  place(w, 2, 1, cx, cy - 11, WeaponId.DAGGER, false);
  const brain = new BotBrain(me.id, 'hard');
  run(w, [[me, brain]], settle * 2);
  assert.equal(brain.intent, 'fight', '길을 막은 적을 지나쳐 가면 등 뒤에서 맞는다');
});

test('어느 기지에서 출발하든 무장한 봇은 2분 안에 고지에 닿는다', () => {
  // 기지는 못 파는 암반 고리에 출구가 둘뿐이다. 앞만 보고 걷던 봇은 셋 중 하나가 2분 내내
  // 고리 안을 맴돌았다. 거리 지도(host/ai/flow.ts)로 가면 시드·스폰과 상관없이 닿아야 한다.
  const mode = getMode('ffa');
  const misses = [];
  for (const seed of [11, 22, 33, 44, 55, 66]) {
    const w = createWorld({ seed, mode: 'ffa', spawnCount: mode.spawnCount });
    const p = createPlayer(w, 1, 'p', mode.assignTeam(w, 1), true);
    startRound(w, mode);
    while (w.phase !== Phase.COMBAT) stepWorld(w, mode);
    p.weapon = WeaponId.SPEAR; // 무기 찾기 단계를 건너뛰고 길 찾기만 본다
    const brain = new BotBrain(p.id, 'normal');
    const cx = tileCenter(w.outpost.tx), cy = tileCenter(w.outpost.ty);
    let reached = false;
    for (let t = 0; t < TICK_HZ * 120 && !reached; t++) {
      brain.think(w, p);
      stepWorld(w, mode);
      reached = Math.hypot(p.x - cx, p.y - cy) < TILE * 3;
    }
    if (!reached) misses.push(seed);
  }
  assert.deepEqual(misses, [], `시드 ${misses.join(', ')}에서 2분 안에 고지에 못 왔다`);
});
