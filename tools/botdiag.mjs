/**
 * 봇이 "멍청해 보이는" 정도를 숫자로 잰다. 시뮬레이터(simulate.mjs)는 판의 결과를,
 * 이건 봇 한 명 한 명의 시간 사용을 본다 — 결과는 멀쩡한데 화면에서는 봇이 멍하니
 * 서 있는 경우가 실제로 있었다(고지 위 정지 15%).
 *
 *   node tools/botdiag.mjs [team|ffa] [인원] [easy|normal|hard]
 *
 * 사전 조건: npm run build:shared
 */
import * as sh from '@gojijeon/shared';
const { createPlayer, createWorld, getMode, startRound, stepWorld, BotBrain, botName, driveBots, TICK_HZ, TILE, Phase, weaponDef } = sh;
const MODE = process.argv[2] ?? 'team', N = Number(process.argv[3] ?? 8), DIFF = process.argv[4] ?? 'normal', RUNS = 20;
const agg = { swings: 0, hits: 0, fleeSwitch: 0, stillBy: {}, stuck: 0, noInput: 0, ticks: 0, intents: {}, stillNotMining: 0, mining: 0, onHill: 0, armedTicks: 0, armedFirst: [], arriveFirst: [], leaveHillChasing: 0, fightTicks: 0, fightFar: 0, outOfLos: 0 };
for (let r = 0; r < RUNS; r++) {
  const mode = getMode(MODE);
  const w = createWorld({ seed: 1000 + r, mode: MODE, spawnCount: mode.spawnCount });
  const brains = new Map();
  for (let i = 0; i < N; i++) { createPlayer(w, i + 1, botName(i), mode.assignTeam(w, i + 1), true); brains.set(i + 1, new BotBrain(i + 1, DIFF)); }
  startRound(w, mode);
  const last = new Map(), armed = new Map(), arrived = new Map(), swingAt = new Map(), lastIntent = new Map();
  let combatStart = null;
  for (let t = 0; t < TICK_HZ * 200; t++) {
    driveBots(w, brains); stepWorld(w, mode);
    for (const e of w.events) if (e.t === 'hit' && brains.has(e.by) && w.phase === Phase.COMBAT) agg.hits++;
    if (w.phase !== Phase.COMBAT) { if (combatStart !== null) break; continue; }
    if (combatStart === null) combatStart = w.tick;
    const hx = (w.outpost.tx + .5) * TILE, hy = (w.outpost.ty + .5) * TILE;
    for (const [id, b] of brains) {
      const p = w.players.get(id); if (!p || !p.alive) continue;
      agg.ticks++;
      agg.intents[b.intent] = (agg.intents[b.intent] ?? 0) + 1;
      // 근접 무기로 사람을 향해 휘두른 횟수(채굴 제외): 판정 틱이 새로 잡힐 때 센다.
      if (p.swingHitTick > w.tick && swingAt.get(id) !== p.swingHitTick && p.miningTile < 0 && b.intent === 'fight') agg.swings++;
      swingAt.set(id, p.swingHitTick);
      if (b.intent === 'flee' && lastIntent.get(id) !== 'flee') agg.fleeSwitch++;
      lastIntent.set(id, b.intent);
      const l = last.get(id); last.set(id, [p.x, p.y]);
      const moved = l ? Math.hypot(p.x - l[0], p.y - l[1]) : 1;
      if (p.miningTile >= 0) agg.mining++; else if (moved < 0.3) {
        agg.stillNotMining++;
        agg.stillBy[b.intent] = (agg.stillBy[b.intent] ?? 0) + 1;
        const wants = Math.hypot(p.input.mx, p.input.my) > 0.1;
        if (wants) agg.stuck++; else agg.noInput++;
      }
      const d = Math.hypot(p.x - hx, p.y - hy) / TILE;
      if (d < 3) agg.onHill++;
      if (d < 3 && !arrived.has(id)) arrived.set(id, (w.tick - combatStart) / TICK_HZ);
      const isArmed = p.weapon && weaponDef(p.weapon).kind !== 'melee' || (p.weapon && p.weapon !== 'pickaxe');
      if (isArmed) { agg.armedTicks++; if (!armed.has(id)) armed.set(id, (w.tick - combatStart) / TICK_HZ); }
      if (b.intent === 'fight') { agg.fightTicks++; if (d > 8) agg.fightFar++; }
    }
  }
  agg.armedFirst.push(...[...brains.keys()].map((id) => armed.get(id) ?? 200));
  agg.arriveFirst.push(...[...brains.keys()].map((id) => arrived.get(id) ?? 200));
}
const pct = (n) => (100 * n / agg.ticks).toFixed(1) + '%';
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)].toFixed(0) + 's'; };
console.log(`${MODE} ${N}인 ${DIFF}, ${RUNS}판, 전투 첫 200초`);
console.log('의도별 시간:', Object.entries(agg.intents).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v)}`).join(' · '));
console.log(`채굴 중 ${pct(agg.mining)} · 채굴도 안 하는데 제자리 ${pct(agg.stillNotMining)} · 고지 3칸 안 ${pct(agg.onHill)} · 무장 ${pct(agg.armedTicks)}`);
console.log('제자리(채굴 X) 의도별:', Object.entries(agg.stillBy).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k} ${pct(v)}`).join(' · '), `| 움직이려는데 막힘 ${pct(agg.stuck)} · 입력 없음 ${pct(agg.noInput)}`);
console.log(`전투 의도 중 고지에서 8칸 넘게 떨어진 비율 ${(100 * agg.fightFar / Math.max(1, agg.fightTicks)).toFixed(0)}%`);
console.log(`싸움: 적중 ${agg.hits}회 / 전투 휘두름 ${agg.swings}회 (적중률 ${(100*agg.hits/Math.max(1,agg.swings)).toFixed(0)}%, 투사체 포함이라 대략치) · 도망 전환 ${(agg.fleeSwitch/RUNS).toFixed(1)}회/판`);
console.log(`봇별 첫 무장(중앙값) ${med(agg.armedFirst)} · 봇별 고지 첫 도착(중앙값) ${med(agg.arriveFirst)}`);
