/**
 * 봇의 판단: 지금 무엇을 할 것인가.
 *
 * 우선순위 목록을 위에서부터 훑던 예전 방식은 "체력이 31이면 싸우고 29면
 * 도망친다"처럼 경계에서 뚝뚝 끊겼고, 상황 둘을 함께 보지 못했다(구급품이
 * 도망치는 방향에 있는데도 무시하는 식). 그래서 할 수 있는 일마다 점수를 매겨
 * 가장 높은 것을 고른다. 다만 점수 공식은 손으로 읽을 수 있는 크기로 둔다 —
 * 행동 트리·학습 같은 것은 이 게임의 행동 가짓수에 비해 과하다.
 * 점수 표는 balance.ts의 BOT.score에 있다.
 */
import { STRUCTURES, StructureId, type StructureId as StructureIdT } from '../../buildings.js';
import { BOT, BUILDING, OUTPOST, PLAYER, TILE, type BotDifficulty } from '../../config/balance.js';
import { dist2, tileCenter, tileXOf, tileYOf, toTileX, toTileY } from '../../math.js';
import { canBuildAt } from '../../sim/actions.js';
import { getTile, isBlocked } from '../../sim/world.js';
import { isOutsideZone, zoneCenter } from '../../sim/zone.js';
import { isMineable } from '../../tiles.js';
import { Phase, type Player, type PlayerId, type World } from '../../types.js';
import { weaponDef } from '../../weapons.js';
import type { BotWeights } from './weights.js';
import {
  bestUpgrade, clusterSize, digTarget, isArmed, nearestHealth, onOutpost, outpostCenter, isSolo,
} from './sense.js';


export type BotProfile = (typeof BOT.difficulty)[BotDifficulty];

export type Intent =
  | 'flee' | 'evade' | 'heal' | 'loot' | 'fight' | 'build' | 'hold' | 'advance' | 'mine';

export interface Plan {
  intent: Intent;
  x: number;
  y: number;
  foe: Player | null;
  /**
   * 판단하던 순간에 본 표적의 속도와 그 틱. 실행은 이 "기억 속 모습"을 겨눈다 —
   * 판단 주기가 긴 봇(쉬움)일수록 움직이는 적을 늦게 따라가 헛손질을 한다.
   * 사람의 반응 지연을 별도 장치 없이 판단 주기 하나로 흉내 낸 것이다.
   */
  vx: number;
  vy: number;
  tick: number;
  /** intent가 build일 때 지을 것. */
  structure: StructureIdT | null;
  score: number;
}

/** 판단과 실행이 함께 읽는 봇 한 명의 기억. */
export interface Mind {
  readonly id: PlayerId;
  readonly prof: BotProfile;
  /** 시야에 들어와 있고, 반응 시간이 지나 "알아챈" 적. 가까운 순. */
  noticed: Player[];
  plan: Plan;
  aimError: number;
  strafeSign: number;
  /** 파고 있는 칸. 다 팔 때까지 유지한다 — 매 판단마다 바꾸면 반쯤 판 벽이 널린다. */
  digTarget: { tx: number; ty: number } | null;
  /** 무기를 찾기 시작한 틱(전투 시작 또는 부활). 너무 오래 못 찾으면 포기하고 고지로 간다. */
  searchSinceTick: number;
  /** 이 틱까지는 위협이 안 보여도 물러난다(도망 이력). */
  fleeUntilTick: number;
  /** 판단 점수표와 기준값(weights.ts). */
  readonly w: BotWeights;
}

export const idlePlan = (x: number, y: number): Plan =>
  ({ intent: 'advance', x, y, foe: null, vx: 0, vy: 0, tick: 0, structure: null, score: 0 });

const plan = (intent: Intent, x: number, y: number, score: number, foe: Player | null = null): Plan =>
  ({ intent, x, y, foe, vx: foe?.vx ?? 0, vy: foe?.vy ?? 0, tick: 0, structure: null, score });

/**
 * 팀 안에서 고지로 곧장 갈지, 무기를 캐러 갈지. 봇 id 순서로 나눈다.
 *
 * 매번 같은 봇이 같은 역할을 맡아야 한다. 무작위로 고르면 판단할 때마다 역할이
 * 바뀌어 봇이 고지와 광맥 사이를 오락가락한다.
 */
const isMiner = (w: World, p: Player): boolean => {
  const mates = [...w.players.values()].filter((o) => o.bot && o.team === p.team).map((o) => o.id).sort((a, b) => a - b);
  // 혼자인 팀(개인전)에는 고지를 맡길 동료가 없다. 곡괭이로 고지에 가 봐야
  // 곡괭이끼리 비비며 경합만 늘린다 — 실측으로 개인전 시간 초과가 40%에서 60%로 늘었다.
  if (mates.length <= 1) return true;
  const i = mates.indexOf(p.id);
  return Math.floor((i + 1) * BOT.minerShare) > Math.floor(i * BOT.minerShare);
};

/** 무장한 적 중 가장 가까운 것. 곡괭이만 든 적은 위협으로 치지 않는다. */
const nearestThreat = (m: Mind): Player | null => m.noticed.find(isArmed) ?? null;

/** 채굴 담당이 아직 무기를 찾는 중인가. 이때는 고지가 아니라 광맥이 목표다. */
const isSearching = (w: World, p: Player, m: Mind): boolean => {
  const giveUp = isSolo(w, p) ? BOT.soloGiveUpTicks : BOT.minerGiveUpTicks;
  return !isArmed(p) && isMiner(w, p) && (w.phase !== Phase.COMBAT || w.tick - m.searchSinceTick < giveUp);
};

const fightOptions = (w: World, p: Player, m: Mind, out: Plan[]): void => {
  if (m.noticed.length === 0) return;
  const c = outpostCenter(w);
  const def = p.weapon ? weaponDef(p.weapon) : null;

  // 표적: 고지 위의 적 > 뭉친 적(폭탄) > 가까운 적.
  let foe = m.noticed[0];
  let best = -Infinity;
  for (const o of m.noticed) {
    let s = -Math.sqrt(dist2(p.x, p.y, o.x, o.y)) / TILE;
    if (onOutpost(w, o.x, o.y)) s += 6;
    if (def?.kind === 'throwable') s += clusterSize(m.noticed, o) * 4;
    s += (1 - o.hp / PLAYER.maxHp) * 4; // 다친 적을 마무리하는 건 사람도 하는 판단이다
    if (s > best) { best = s; foe = o; }
  }

  const d = Math.sqrt(dist2(p.x, p.y, foe.x, foe.y));
  // 고지가 목표면(전투 중, 무기 찾는 중이 아니면) 고지를 **등지고** 쫓아가지 않는다:
  // 적이 고지에서 멀고, 나보다도 고지에서 더 멀면(쫓으면 고지에서 멀어지면) 곁의 적이 아닌 한 둔다.
  // 처음에는 "고지에서 먼 적은 무조건"으로 묶었더니, 고지로 가는 길목 4칸 앞의 무장한 적을
  // 지나쳐 갔다. 길목의 적은 상대해야 한다.
  const anchored = w.phase === Phase.COMBAT && !isSearching(w, p, m);
  // "더 멀다"에는 여유를 둔다. 0.4칸 차이로 옆에 선 적까지 등 뒤로 치면 지나쳐 간다.
  const foeHill = Math.sqrt(dist2(foe.x, foe.y, c.x, c.y));
  const behind = foeHill > m.w.holdLeash && foeHill > Math.sqrt(dist2(p.x, p.y, c.x, c.y)) + m.w.chaseSlack;
  if (anchored && behind && d > m.w.selfDefense) return;

  if (isArmed(p)) {
    let s = m.w.score.fight + (onOutpost(w, foe.x, foe.y) ? m.w.score.foeOnPoint : 0);
    // 이길 만한 싸움인가: 내 체력과 상대 체력의 차이를 조금 반영한다.
    s += ((p.hp - foe.hp) / PLAYER.maxHp) * m.w.score.hpEdge;
    out.push(plan('fight', foe.x, foe.y, s, foe));
    return;
  }
  // 곡괭이뿐이면 웬만하면 피한다. 다만 붙었거나 고지에서 밀어내야 하면 싸운다.
  if (d <= m.w.cornerRange) out.push(plan('fight', foe.x, foe.y, m.w.score.cornered, foe));
  else if (isArmed(foe) && d <= m.w.evadeRange) out.push(plan('evade', foe.x, foe.y, m.w.score.evade, foe));
  else if (!isArmed(foe) && onOutpost(w, foe.x, foe.y, TILE)) out.push(plan('fight', foe.x, foe.y, m.w.score.brawl, foe));
};

/** 고지 근처에서 지을 만한 것과 자리. 망치 + 자원 + 고요할 때만. */
const buildOption = (w: World, p: Player, m: Mind): Plan | null => {
  if (!m.prof.usesUtility || m.noticed.length > 0) return null;
  const def = p.weapon ? weaponDef(p.weapon) : null;
  if (!def || def.buildPower <= 0) return null;
  if (w.outpost.capturing !== p.team || !onOutpost(w, p.x, p.y, TILE * 2)) return null;

  const afford = (id: StructureIdT): boolean =>
    p.res.ore >= STRUCTURES[id].cost.ore + BOT.oreReserve && p.res.shard >= STRUCTURES[id].cost.shard;

  // 포탑이 최우선, 없으면 화톳불. 둘 다 고지를 오래 들고 있게 해 주는 건물이다.
  // 벽은 짓지 않는다: 봇은 지형 전체를 보지 못하므로 제 편 진입로를 막기 쉽다.
  let want: StructureIdT | null = null;
  if (afford(StructureId.TURRET)) want = StructureId.TURRET;
  else if (afford(StructureId.CAMPFIRE) && !hasNearby(w, p, StructureId.CAMPFIRE)) want = StructureId.CAMPFIRE;
  if (!want) return null;

  const site = buildSite(w, p, want);
  if (!site) return null;
  return { ...plan('build', tileCenter(site.tx), tileCenter(site.ty), m.w.score.build), structure: want };
};

const hasNearby = (w: World, p: Player, type: StructureIdT): boolean => {
  const c = outpostCenter(w);
  for (const s of w.structures.values()) {
    if (s.type !== type || s.team !== p.team) continue;
    const sx = tileCenter(tileXOf(s.tile)), sy = tileCenter(tileYOf(s.tile));
    if (dist2(sx, sy, c.x, c.y) <= (OUTPOST.radius + TILE * 2) ** 2) return true;
  }
  return false;
};

/**
 * 고지 둘레 안, 지금 닿는 칸 중 지을 수 있는 곳.
 * 막는 건물(포탑)은 사방이 트인 칸에만 세운다 — 좁은 통로에 세우면 길이 막힌다.
 */
const buildSite = (w: World, p: Player, type: StructureIdT): { tx: number; ty: number } | null => {
  const c = outpostCenter(w);
  const reach = Math.ceil(BUILDING.range / TILE);
  const ptx = toTileX(p.x), pty = toTileY(p.y);
  for (let ty = pty - reach; ty <= pty + reach; ty++) {
    for (let tx = ptx - reach; tx <= ptx + reach; tx++) {
      if (tx === w.outpost.tx && ty === w.outpost.ty) continue;
      if (dist2(tileCenter(tx), tileCenter(ty), c.x, c.y) > OUTPOST.radius ** 2) continue;
      if (!canBuildAt(w, p, tx, ty).ok) continue;
      if (STRUCTURES[type].solid && !openAround(w, p, tx, ty)) continue;
      return { tx, ty };
    }
  }
  return null;
};

const openAround = (w: World, p: Player, tx: number, ty: number): boolean => {
  let open = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!isBlocked(w, tx + dx, ty + dy, p.team)) open++;
  }
  return open === 4;
};

/** 고지로 가기 / 지키기 / 무기 캐기. 할 일이 없을 때의 기본값들. */
const objectiveOptions = (w: World, p: Player, m: Mind, out: Plan[]): void => {
  const c = outpostCenter(w);
  const combat = w.phase === Phase.COMBAT;
  const armed = isArmed(p);

  // 채굴 담당은 무기를 찾을 때까지(혹은 포기할 때까지) 판다. 준비 페이즈에도 판다.
  if (isSearching(w, p, m)) {
    const t = m.digTarget;
    m.digTarget = t && isMineable(getTile(w, t.tx, t.ty)) ? t : digTarget(w, p);
    if (m.digTarget) out.push(plan('mine', tileCenter(m.digTarget.tx), tileCenter(m.digTarget.ty), m.w.score.mine));
  }

  let s: number = m.w.score.advance;
  // 주인 없는 고지를 남이 먹어 가면 캐던 걸 멈추고 막으러 간다. 채굴 담당이 끝까지
  // 광맥만 파면 사람 혼자 빈 고지를 공짜로 먹는다(실측 개인전 첫 도착 30초).
  // 주인이 생긴 뒤에까지 곡괭이로 몰려가게 하지는 않았다 — 그랬더니 개인전에서
  // 매번 전원이 주인을 덮쳐 아무도 시계를 못 쌓았고 시간 초과가 41~58%로 늘었다.
  const o = w.outpost;
  if (combat && o.owner === null && o.capturing !== null && o.capturing !== p.team && o.progress >= m.w.contestProgress) s = m.w.score.contest;
  // 곡괭이로 무장한 적이 지키는 고지에 들어가는 건 자살이다. 무기를 먼저 캔다.
  if (!armed && m.noticed.some((e) => isArmed(e) && onOutpost(w, e.x, e.y, TILE * 2))) s = m.w.score.advanceGuarded;
  out.push(plan(onOutpost(w, p.x, p.y) && combat ? 'hold' : 'advance', c.x, c.y, s));
};

export const decide = (w: World, p: Player, m: Mind): Plan => {
  const out: Plan[] = [];
  const hpRatio = p.hp / PLAYER.maxHp;
  const threat = nearestThreat(m);
  const live = w.phase === Phase.COMBAT || w.phase === Phase.PREP;
  if (!live) return idlePlan(p.x, p.y);

  // 이기고 있는 싸움에서는 물러나지 않는다. 체력만 보고 물러나게 했더니 서로 한 대씩
  // 남은 두 봇이 동시에 등을 돌렸고, 고지를 비운 쪽이 졌다(봇끼리 승률 50 → 62~71%).
  // 이미 물러나는 중이면 기준을 느슨하게 둔다(이력) — 한 대 차이로 돌아섰다 등 돌렸다 하지 않게.
  const fleeing = m.plan.intent === 'flee';
  const low = hpRatio < m.prof.retreatHpRatio + (fleeing ? m.w.fleeExitHpRatio : 0);
  if (threat && low && (threat.hp > p.hp || fleeing)) {
    out.push(plan('flee', threat.x, threat.y, m.w.score.flee, threat));
    m.fleeUntilTick = w.tick + BOT.fleeTicks;
  } else if (!threat && fleeing && low && w.tick < m.fleeUntilTick && m.plan.foe) {
    // 위협이 막 시야에서 사라졌다. 곧장 돌아가면 다시 마주쳐 같은 걸 되풀이한다. 조금 더 물러난다.
    out.push(plan('flee', m.plan.x, m.plan.y, m.w.score.flee, m.plan.foe));
  }

  const health = hpRatio < m.w.healHpRatio ? nearestHealth(w, p) : null;
  if (health) {
    // 도망치는 방향(위협에서 먼 쪽)에 있는 구급품은 도망보다 낫다.
    const safe = !threat || dist2(health.x, health.y, threat.x, threat.y) > dist2(p.x, p.y, threat.x, threat.y);
    const s = safe ? m.w.score.heal + (1 - hpRatio) * m.w.score.healUrgency : m.w.score.healRisky;
    out.push(plan('heal', health.x, health.y, s - Math.sqrt(dist2(p.x, p.y, health.x, health.y)) / TILE));
  }

  const up = bestUpgrade(w, p);
  if (up) {
    const s = m.w.score.loot + up.gain * m.w.score.lootGain - Math.sqrt(dist2(p.x, p.y, up.drop.x, up.drop.y)) / TILE;
    // 곡괭이로 위협을 마주했으면 무기 줍기가 곧 생존이다.
    out.push(plan('loot', up.drop.x, up.drop.y, threat && !isArmed(p) ? Math.max(s, m.w.score.evade + m.w.score.stickiness) : s));
  }

  if (isOutsideZone(w, p.x, p.y)) {
    const z = zoneCenter();
    out.push(plan('advance', z.x, z.y, m.w.score.leaveZone));
  }

  fightOptions(w, p, m, out);
  const b = buildOption(w, p, m);
  if (b) out.push(b);
  objectiveOptions(w, p, m, out);

  const total = (o: Plan): number => o.score + (o.intent === m.plan.intent ? m.w.score.stickiness : 0);
  let best = out[0];
  for (const o of out) if (total(o) > total(best)) best = o;
  return { ...best, tick: w.tick };
};
