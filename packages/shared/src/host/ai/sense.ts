/**
 * 봇의 감각: 무엇이 보이고, 어디가 뚫려 있고, 무엇이 값지은가.
 *
 * 판단(decide)과 실행(act)이 공유하는 조회만 모았다. 전부 월드를 읽기만 한다.
 * `@gojijeon/shared` 밖을 import 하지 않는다 — 이 코드는 다음 단계에서
 * 브라우저 안 싱글 플레이에서도 그대로 돈다.
 */
import { BOT, PLAYER, TILE, OUTPOST } from '../../config/balance.js';
import { angleDelta, dist2, tileCenter, tileIndex, toTileX, toTileY } from '../../math.js';
import { losClear } from '../../sim/combat.js';
import { circleFits, getTile } from '../../sim/world.js';
import { Tile, isMineable } from '../../tiles.js';
import { type Drop, type Player, type TeamId, type World } from '../../types.js';
import { STARTING_WEAPON, swingSeconds, weaponDef, type WeaponId } from '../../weapons.js';
import { RarityId, rarityDef, type Rarity } from '../../rarity.js';

/**
 * 무기의 전투 가치(초당 피해 단위). 레지스트리에서 파생하므로 무기를 추가해도
 * 손댈 필요가 없다. 종류별로 "피해"의 뜻이 달라서 kind로만 가른다.
 *
 * 등급은 전투가 곱하는 그대로 피해 쪽에만 곱한다. 그래서 "흔한 창 vs 전설 단검"을
 * 사람과 같은 저울로 잰다 — 등급 순위를 따로 두면 전설 방패를 들고 창을 지나치는 봇이 생긴다.
 */
export const weaponValue = (id: WeaponId | null, rarity: Rarity = RarityId.COMMON): number => {
  if (!id) return 0;
  const def = weaponDef(id);
  const scale = rarityDef(rarity).damageMultiplier;
  switch (def.kind) {
    // 폭탄은 한 번 쓰면 맨손이 된다. 초당 피해로 환산하면 단검보다 높게 나와서
    // 단검을 버리고 폭탄을 줍는 봇이 생겼다 — 따로 낮게 매긴다.
    case 'throwable': return (def.explosion?.damage ?? 0) * scale * BOT.throwableWorthPerDamage;
    case 'shield': return (def.damage * scale) / swingSeconds(def) + BOT.shieldWorth;
    default: {
      const perHit = def.projectile ? def.projectile.damage : def.damage;
      return (perHit * scale) / swingSeconds(def);
    }
  }
};

const BASE_VALUE = weaponValue(STARTING_WEAPON);

/** 기본 지급품(곡괭이)보다 나은 걸 들었는가. 아니면 싸움을 피한다. */
export const isArmed = (p: Player): boolean => weaponValue(p.weapon, p.weaponRarity) > BASE_VALUE;

export const outpostCenter = (w: World): { x: number; y: number } =>
  ({ x: tileCenter(w.outpost.tx), y: tileCenter(w.outpost.ty) });

export const onOutpost = (w: World, x: number, y: number, slack = 0): boolean => {
  const c = outpostCenter(w);
  return dist2(x, y, c.x, c.y) <= (OUTPOST.radius + slack) ** 2;
};

/**
 * 인지 거리 안에서 **눈에 보이는** 적. 가까운 순.
 *
 * 시야 판정이 없던 시절 봇은 벽 너머의 적을 향해 직진하다 그대로 땅을 팠다.
 * 사람 눈에는 "벽에 대고 삽질하는 봇"으로 보였다.
 */
export const visibleEnemies = (w: World, p: Player): Player[] => {
  const out: Array<{ o: Player; d: number }> = [];
  for (const o of w.players.values()) {
    if (!o.alive || o.team === p.team) continue;
    const d = dist2(p.x, p.y, o.x, o.y);
    if (d > BOT.aggroRange ** 2) continue;
    if (!losClear(w, p.x, p.y, o.x, o.y)) continue;
    out.push({ o, d });
  }
  return out.sort((a, b) => a.d - b.d).map((e) => e.o);
};

/** 이 방향으로 몸이 막히지 않고 몇 px 갈 수 있는가(최대 look). */
export const clearance = (w: World, p: Player, angle: number, look: number): number => {
  const step = TILE * 0.5;
  const cx = Math.cos(angle), cy = Math.sin(angle);
  for (let d = step; d <= look; d += step) {
    if (!circleFits(w, p.x + cx * d, p.y + cy * d, PLAYER.radius, p.team)) return d - step;
  }
  return look;
};

/**
 * 원하는 방향 근처에서 가장 나은 진행 방향을 고른다(로컬 스티어링).
 *
 * 전역 길찾기 대신 앞 몇 칸만 본다. 이미 뚫린 땅굴이 비슷한 방향으로 나 있으면
 * 그쪽으로 걷고, 없으면 원래 방향 그대로 판다 — "막히면 판다"는 이 게임의
 * 이동 방식을 지키면서, 옆에 길을 두고 벽을 파는 어색함만 없앤다.
 * A*는 넣지 않았다. 봇만 지형을 꿰뚫어 보는 게임이 되고, 브라우저에서도 돌아야 한다.
 *
 * openWeight: 뚫린 정도를 방향 일치보다 얼마나 중시하는가. 도망칠 때 크게 준다.
 */
export const pickDirection = (
  w: World, p: Player, desired: number, maxOffset: number, openWeight: number,
): { angle: number; clear: number } => {
  const look = BOT.steerLookTiles * TILE;
  let best = { angle: desired, clear: clearance(w, p, desired, look) };
  let bestScore = 1 + openWeight * (best.clear / look);
  const steps = 6;
  for (let i = 1; i <= steps; i++) {
    const off = (maxOffset * i) / steps;
    for (const s of [-1, 1]) {
      const angle = desired + s * off;
      const clear = clearance(w, p, angle, look);
      const score = Math.cos(off) + openWeight * (clear / look);
      if (score > bestScore) { bestScore = score; best = { angle, clear }; }
    }
  }
  return best;
};

/**
 * 조준선 앞에 팔 수 있는 칸이 있는가. 있으면 휘두르고, 없으면 버튼을 뗀다.
 * 아군 건축물은 판 칸으로 치지 않는다 — 제 편 벽을 허무는 봇이 된다.
 */
export const diggableAhead = (
  w: World, team: TeamId, x: number, y: number, angle: number, reach: number,
): boolean => {
  const step = TILE * 0.3;
  const cx = Math.cos(angle), cy = Math.sin(angle);
  for (let d = step; d <= reach; d += step) {
    const tx = toTileX(x + cx * d), ty = toTileY(y + cy * d);
    const id = getTile(w, tx, ty);
    if (id === Tile.EMPTY || id === Tile.SHARD_NODE || id === Tile.OUTPOST) continue;
    if (id === Tile.STRUCTURE) {
      const s = w.structures.get(tileIndex(tx, ty));
      return !!s && s.team !== team;
    }
    return isMineable(id);
  }
  return false;
};

/** 조준선을 따라 처음 만나는 막힌 칸까지의 거리. 폭탄으로 길을 낼지 판단할 때 쓴다. */
export const wallDistance = (w: World, p: Player, angle: number, max: number): number => {
  const step = TILE * 0.3;
  const cx = Math.cos(angle), cy = Math.sin(angle);
  for (let d = step; d <= max; d += step) {
    const id = getTile(w, toTileX(p.x + cx * d), toTileY(p.y + cy * d));
    if (id !== Tile.EMPTY && id !== Tile.OUTPOST) return d;
  }
  return Infinity;
};

/**
 * 무기를 캐러 갈 때 팔 칸.
 *
 * 광맥이 근처에 있으면 광맥 — 무기가 나올 확률이 흙벽의 다섯 배라 사람도 이걸 노린다.
 * 없으면 고지 쪽으로 난 흙벽을 판다. 고지로 가는 길 자체가 무기 추첨이 된다.
 */
/** 이 사람 혼자인 팀인가(개인전). 동료가 없으면 고지를 대신 맡아 줄 사람도 없다. */
export const isSolo = (w: World, p: Player): boolean => {
  for (const o of w.players.values()) if (o.id !== p.id && o.team === p.team) return false;
  return true;
};

export const digTarget = (w: World, p: Player): { tx: number; ty: number } | null => {
  const ptx = toTileX(p.x), pty = toTileY(p.y);
  const solo = isSolo(w, p);
  const toCenter = Math.atan2(tileCenter(w.outpost.ty) - p.y, tileCenter(w.outpost.tx) - p.x);
  let best: { tx: number; ty: number } | null = null;
  let bestScore = Infinity;
  const r = Math.ceil(BOT.oreSearchRange / TILE);
  for (let ty = pty - r; ty <= pty + r; ty++) {
    for (let tx = ptx - r; tx <= ptx + r; tx++) {
      const id = getTile(w, tx, ty);
      const d = Math.hypot(tx - ptx, ty - pty);
      let score: number;
      // 광맥도 고지 쪽에 있는 것만 판다. 파면서 고지로 다가가게 — 무기를 찾는 길이 곧 고지 가는 길.
      const off = Math.abs(angleDelta(Math.atan2(ty - pty, tx - ptx), toCenter));
      if (id === Tile.CACHE) {
        score = d - r; // 반드시 무기가 나온다. 어느 광맥보다 먼저.
      } else if (id === Tile.ORE_VEIN) {
        if (off > BOT.digTowardHillRad) continue;
        // 개인전: 고지까지 직선 위(앞쪽, 옆으로 soloDigCorridor 안)의 광맥만.
        if (solo && (d * Math.cos(off) < 0 || d * Math.sin(off) * TILE > BOT.soloDigCorridor)) continue;
        score = d;
      } else if (id === Tile.SOFT_WALL && d <= BOT.wallSearchTiles) {
        if (off > Math.PI / 3) continue;
        score = r + d; // 광맥이 하나라도 있으면 그쪽이 먼저다.
      } else continue;
      if (score < bestScore) { bestScore = score; best = { tx, ty }; }
    }
  }
  return best;
};

/** 지금 든 것보다 확실히 나은 무기 드롭. 가치 차이에서 거리 값을 뺀 점수로 고른다. */
export const bestUpgrade = (w: World, p: Player): { drop: Drop; gain: number } | null => {
  const mine = weaponValue(p.weapon, p.weaponRarity);
  let best: { drop: Drop; gain: number } | null = null;
  let bestScore = 0;
  for (const d of w.drops) {
    if (d.kind !== 'weapon' || w.tick < d.pickupTick) continue;
    const dd = dist2(p.x, p.y, d.x, d.y);
    if (dd > BOT.lootRange ** 2) continue;
    const gain = weaponValue(d.weapon, d.rarity) - mine;
    const score = gain - Math.sqrt(dd) / TILE;
    if (gain > 0 && score > bestScore) { bestScore = score; best = { drop: d, gain }; }
  }
  return best;
};

export const nearestHealth = (w: World, p: Player): Drop | null => {
  let best: Drop | null = null;
  let bestD = BOT.healRange ** 2;
  for (const d of w.drops) {
    if (d.kind !== 'health') continue;
    const dd = dist2(p.x, p.y, d.x, d.y);
    if (dd < bestD) { bestD = dd; best = d; }
  }
  return best;
};

/** 이 적 둘레에 다른 적이 몇이나 붙어 있는가. 폭탄 표적 고르기용. */
export const clusterSize = (foes: readonly Player[], o: Player): number => {
  let n = 0;
  for (const f of foes) if (dist2(f.x, f.y, o.x, o.y) <= BOT.clusterRadius ** 2) n++;
  return n;
};
