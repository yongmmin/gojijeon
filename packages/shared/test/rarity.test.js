/**
 * 무기 등급 규칙.
 *
 * 등급은 파는 손을 멈추지 않게 하는 장치다. 그게 성립하려면 세 가지가 지켜져야 한다 —
 * 추첨이 표를 따르고, 등급이 실제로 싸움에 차이를 내고, 손에서 손으로 옮겨 가도 잃지 않는다.
 *
 * 사전 조건: `npm run build:shared`
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  Button, PLAYER, Phase, RARITY, RARITIES, RarityId, Tile, WeaponId,
  createPlayer, createWorld, dropHeld, killPlayer, pickup, rarityOdds, rollRarity,
  ModeId, rollTileLoot, stepWorld, teamMode, tileCenter, tileIndex, wantedTeam,
} from '@gojijeon/shared';
// 봇 저울은 공개 API가 아니라 내부 모듈에서 직접 읽는다.
import { bestUpgrade, weaponValue } from '../dist/host/ai/sense.js';

const combatWorld = () => {
  const w = createWorld({ seed: 1234, mode: teamMode.id, spawnCount: teamMode.spawnCount });
  w.phase = Phase.COMBAT;
  w.phaseEndTick = 1_000_000;
  return w;
};

const addPlayerAt = (w, id, team, tx, ty, weapon, rarity = RarityId.COMMON) => {
  const p = createPlayer(w, id, `p${id}`, team);
  p.alive = true;
  p.spectating = false;
  p.x = tileCenter(tx);
  p.y = tileCenter(ty);
  p.weapon = weapon;
  p.weaponRarity = rarity;
  p.invulnUntilTick = 0;
  return p;
};

const clearArea = (w, tx, ty, r) => {
  for (let y = ty - r; y <= ty + r; y++) {
    for (let x = tx - r; x <= tx + r; x++) {
      const i = tileIndex(x, y);
      w.tiles[i] = Tile.EMPTY;
      w.tileHp[i] = 0;
    }
  }
};

/** 한 대 때려서 깎인 체력. */
const oneHit = (weapon, rarity) => {
  const w = combatWorld();
  clearArea(w, 40, 40, 4);
  const a = addPlayerAt(w, 1, 0, 40, 40, weapon, rarity);
  const b = addPlayerAt(w, 2, 1, 41, 40, WeaponId.PICKAXE);
  a.input.aim = 0;
  a.input.buttons = Button.PRIMARY;
  for (let i = 0; i < 40 && b.hp === PLAYER.maxHp; i++) stepWorld(w, teamMode);
  return PLAYER.maxHp - b.hp;
};

test('등급 추첨은 표의 가중치를 따른다', () => {
  // 경계값을 지목한다. 0은 흔함, 1에 가까우면 전설.
  assert.equal(rollRarity(0), RarityId.COMMON);
  assert.equal(rollRarity(0.999999), RarityId.LEGENDARY);

  // 고르게 굴려 세면 표의 비율이 그대로 나와야 한다.
  const N = 10_000;
  const count = RARITIES.map(() => 0);
  for (let i = 0; i < N; i++) count[rollRarity((i + 0.5) / N)]++;
  for (const o of rarityOdds()) {
    const got = (count[o.id] / N) * 100;
    assert.ok(
      Math.abs(got - o.percent) < 0.1,
      `${RARITIES[o.id].name.ko}가 ${got.toFixed(2)}% — 표는 ${o.percent.toFixed(2)}%. 안내판의 숫자가 거짓말이 된다`,
    );
  }
});

test('등급이 오를수록 드물어진다 — 전설이 흔하면 전설이 아니다', () => {
  const odds = rarityOdds();
  for (let i = 1; i < odds.length; i++) {
    assert.ok(odds[i].percent < odds[i - 1].percent, `${RARITIES[i].name.ko}가 아래 등급보다 흔하다`);
  }
  // 반대로 너무 드물면 판마다 아무도 못 본다. 한 판에 수십 자루가 나오니 1%는 넘어야 한다.
  assert.ok(odds[odds.length - 1].percent >= 1, '전설이 1% 밑이면 "있다는데 본 적 없는" 등급이 된다');
});

test('등급 피해 배수는 실제 근접 피해에 곱해진다', () => {
  const common = oneHit(WeaponId.SPEAR, RarityId.COMMON);
  const legend = oneHit(WeaponId.SPEAR, RarityId.LEGENDARY);
  assert.ok(common > 0, '흔한 창이 아예 안 맞았다 — 시험 배치가 틀렸다');
  assert.equal(
    legend, Math.round(common * RARITY.damageMultiplier[RarityId.LEGENDARY]),
    '전설 창이 흔한 창과 같은 피해다 — 등급이 색칠일 뿐이 된다',
  );
});

test('등급 피해 배수는 투사체에도 쏘는 순간 실린다', () => {
  const w = combatWorld();
  clearArea(w, 40, 40, 6);
  const p = addPlayerAt(w, 1, 0, 40, 40, WeaponId.BOW, RarityId.EPIC);
  p.input.aim = 0;
  p.input.buttons = Button.PRIMARY;
  for (let i = 0; i < 20 && w.projectiles.length === 0; i++) stepWorld(w, teamMode);
  const arrow = w.projectiles[0];
  assert.ok(arrow, '화살이 안 나갔다');
  assert.equal(arrow.damageScale, RARITY.damageMultiplier[RarityId.EPIC]);
  // 쏜 뒤 무기를 바꿔도 이미 날아가는 화살은 쏠 때의 등급 그대로다.
  p.weaponRarity = RarityId.COMMON;
  assert.equal(arrow.damageScale, RARITY.damageMultiplier[RarityId.EPIC]);
});

test('등급은 버리고 줍고 죽어도 그 자루를 따라간다', () => {
  const w = combatWorld();
  clearArea(w, 40, 40, 4);
  const a = addPlayerAt(w, 1, 0, 40, 40, WeaponId.DAGGER, RarityId.LEGENDARY);
  const b = addPlayerAt(w, 2, 1, 40, 40, WeaponId.PICKAXE);

  dropHeld(w, a);
  assert.equal(a.weaponRarity, RarityId.COMMON, '맨손인데 등급이 남았다');
  const drop = w.drops.find((d) => d.kind === 'weapon');
  assert.equal(drop.rarity, RarityId.LEGENDARY, '버린 전설 단검이 바닥에서 흔함이 됐다');

  w.tick = drop.pickupTick;
  assert.equal(pickup(w, b).ok, true);
  assert.equal(b.weapon, WeaponId.DAGGER);
  assert.equal(b.weaponRarity, RarityId.LEGENDARY, '주운 사람 손에서 등급이 사라졌다');
  // b가 들고 있던 곡괭이는 흔함으로 떨어진다.
  assert.equal(w.drops.find((d) => d.weapon === WeaponId.PICKAXE)?.rarity, RarityId.COMMON);

  // 죽으면 등급째 떨어진다 — 전설을 든 사람을 잡는 것이 곧 전설을 얻는 길이다.
  killPlayer(w, b, a.id);
  const loot = w.drops.find((d) => d.weapon === WeaponId.DAGGER);
  assert.equal(loot?.rarity, RarityId.LEGENDARY, '죽은 사람의 전설이 흔함으로 떨어졌다');
});

test('파낸 무기에는 등급이 붙고 loot 이벤트가 그 등급을 알린다', () => {
  const w = combatWorld();
  // 순서대로: 나올 확률 통과(0) → 무기 종류(0) → 등급(전설 끝자락).
  const seq = [0, 0, 0.999999];
  rollTileLoot(w, 40, 40, Tile.SOFT_WALL, () => seq.shift());
  assert.equal(w.drops[0].rarity, RarityId.LEGENDARY);
  const ev = w.events.find((e) => e.t === 'loot');
  assert.equal(ev?.rarity, RarityId.LEGENDARY, '클라가 전설 연출을 띄울 근거가 없다');
});

test('기지 무기 광맥은 희귀 밑으로 나오지 않는다 — 첫 무기부터 등급이 보여야 한다', () => {
  const w = combatWorld();
  for (let i = 0; i < 50; i++) {
    const seq = [0, 0, i / 50];
    rollTileLoot(w, 40, 40, Tile.CACHE, () => seq.shift());
  }
  const lowest = Math.min(...w.drops.filter((d) => d.kind === 'weapon').map((d) => d.rarity));
  assert.ok(lowest >= RARITY.cacheFloor, '무기 광맥에서 흔함이 나왔다 — 첫 무기가 흰색이면 등급이 있다는 걸 모른다');
  // 바닥만 올린다. 위쪽(영웅·전설) 확률까지 올리면 기지에서 전설을 쥐고 나오는 판이 잦아진다.
  assert.equal(rollRarity(0.999999, RARITY.cacheFloor), RarityId.LEGENDARY);
  assert.equal(rollRarity(0.95, RARITY.cacheFloor), rollRarity(0.95), '바닥 위쪽 확률이 바뀌었다');
});

test('봇은 같은 무기라도 더 높은 등급을 업그레이드로 본다', () => {
  assert.ok(
    weaponValue(WeaponId.DAGGER, RarityId.EPIC) > weaponValue(WeaponId.DAGGER, RarityId.COMMON),
    '봇 저울이 등급을 못 본다 — 흔한 단검을 들고 전설 단검을 지나친다',
  );
  const w = combatWorld();
  clearArea(w, 40, 40, 4);
  const bot = addPlayerAt(w, 1, 0, 40, 40, WeaponId.DAGGER, RarityId.COMMON);
  w.drops.push({
    id: 99, kind: 'weapon', weapon: WeaponId.DAGGER, rarity: RarityId.LEGENDARY, amount: 1,
    x: tileCenter(41), y: tileCenter(40), dieTick: 1e9, pickupTick: 0,
  });
  assert.equal(bestUpgrade(w, bot)?.drop.id, 99, '바로 옆 전설 단검을 업그레이드로 안 본다');
});

test('라운드를 1등보다 덜 이긴 쪽이 판 무기는 등급을 두 번 굴려 좋은 쪽을 갖는다', () => {
  const w = createWorld({ seed: 21, mode: ModeId.FFA, spawnCount: 8 });
  w.score = { 0: 2, 1: 0 };
  // 무기 확률 통과(0) → 종류(0) → 등급 1차(흔함) → 2차(전설 끝자락)
  const seq = [0, 0, 0, 0.999];
  rollTileLoot(w, 40, 40, Tile.SOFT_WALL, () => seq.shift(), 1);
  assert.equal(w.drops.at(-1).rarity, RarityId.LEGENDARY, '뒤진 쪽의 운이 없으면 2:0이 된 판을 아무도 계속하지 않는다');
  const seq2 = [0, 0, 0, 0.999];
  rollTileLoot(w, 41, 40, Tile.SOFT_WALL, () => seq2.shift(), 0);
  assert.equal(w.drops.at(-1).rarity, RarityId.COMMON, '1등에게까지 운을 주면 역전 장치가 아니라 그냥 확률 상승이다');
});

test('혼자 가장 많이 이긴 사람만 현상수배가 되고, 동점이면 아무도 아니다', () => {
  const w = createWorld({ seed: 22, mode: ModeId.FFA, spawnCount: 8 });
  assert.equal(wantedTeam(w.score), null, '아무도 못 이긴 첫 라운드에 표적이 있으면 안 된다');
  w.score = { 0: 1, 1: 1 };
  assert.equal(wantedTeam(w.score), null);
  w.score = { 0: 2, 1: 1 };
  assert.equal(wantedTeam(w.score), 0);
});

test('현상수배를 적이 잡으면 그가 든 무기가 한 등급 올라 떨어진다', () => {
  const w = createWorld({ seed: 23, mode: ModeId.FFA, spawnCount: 8 });
  const a = createPlayer(w, 1, 'a', 0);
  const b = createPlayer(w, 2, 'b', 1);
  w.score = { 0: 2 };
  a.alive = true;
  a.weapon = WeaponId.SPEAR;
  a.weaponRarity = RarityId.RARE;
  killPlayer(w, a, b.id);
  const drop = w.drops.find((d) => d.kind === 'weapon');
  assert.equal(drop.rarity, RarityId.EPIC, '1등을 잡아도 얻는 게 같으면 아무도 1등을 노리지 않는다');
  assert.ok(w.events.some((e) => e.t === 'wanted' && e.id === b.id), '클라가 "현상금 획득"을 띄울 사건이 없다');
});
