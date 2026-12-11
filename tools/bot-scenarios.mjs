/**
 * 봇 상황 모음. "이 상황에서 사람이라면 이렇게 한다"를 하나씩 재현하고 봇이 해내는지 본다.
 *
 * 두 곳에서 쓴다.
 *  - 테스트(packages/shared/test/scenarios.test.js): 기본 가중치가 전부 통과해야 한다.
 *  - 자동 조정(tools/tune.mjs): 후보 가중치가 하나라도 떨어뜨리면 이겨도 받아들이지 않는다.
 *    승률만 보고 고르면 "이기지만 멍청해 보이는" 봇이 나올 수 있다 — 이 모음이 그 울타리다.
 *
 * 상황마다 무작위(조준 흔들림 등)가 끼므로 여러 번 돌려 전부 통과해야 통과다.
 *
 *   node tools/bot-scenarios.mjs        # 기본 가중치로 전부 돌려 표로 찍는다
 *
 * 사전 조건: npm run build:shared
 */
import {
  BotBrain, DEFAULT_WEIGHTS, OUTPOST, PLAYER, Phase, TICK_HZ, TILE, Tile, WeaponId,
  createPlayer, createWorld, getMode, nextId, startRound, stepWorld, tileCenter, tileIndex,
} from '@gojijeon/shared';

const team = getMode('team');
const sec = (s) => Math.round(s * TICK_HZ);

/** 전투 중인 팀전 맵. 시드는 고정 — 같은 상황을 같은 지형에서 본다. */
const combatWorld = () => {
  const w = createWorld({ seed: 1234, mode: team.id, spawnCount: team.spawnCount });
  w.phase = Phase.COMBAT;
  w.phaseEndTick = 1_000_000;
  return w;
};

const fill = (w, x0, y0, x1, y1, tile) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = tileIndex(x, y);
    w.tiles[i] = tile;
    w.tileHp[i] = 0;
  }
};

const place = (w, id, teamId, tx, ty, weapon) => {
  const p = createPlayer(w, id, `p${id}`, teamId, true);
  p.alive = true;
  p.spectating = false;
  p.x = tileCenter(tx);
  p.y = tileCenter(ty);
  p.weapon = weapon;
  p.invulnUntilTick = 0;
  return p;
};

const run = (w, pairs, ticks, until) => {
  for (let t = 0; t < ticks; t++) {
    for (const [p, b] of pairs) if (p.alive) b.think(w, p);
    stepWorld(w, team);
    if (until?.()) return true;
  }
  return false;
};

const hill = (w) => ({ x: tileCenter(w.outpost.tx), y: tileCenter(w.outpost.ty), tx: w.outpost.tx, ty: w.outpost.ty });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** 각 상황: 가중치를 받아 한 번 돌리고 통과 여부. */
export const SCENARIOS = [
  {
    name: '기지 탈출',
    why: '암반 고리에 출구가 둘뿐인 기지에서 무장한 채 2분 안에 고지에 닿는다',
    run: (wts, k) => {
      const mode = getMode('ffa');
      const w = createWorld({ seed: 11 + k * 11, mode: 'ffa', spawnCount: mode.spawnCount });
      const p = createPlayer(w, 1, 'p', mode.assignTeam(w, 1), true);
      startRound(w, mode);
      while (w.phase !== Phase.COMBAT) stepWorld(w, mode);
      p.weapon = WeaponId.SPEAR;
      const b = new BotBrain(p.id, 'normal', wts);
      const h = hill(w);
      for (let t = 0; t < sec(120); t++) {
        b.think(w, p);
        stepWorld(w, mode);
        if (dist(p, h) < TILE * 3) return true;
      }
      return false;
    },
  },
  {
    name: '길목의 적',
    why: '고지로 가는 길을 막은 무장한 적을 지나치지 않고 상대한다',
    run: (wts) => {
      const w = combatWorld();
      const h = hill(w);
      fill(w, h.tx - 3, h.ty - 18, h.tx + 3, h.ty + 3, Tile.EMPTY);
      const me = place(w, 1, 0, h.tx, h.ty - 16, WeaponId.DAGGER);
      place(w, 2, 1, h.tx, h.ty - 11, WeaponId.DAGGER);
      const b = new BotBrain(me.id, 'hard', wts);
      return run(w, [[me, b]], sec(2), () => b.intent === 'fight');
    },
  },
  {
    name: '고지 등지고 안 쫓기',
    why: '고지 바로 곁에서 한참 뒤쪽 적을 쫓아 고지를 비우지 않는다',
    run: (wts) => {
      const w = combatWorld();
      const h = hill(w);
      fill(w, h.tx - 3, h.ty - 18, h.tx + 3, h.ty + 3, Tile.EMPTY);
      const me = place(w, 1, 0, h.tx, h.ty - 3, WeaponId.DAGGER);
      place(w, 2, 1, h.tx, h.ty - 16, WeaponId.DAGGER);
      const b = new BotBrain(me.id, 'hard', wts);
      return !run(w, [[me, b]], sec(2), () => b.intent === 'fight');
    },
  },
  {
    name: '지는 싸움에서 물러나기',
    why: '체력이 바닥이고 상대가 멀쩡하면 등을 돌려 산다',
    run: (wts) => {
      const w = combatWorld();
      const h = hill(w);
      fill(w, h.tx - 7, h.ty - 27, h.tx + 7, h.ty - 13, Tile.EMPTY);
      const me = place(w, 1, 0, h.tx, h.ty - 20, WeaponId.DAGGER);
      me.hp = PLAYER.maxHp * 0.12;
      place(w, 2, 1, h.tx - 3, h.ty - 20, WeaponId.SPEAR);
      const b = new BotBrain(me.id, 'normal', wts);
      return run(w, [[me, b]], sec(2), () => b.intent === 'flee');
    },
  },
  {
    name: '다치면 구급품',
    why: '적이 없고 다쳤으면 가까운 구급품을 주워 회복한다',
    run: (wts) => {
      const w = combatWorld();
      const h = hill(w);
      fill(w, h.tx - 7, h.ty - 27, h.tx + 7, h.ty - 13, Tile.EMPTY);
      const me = place(w, 1, 0, h.tx, h.ty - 20, WeaponId.DAGGER);
      me.hp = PLAYER.maxHp * 0.4;
      w.drops.push({ id: nextId(w), kind: 'health', weapon: null, amount: 30, x: tileCenter(h.tx + 4), y: tileCenter(h.ty - 20), dieTick: w.tick + sec(60), pickupTick: 0 });
      const b = new BotBrain(me.id, 'normal', wts);
      const before = me.hp;
      return run(w, [[me, b]], sec(8), () => me.hp > before);
    },
  },
  {
    name: '혼자 고지 점령',
    why: '아무도 없는 고지에 서서 점령을 끝까지 해낸다(중간에 둘레를 벗어나지 않는다)',
    run: (wts) => {
      const w = combatWorld();
      const h = hill(w);
      const me = place(w, 1, 0, h.tx + 1, h.ty, WeaponId.DAGGER);
      const b = new BotBrain(me.id, 'normal', wts);
      return run(w, [[me, b]], sec(OUTPOST.captureTicks / TICK_HZ + 6), () => w.outpost.owner === me.team);
    },
  },
  {
    name: '고지 위에서 멈추지 않기',
    why: '지키는 동안 동상처럼 서 있지 않는다(6초에 4칸 이상 움직인다)',
    run: (wts) => {
      const w = combatWorld();
      const h = hill(w);
      const me = place(w, 1, 0, h.tx + 1, h.ty, WeaponId.DAGGER);
      const b = new BotBrain(me.id, 'normal', wts);
      run(w, [[me, b]], sec(OUTPOST.captureTicks / TICK_HZ + 2));
      let path = 0, lx = me.x, ly = me.y;
      run(w, [[me, b]], sec(6), () => { path += Math.hypot(me.x - lx, me.y - ly); lx = me.x; ly = me.y; return false; });
      return path > TILE * 4;
    },
  },
  {
    name: '맨손이면 무장한 적 피하기',
    why: '곡괭이만 들고 무장한 적에게 덤비지 않는다',
    run: (wts) => {
      const w = combatWorld();
      const h = hill(w);
      fill(w, h.tx - 7, h.ty - 27, h.tx + 7, h.ty - 13, Tile.EMPTY);
      const me = place(w, 1, 0, h.tx, h.ty - 20, WeaponId.PICKAXE);
      place(w, 2, 1, h.tx - 4, h.ty - 20, WeaponId.SPEAR);
      const b = new BotBrain(me.id, 'normal', wts);
      return !run(w, [[me, b]], sec(2), () => b.intent === 'fight');
    },
  },
  {
    name: '남의 점령 막으러 가기',
    why: '적이 혼자 고지를 먹어 가면 무장한 봇은 고지로 달려간다',
    run: (wts) => {
      const w = combatWorld();
      const h = hill(w);
      fill(w, h.tx - 3, h.ty - 12, h.tx + 3, h.ty + 3, Tile.EMPTY);
      const foe = place(w, 2, 1, h.tx, h.ty, WeaponId.DAGGER);
      w.outpost.capturing = foe.team;
      w.outpost.progress = 0.6;
      const me = place(w, 1, 0, h.tx, h.ty - 10, WeaponId.SPEAR);
      const b = new BotBrain(me.id, 'normal', wts);
      return run(w, [[me, b]], sec(6), () => dist(me, h) < OUTPOST.radius);
    },
  },
  {
    name: '더 좋은 무기 줍기',
    why: '곡괭이만 있을 때 근처의 창을 주워 바꿔 든다',
    run: (wts) => {
      const w = combatWorld();
      const h = hill(w);
      fill(w, h.tx - 7, h.ty - 27, h.tx + 7, h.ty - 13, Tile.EMPTY);
      const me = place(w, 1, 0, h.tx, h.ty - 20, WeaponId.PICKAXE);
      w.drops.push({ id: nextId(w), kind: 'weapon', weapon: WeaponId.SPEAR, amount: 1, x: tileCenter(h.tx + 3), y: tileCenter(h.ty - 20), dieTick: w.tick + sec(60), pickupTick: 0 });
      const b = new BotBrain(me.id, 'normal', wts);
      return run(w, [[me, b]], sec(6), () => me.weapon === WeaponId.SPEAR);
    },
  },
];

/** 모든 상황을 `repeats`번씩. 하나라도 떨어지면 그 상황은 실패. */
export const runScenarios = (wts = DEFAULT_WEIGHTS, repeats = 3) =>
  SCENARIOS.map((s) => {
    let passed = 0;
    for (let k = 0; k < repeats; k++) if (s.run(wts, k)) passed++;
    return { name: s.name, why: s.why, passed, repeats, ok: passed === repeats };
  });

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = runScenarios();
  for (const r of res) console.log(`${r.ok ? '✓' : '✗'} ${r.name.padEnd(14)} ${r.passed}/${r.repeats}  ${r.why}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
}
