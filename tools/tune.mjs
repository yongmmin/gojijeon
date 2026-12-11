/**
 * 봇 가중치 자동 조정(자기 대전). "봇을 학습시킨다"의 이 게임식 답이다.
 *
 * 신경망 대신 기존 판단 구조의 수치(점수표·기준값, host/ai/weights.ts)를 조정한다.
 * 결과를 사람이 읽고 설명할 수 있고, 브라우저에 모델을 싣지 않아도 되며, 시뮬레이터가
 * 한 판을 0.2초에 돌리니 몇십 분이면 수천 판을 본다.
 *
 * 한 걸음: 현재 최선에서 수치 1~3개를 조금 흔든 후보를 만들고, 세 관문을 모두 넘어야 받는다.
 *   1. 상황 모음(bot-scenarios.mjs)을 전부 통과 — 이기지만 멍청해 보이는 봇을 막는 울타리.
 *   2. 현재 최선과 섞어 붙인 팀전·개인전에서 이긴다 — 먼저 적게 보고, 될 것 같으면 더 본다.
 *   3. 멍청해 보이는 지표(제자리·멀리 쫓기·도망 전환)가 나빠지지 않는다.
 *   4. 판이 결판난다 — 후보끼리만 돌린 판의 시간 초과 비율이 늘지 않는다. 첫 실행에서
 *      "고지 위 적 최우선(foeOnPoint 56)"이 상대는 이겼지만 모두 고지에 엉겨 아무도 점령을
 *      못 끝냈다(바로 시작 설정 시간 초과 2% → 42%). 대결 승률만으로는 이걸 못 본다.
 *
 *   node tools/tune.mjs [반복 수=20] [난이도=normal]
 *
 * 결과: tools/tune-out/best.json(최선 가중치)과 history.jsonl(걸음마다 기록).
 * balance.ts에 옮기는 건 사람이 한다 — 자동으로 덮어쓰지 않는다.
 * 사전 조건: npm run build:shared
 */
import { mkdirSync, appendFileSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import {
  BotBrain, DEFAULT_WEIGHTS, Phase, TICK_HZ, TILE, botName, createPlayer, createWorld, getMode,
  startRound, stepWorld,
} from '@gojijeon/shared';
import { runScenarios } from './bot-scenarios.mjs';

const ITERS = Number(process.argv[2] ?? 20);
const DIFF = process.argv[3] ?? 'normal';
const OUT = new URL('./tune-out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

/** 흔들 수 있는 값과 범위. 범위 밖으로는 안 나간다(말이 안 되는 봇을 애초에 안 만든다). */
const KNOBS = [
  ...Object.keys(DEFAULT_WEIGHTS.score).map((k) => ({ key: `score.${k}`, min: 0, max: 150 })),
  { key: 'holdLeash', min: TILE * 3, max: TILE * 12 },
  { key: 'selfDefense', min: TILE * 2, max: TILE * 8 },
  { key: 'chaseSlack', min: TILE * 1, max: TILE * 6 },
  { key: 'evadeRange', min: TILE * 2, max: TILE * 8 },
  { key: 'cornerRange', min: TILE * 1, max: TILE * 3 },
  { key: 'healHpRatio', min: 0.3, max: 0.9 },
  { key: 'fleeExitHpRatio', min: 0, max: 0.3 },
  { key: 'contestProgress', min: 0.1, max: 0.8 },
  { key: 'rangedKeepMin', min: 0.2, max: 0.6 },
  { key: 'rangedKeepMax', min: 0.5, max: 0.95 },
];

const get = (w, key) => key.split('.').reduce((o, k) => o[k], w);
const set = (w, key, v) => {
  const parts = key.split('.');
  if (parts.length === 1) return { ...w, [key]: v };
  return { ...w, [parts[0]]: { ...w[parts[0]], [parts[1]]: v } };
};

const mutate = (w) => {
  let c = w;
  const n = 1 + Math.floor(Math.random() * 3);
  const changed = [];
  for (let i = 0; i < n; i++) {
    const k = KNOBS[Math.floor(Math.random() * KNOBS.length)];
    const v = get(c, k.key);
    const span = k.max - k.min;
    const nv = Math.min(k.max, Math.max(k.min, v + (Math.random() * 2 - 1) * span * 0.2));
    c = set(c, k.key, Math.round(nv * 1000) / 1000);
    changed.push(k.key);
  }
  return { cand: c, changed };
};

/** 한 판: 팀전이면 팀별로, 개인전이면 번갈아 후보/현재 두뇌를 준다. 후보 쪽이 이겼나. */
const duelGame = (modeId, n, seed, candW, incW) => {
  const mode = getMode(modeId);
  const w = createWorld({ seed, mode: modeId, spawnCount: mode.spawnCount });
  const candSide = seed % 2;
  const brains = [];
  const isCand = new Map();
  for (let i = 0; i < n; i++) {
    const p = createPlayer(w, i + 1, botName(i), mode.assignTeam(w, i + 1), true);
    const cand = modeId === 'team' ? p.team === candSide : i % 2 === candSide;
    isCand.set(p.team, cand);
    brains.push([p, new BotBrain(p.id, DIFF, cand ? candW : incW)]);
  }
  startRound(w, mode);
  const round = w.round;
  for (let t = 0; t < TICK_HZ * 400; t++) {
    for (const [p, b] of brains) b.think(w, p);
    stepWorld(w, mode);
    if (w.round !== round || w.phase === Phase.ROUND_END || w.phase === Phase.MATCH_END) break;
  }
  const win = Object.entries(w.score).find(([, v]) => v > 0)?.[0];
  return win === undefined ? 0.5 : isCand.get(Number(win)) ? 1 : 0;
};

const duel = (candW, incW, games, salt) => {
  let s = 0;
  for (let g = 0; g < games; g++) {
    s += duelGame('team', 8, 100000 + salt + g, candW, incW);
    s += duelGame('ffa', 6, 200000 + salt + g, candW, incW);
  }
  return s / (games * 2);
};

/** 멍청해 보이는 지표. 후보만으로 돌린 팀전에서 잰다. */
const looks = (wts, games = 12) => {
  const agg = { ticks: 0, still: 0, fight: 0, far: 0, flee: 0 };
  for (let g = 0; g < games; g++) {
    const mode = getMode('team');
    const w = createWorld({ seed: 300000 + g, mode: 'team', spawnCount: mode.spawnCount });
    const brains = [];
    for (let i = 0; i < 8; i++) {
      const p = createPlayer(w, i + 1, botName(i), mode.assignTeam(w, i + 1), true);
      brains.push([p, new BotBrain(p.id, DIFF, wts)]);
    }
    startRound(w, mode);
    const last = new Map(), lastIntent = new Map();
    let cs = null;
    for (let t = 0; t < TICK_HZ * 200; t++) {
      for (const [p, b] of brains) b.think(w, p);
      stepWorld(w, mode);
      if (w.phase !== Phase.COMBAT) { if (cs !== null) break; continue; }
      cs ??= w.tick;
      const hx = (w.outpost.tx + 0.5) * TILE, hy = (w.outpost.ty + 0.5) * TILE;
      for (const [p, b] of brains) {
        if (!p.alive) continue;
        agg.ticks++;
        const l = last.get(p.id); last.set(p.id, [p.x, p.y]);
        if (l && p.miningTile < 0 && Math.hypot(p.x - l[0], p.y - l[1]) < 0.3) agg.still++;
        if (b.intent === 'fight') { agg.fight++; if (Math.hypot(p.x - hx, p.y - hy) > TILE * 8) agg.far++; }
        if (b.intent === 'flee' && lastIntent.get(p.id) !== 'flee') agg.flee++;
        lastIntent.set(p.id, b.intent);
      }
    }
  }
  return { still: agg.still / agg.ticks, far: agg.far / Math.max(1, agg.fight), flee: agg.flee / games };
};

/** 후보끼리만 돌린 판에서 전투 5분을 다 쓴 비율. "바로 시작"(개인전 4)과 팀전 4인. */
const stalls = (wts, games = 20) => {
  let stalled = 0, total = 0;
  for (const [modeId, n] of [['ffa', 4], ['team', 4]]) {
    for (let g = 0; g < games; g++) {
      const mode = getMode(modeId);
      const w = createWorld({ seed: 400000 + g, mode: modeId, spawnCount: mode.spawnCount });
      const brains = [];
      for (let i = 0; i < n; i++) {
        const p = createPlayer(w, i + 1, botName(i), mode.assignTeam(w, i + 1), true);
        brains.push([p, new BotBrain(p.id, DIFF, wts)]);
      }
      startRound(w, mode);
      const round = w.round;
      let cs = null;
      for (let t = 0; t < TICK_HZ * 400; t++) {
        for (const [p, b] of brains) b.think(w, p);
        stepWorld(w, mode);
        if (w.phase === Phase.COMBAT) cs ??= w.tick;
        if (w.round !== round || w.phase === Phase.ROUND_END || w.phase === Phase.MATCH_END) break;
      }
      total++;
      if (cs !== null && (w.tick - cs) / TICK_HZ >= 299) stalled++;
    }
  }
  return stalled / total;
};

const looksOk = (c, b) => c.still <= b.still + 0.015 && c.far <= b.far + 0.03 && c.flee <= b.flee * 1.2 + 2;
const fmt = (l) => `제자리 ${(l.still * 100).toFixed(1)}% · 멀리 쫓기 ${(l.far * 100).toFixed(0)}% · 도망 전환 ${l.flee.toFixed(0)}/판`;

let best = existsSync(`${OUT}best.json`) ? JSON.parse(readFileSync(`${OUT}best.json`, 'utf8')) : DEFAULT_WEIGHTS;
let bestLooks = looks(best);
let bestStalls = stalls(best);
console.log(`시작 — ${fmt(bestLooks)} · 시간 초과 ${(bestStalls * 100).toFixed(0)}%`);

for (let it = 1; it <= ITERS; it++) {
  const t0 = Date.now();
  const { cand, changed } = mutate(best);
  const rec = { it, changed: changed.map((k) => `${k}: ${get(best, k)} → ${get(cand, k)}`) };
  const sc = runScenarios(cand, 2);
  const failed = sc.filter((r) => !r.ok).map((r) => r.name);
  if (failed.length) {
    rec.result = `상황 탈락(${failed.join(', ')})`;
  } else {
    const quick = duel(cand, best, 60, it * 1000);
    rec.quick = quick;
    if (quick < 0.55) {
      rec.result = `대결 탈락(${(quick * 100).toFixed(0)}%)`;
    } else {
      const more = duel(cand, best, 120, it * 1000 + 500);
      const overall = (quick * 120 + more * 240) / 360;
      rec.overall = overall;
      if (overall < 0.55) {
        rec.result = `확인 대결 탈락(${(overall * 100).toFixed(0)}%, 360판)`;
      } else {
        const l = looks(cand);
        const st = l && looksOk(l, bestLooks) ? stalls(cand) : 1;
        if (!looksOk(l, bestLooks)) {
          rec.result = `모습 탈락(${fmt(l)})`;
        } else if (st > bestStalls + 0.08) {
          rec.result = `결판 탈락(시간 초과 ${(bestStalls * 100).toFixed(0)}% → ${(st * 100).toFixed(0)}%)`;
        } else {
          best = cand;
          bestLooks = l;
          bestStalls = st;
          writeFileSync(`${OUT}best.json`, JSON.stringify(best, null, 2));
          rec.result = `채택! 승률 ${(overall * 100).toFixed(0)}% · ${fmt(l)}`;
        }
      }
    }
  }
  rec.secs = Math.round((Date.now() - t0) / 1000);
  appendFileSync(`${OUT}history.jsonl`, JSON.stringify(rec) + '\n');
  console.log(`[${it}/${ITERS}] ${rec.changed.join(' · ')} → ${rec.result} (${rec.secs}s)`);
}

// 기본값과 달라진 것만 보여 준다 — balance.ts에 옮길 목록이다.
const diff = KNOBS.filter((k) => get(best, k.key) !== get(DEFAULT_WEIGHTS, k.key))
  .map((k) => `${k.key}: ${get(DEFAULT_WEIGHTS, k.key)} → ${get(best, k.key)}`);
console.log(`\n최선 가중치(기본값과 다른 것): ${diff.length ? '\n  ' + diff.join('\n  ') : '없음'}`);
console.log(`최종 모습 — ${fmt(bestLooks)}`);
