/**
 * 봇의 실행: 고른 계획을 이번 틱의 입력(이동·조준·버튼)으로 바꾼다.
 *
 * 판단은 몇 틱에 한 번이지만 실행은 매 틱이다. 사람도 "저 놈을 친다"는
 * 결정은 가끔 하지만 마우스는 계속 따라간다.
 *
 * 무기별 전술은 `weaponDef.kind`로만 가른다. 무기 id로 분기하면 새 무기를
 * 넣을 때마다 여기를 고쳐야 한다.
 */
import { BOT, BUILDING, MINING, PLAYER, TICK_HZ, TILE } from '../../config/balance.js';
import { dist2, tileCenter } from '../../math.js';
import { applyAction } from '../../sim/actions.js';
import { losClear } from '../../sim/combat.js';
import { type Player, type World } from '../../types.js';
import { weaponDef, type WeaponDef } from '../../weapons.js';
import type { Mind } from './decide.js';
import { hillStep } from './flow.js';
import { clearance, diggableAhead, outpostCenter, pickDirection, wallDistance } from './sense.js';

/** 실행이 겨누는 표적: 판단 순간에 본 위치·속도를 난이도만큼 앞질러 짐작한 것. */
type Seen = Pick<Player, 'x' | 'y' | 'vx' | 'vy'>;

/** 이번 틱에 낼 입력. 마지막에 Player.input에 한꺼번에 쓴다. */
export interface Output {
  move: number | null;
  aim: number;
  fire: boolean;
  interact: boolean;
}

const angleTo = (p: Player, x: number, y: number): number => Math.atan2(y - p.y, x - p.x);
const digReach = (p: Player): number => Math.max(MINING.range, p.weapon ? weaponDef(p.weapon).range : 0);

/**
 * 목표로 걷는다. 비슷한 방향에 뚫린 길이 있으면 그리로, 없으면 판다.
 * 폭탄을 들었고 앞을 막은 벽이 적당히 멀면 던져서 길을 낸다.
 */
const travel = (w: World, p: Player, m: Mind, x: number, y: number, o: Output): void => {
  const want = angleTo(p, x, y);
  const look = BOT.steerLookTiles * TILE;
  const dir = pickDirection(w, p, want, 1.0, 1);
  // 뚫린 길이 원하는 방향과 충분히 맞을 때만 돌아간다. 아니면 곧장 판다.
  let angle = dir.clear >= look * 0.99 ? dir.angle : want;
  // 바로 앞이 못 파는 벽(암반·남의 것 아닌 건물)이면 판다고 될 일이 아니다. 더 넓게 돌 길을
  // 찾는다. 예전에는 좌우 57° 안에서만 찾아, 그 밖에 길이 있으면 벽에 대고 걷기만 했다.
  if (clearance(w, p, angle, TILE) < TILE * 0.6 && !diggableAhead(w, p.team, p.x, p.y, angle, digReach(p))) {
    angle = pickDirection(w, p, want, Math.PI * 0.9, 2).angle;
  }
  o.move = angle;
  o.aim = angle;

  const def = p.weapon ? weaponDef(p.weapon) : null;
  if (def?.kind === 'throwable') {
    if (m.prof.usesUtility) {
      const wd = wallDistance(w, p, want, def.range);
      // 가까운 벽에 던지면 내가 터진다. 적당히 떨어진 벽에만 던진다.
      const nx = p.x + Math.cos(want) * (wd - TILE * 0.5), ny = p.y + Math.sin(want) * (wd - TILE * 0.5);
      if (wd >= BOT.throwMinTiles * TILE && wd <= def.range && diggableAhead(w, p.team, nx, ny, want, TILE)) {
        o.aim = want;
        o.fire = true;
      }
    }
    return; // 폭탄으로는 팔 수 없으니 안 휘두른다(휘두르면 던져진다).
  }
  if (diggableAhead(w, p.team, p.x, p.y, angle, digReach(p))) o.fire = true;
};

/**
 * 고지로 간다: 거리 지도(flow.ts)를 따라 한 칸씩. 다음 칸이 벽이면 판다.
 * 지도에 길이 없거나(완전히 갇힘) 이미 고지 둘레 안이면 예전 방식(앞만 보고 걷기)으로.
 * 폭탄은 팔 수 없다. 길이 트여 있으면 지도를 따라가고, 다음 칸이 벽일 때만 예전 방식에
 * 맡긴다 — 거기에 멀리 벽에 던져 길을 내는 판단이 있다. (처음에는 폭탄을 들면 지도를 통째로
 * 안 썼더니, 2분 안에 고지에 못 온 봇의 절반이 폭탄을 든 봇이었다.)
 */
const toHill = (w: World, p: Player, m: Mind, o: Output): void => {
  const c = outpostCenter(w);
  const def = p.weapon ? weaponDef(p.weapon) : null;
  const step = hillStep(w, p.x, p.y);
  if (!step || (step.solid && def?.kind === 'throwable')) {
    travel(w, p, m, c.x, c.y, o);
    return;
  }
  const a = angleTo(p, tileCenter(step.tx), tileCenter(step.ty));
  o.move = a;
  o.aim = a;
  if (step.solid && diggableAhead(w, p.team, p.x, p.y, a, digReach(p))) o.fire = true;
};

/** 적에게서 멀어지되 뚫린 쪽으로. 막다른 곳이면 판다. */
const escape = (w: World, p: Player, from: Seen, o: Output): void => {
  const away = angleTo(p, from.x, from.y) + Math.PI;
  const dir = pickDirection(w, p, away, Math.PI * 0.75, 1.5);
  o.move = dir.angle;
  const def = p.weapon ? weaponDef(p.weapon) : null;
  // 방패는 등을 돌리면 짐이다. 물러나면서도 위협을 바라본다.
  if (def?.kind === 'shield') { o.aim = angleTo(p, from.x, from.y); return; }
  o.aim = dir.angle;
  if (dir.clear < TILE && def?.kind !== 'throwable' && diggableAhead(w, p.team, p.x, p.y, dir.angle, digReach(p))) o.fire = true;
};

/** 표적을 겨눈다. 원거리면 앞질러 쏘고, 난이도만큼 흔들린다. */
const aimAt = (p: Player, m: Mind, foe: Seen, speed: number): number => {
  let x = foe.x, y = foe.y;
  if (speed > 0 && m.prof.leadShot > 0) {
    const t = Math.sqrt(dist2(p.x, p.y, foe.x, foe.y)) / speed;
    x += foe.vx * t * m.prof.leadShot;
    y += foe.vy * t * m.prof.leadShot;
  }
  return angleTo(p, x, y) + m.aimError;
};

/** 근접: 다가가서, 붙으면 좌우로 흔들며 친다. */
const melee = (w: World, p: Player, m: Mind, foe: Seen, o: Output): void => {
  const def = p.weapon ? weaponDef(p.weapon) : null;
  const reach = (def?.range ?? TILE) + PLAYER.radius;
  const d = Math.sqrt(dist2(p.x, p.y, foe.x, foe.y));
  // 버린 안: 선딜이 끝날 때 적이 있을 자리를 한 번 더 내다보고 그 자리가 사거리 안일 때만
  // 휘두르기. foe는 이미 recall()로 내다본 위치라 예측이 겹쳐, 휘둘러야 할 때 안 휘둘렀다
  // (옛 봇 상대 승률 61% → 43%, 300판).
  const to = angleTo(p, foe.x, foe.y);
  if (d > reach * 0.85 || !losClear(w, p.x, p.y, foe.x, foe.y)) {
    travel(w, p, m, foe.x, foe.y, o);
    // 다가가는 동안에도 살짝 비껴 들어간다. 정직한 직진은 창의 먹잇감이다.
    if (o.move !== null) o.move += m.strafeSign * m.prof.strafe * 0.35;
  } else {
    // 사거리 안: 거리는 사거리의 70% 언저리로 두고, 옆으로 돌며 친다.
    const base = d > reach * 0.7 ? to : to + Math.PI;
    o.move = base + m.strafeSign * (Math.PI / 2) * m.prof.strafe;
  }
  o.aim = aimAt(p, m, foe, 0);
  if (d <= reach * m.prof.swingReach) o.fire = true;
};

/** 원거리: 사거리 안쪽 적당한 거리를 유지하며 쏜다. 붙으면 물러난다(카이팅). */
const ranged = (w: World, p: Player, m: Mind, def: WeaponDef, foe: Seen, o: Output): void => {
  const d = Math.sqrt(dist2(p.x, p.y, foe.x, foe.y));
  const clear = losClear(w, p.x, p.y, foe.x, foe.y);
  if (!clear || d > def.range * BOT.rangedKeepMax) travel(w, p, m, foe.x, foe.y, o);
  else if (d < def.range * BOT.rangedKeepMin && m.prof.strafe > 0) escape(w, p, foe, o);
  else o.move = angleTo(p, foe.x, foe.y) + m.strafeSign * (Math.PI / 2);
  o.aim = aimAt(p, m, foe, def.projectile?.speed ?? 0);
  o.fire = clear && d <= def.range;
};

/** 방패: 위협을 바라보며 아군 앞을 막는다. 아군이 없으면 적 앞을 막고 밀친다. */
const shield = (w: World, p: Player, m: Mind, def: WeaponDef, foe: Seen, o: Output): void => {
  let ally: Player | null = null;
  let bestD = (TILE * 8) ** 2;
  for (const a of w.players.values()) {
    if (!a.alive || a.id === p.id || a.team !== p.team) continue;
    const d = dist2(p.x, p.y, a.x, a.y);
    if (d < bestD) { bestD = d; ally = a; }
  }
  const anchor = ally ?? p;
  const toFoe = angleTo(anchor, foe.x, foe.y);
  const gx = ally ? ally.x + Math.cos(toFoe) * BOT.shieldLead : foe.x;
  const gy = ally ? ally.y + Math.sin(toFoe) * BOT.shieldLead : foe.y;
  if (dist2(p.x, p.y, gx, gy) > (TILE * 0.5) ** 2) travel(w, p, m, gx, gy, o);
  else o.move = null;
  o.aim = angleTo(p, foe.x, foe.y); // 막는 데는 오차가 의미 없다. 반각이 넓다.
  o.fire = dist2(p.x, p.y, foe.x, foe.y) <= (def.range + PLAYER.radius) ** 2;
};

/** 투척: 너무 가까우면 물러나고, 사거리 안이면 던진다. */
const throwable = (w: World, p: Player, m: Mind, def: WeaponDef, foe: Seen, o: Output): void => {
  const d = Math.sqrt(dist2(p.x, p.y, foe.x, foe.y));
  const clear = losClear(w, p.x, p.y, foe.x, foe.y);
  if (d < BOT.throwMinTiles * TILE) escape(w, p, foe, o);
  else if (d > def.range || !clear) travel(w, p, m, foe.x, foe.y, o);
  else o.move = null;
  o.aim = aimAt(p, m, foe, def.projectile?.speed ?? 0);
  // 쉬움 봇은 폭탄을 아낀다 — 그냥 들고 다닌다(쓰지 않는 쪽이 덜 위험하다).
  o.fire = m.prof.usesUtility && clear && d >= BOT.throwMinTiles * TILE && d <= def.range;
};

const fight = (w: World, p: Player, m: Mind, foe: Seen, o: Output): void => {
  const def = p.weapon ? weaponDef(p.weapon) : null;
  switch (def?.kind) {
    case 'ranged': return ranged(w, p, m, def, foe, o);
    case 'shield': return shield(w, p, m, def, foe, o);
    case 'throwable': return throwable(w, p, m, def, foe, o);
    default: return melee(w, p, m, foe, o);
  }
};

/**
 * 고지를 지킨다: 둘레를 **멈추지 않고** 돌며 바깥(적이 올 쪽)을 본다.
 *
 * 지금 선 각에서 한 걸음 앞을 늘 목표로 잡는다 — 따라잡을 목표점을 두면 따라잡고 서서
 * 기다린다(예전 방식, 지키는 시간의 대부분이 정지였다). 도는 방향은 봇마다 어긋난
 * 주기로 바꾼다. 여럿이 지켜도 한 줄로 겹쳐 돌지 않게.
 */
const hold = (w: World, p: Player, m: Mind, o: Output): void => {
  const c = outpostCenter(w);
  const here = Math.atan2(p.y - c.y, p.x - c.x);
  const turn = Math.floor((w.tick + p.id * 37) / BOT.holdTurnTicks) % 2 === 0 ? 1 : -1;
  const ahead = here + turn * BOT.holdStepRad;
  travel(w, p, m, c.x + Math.cos(ahead) * BOT.holdOrbit, c.y + Math.sin(ahead) * BOT.holdOrbit, o);
  // 지키는 동안은 굳이 땅을 파지 않는다. 둘레를 넓히면 적의 진입로가 는다.
  o.fire = false;
  // 걸어가는 쪽이 아니라 고지 바깥을 본다. 방패는 그래야 막고, 근접은 먼저 휘두른다.
  o.aim = here;
};

/**
 * 판단 순간의 기억에서 지금 표적이 어디 있을지 짐작한다. 예측을 잘하는 봇(leadShot 1)은
 * 실제 위치에 거의 붙고, 못하는 봇(0)은 마지막으로 본 자리를 친다.
 */
const recall = (w: World, m: Mind): Seen => {
  const t = ((w.tick - m.plan.tick) / TICK_HZ) * m.prof.leadShot;
  return { x: m.plan.x + m.plan.vx * t, y: m.plan.y + m.plan.vy * t, vx: m.plan.vx, vy: m.plan.vy };
};

/** 계획 하나를 이번 틱의 입력으로. */
export const act = (w: World, p: Player, m: Mind): Output => {
  const o: Output = { move: null, aim: p.aim, fire: false, interact: false };
  const plan = m.plan;
  const foe = plan.foe && plan.foe.alive ? recall(w, m) : null;

  switch (plan.intent) {
    case 'flee':
    case 'evade':
      if (foe) escape(w, p, foe, o);
      break;
    case 'fight':
      if (foe) fight(w, p, m, foe, o);
      break;
    case 'loot':
    case 'heal': {
      travel(w, p, m, plan.x, plan.y, o);
      if (plan.intent === 'loot' && dist2(p.x, p.y, plan.x, plan.y) < (PLAYER.pickupRadius * 1.4) ** 2) {
        o.interact = true;
        o.fire = false;
      }
      break;
    }
    case 'build': {
      // 닿는 거리까지만 간다. 자리 위로 걸어 들어가면 "누가 서 있음"으로 제 발에 막힌다.
      if (dist2(p.x, p.y, plan.x, plan.y) > (BUILDING.range * 0.9) ** 2) { travel(w, p, m, plan.x, plan.y, o); break; }
      o.aim = angleTo(p, plan.x, plan.y);
      if (plan.structure && w.tick >= p.readyTick) {
        const tx = Math.floor(plan.x / TILE), ty = Math.floor(plan.y / TILE);
        // 사람이 보내는 건설 메시지와 똑같은 경로. 검증도 거기서 한다.
        applyAction(w, p, { type: 'build', tx, ty, structure: plan.structure });
        m.plan = { ...plan, intent: 'hold' };
      }
      break;
    }
    case 'hold':
      hold(w, p, m, o);
      break;
    case 'mine': {
      const d2 = dist2(p.x, p.y, plan.x, plan.y);
      if (d2 > (MINING.range * 0.8) ** 2) travel(w, p, m, plan.x, plan.y, o);
      else {
        o.aim = angleTo(p, plan.x, plan.y);
        o.fire = p.weapon ? weaponDef(p.weapon).kind !== 'throwable' : true;
      }
      break;
    }
    case 'advance': {
      // 고지로 가는 길은 거리 지도로, 다른 곳(구역 중심 등)은 예전 방식으로.
      const c = outpostCenter(w);
      if (dist2(plan.x, plan.y, c.x, c.y) <= (TILE * 2) ** 2) toHill(w, p, m, o);
      else travel(w, p, m, plan.x, plan.y, o);
      break;
    }
  }
  return o;
};
