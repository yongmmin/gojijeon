/**
 * 모션 시트 — 개발 전용(`npm run dev` 후 /motion.html). 배포 빌드에는 들어가지 않는다.
 *
 * 무기 × 조준 방향마다 캐릭터를 세워 놓고 휘두르기를 계속 반복시킨다. 홀수 번째
 * 타격은 "맞힌 것", 짝수 번째는 "빗나간 것"으로 쳐서 두 표시를 번갈아 본다.
 * 모션은 코드를 읽어서는 맞는지 알 수 없다 — mapshot처럼 **보면 1초**다.
 * 그리는 경로는 게임과 똑같다(drawCharacterBody). 따로 흉내 내면 여기서만 예쁘다.
 */
import { WEAPONS, TICK_MS, type NetPlayer, type WeaponDef, type WeaponId } from '@gojijeon/shared';
import { beginCharacters, drawCharacterBody } from '../render/characterLayer';
import { SwingAnim, swingPose } from '../render/swingPose';

/**
 * ?phases=hit | ?phases=miss — 움직이는 대신 한 번의 공격을 단계별 정지 화면으로 늘어놓는다.
 * 베는 순간(수십 ms)은 움직이는 화면에서 눈으로 잡을 수 없다.
 */
const PHASE_MODE = new URLSearchParams(location.search).get('phases');
/** [이름, 선딜 진행도(0..1) 또는 타격 뒤 경과 비율(후딜 기준)] */
const STEPS: ReadonlyArray<readonly [string, 'wind' | 'after', number]> = [
  ['rest', 'after', 2], ['wind 50%', 'wind', 0.5], ['wind 100%', 'wind', 1],
  ['strike 10%', 'after', 0.05], ['strike 25%', 'after', 0.12], ['strike 50%', 'after', 0.2],
  ['recover', 'after', 0.6],
];
const stepPose = (def: WeaponDef, step: (typeof STEPS)[number]) => {
  const [, kind, v] = step;
  if (kind === 'wind') return swingPose(def, Math.max(1, Math.round(def.windupTicks * (1 - v))), Infinity);
  return swingPose(def, 0, v * def.recoverTicks * TICK_MS, PHASE_MODE === 'hit');
};

const AIMS = PHASE_MODE ? STEPS.map(() => 0) : [0, Math.PI, -Math.PI / 2, Math.PI / 2, -Math.PI / 4];
const AIM_LABEL = PHASE_MODE ? STEPS.map((s) => s[0]) : ['→', '←', '↑', '↓', '↗'];
const CELL_W = 120;
const CELL_H = 96;
const LABEL_W = 70;
const ZOOM = 2;
/** 한 번 휘두른 뒤 쉬는 시간(ms). 후딜이 끝나고 자세가 돌아오는 것까지 보이게. */
const REST_MS = 500;

const weapons = Object.values(WEAPONS);
const canvas = document.getElementById('sheet') as HTMLCanvasElement;
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('2D canvas unavailable');
canvas.width = (LABEL_W + CELL_W * AIMS.length) * ZOOM;
canvas.height = CELL_H * weapons.length * ZOOM;
canvas.style.width = `${canvas.width / ZOOM}px`;

const anim = new SwingAnim();
const strikes = new Map<number, number>();

const player = (id: number, weapon: WeaponId, x: number, y: number, aim: number, swing: number): NetPlayer => ({
  id, name: '', team: 0, x, y, aim, hp: 100, alive: true, weapon, rarity: 0, swing,
  ore: 0, shard: 0, kills: 0, deaths: 0, connected: true, spectating: false,
  mining: -1, respawnIn: 0, bot: false, skin: id % 8,
});

const frame = (now: number): void => {
  ctx.setTransform(ZOOM, 0, 0, ZOOM, 0, 0);
  ctx.fillStyle = '#2a2320';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;

  const players: NetPlayer[] = [];
  weapons.forEach((def, row) => {
    const windMs = def.windupTicks * TICK_MS;
    const cycle = windMs + def.recoverTicks * TICK_MS + REST_MS;
    const t = now % cycle;
    const swing = t < windMs ? Math.ceil((windMs - t) / TICK_MS) : 0;
    AIMS.forEach((aim, col) => {
      const id = row * AIMS.length + col + 1;
      const x = LABEL_W + col * CELL_W + CELL_W / 2;
      const y = row * CELL_H + CELL_H / 2 + 6;
      players.push(player(id, def.id, x, y, aim, swing));
      // 타격 순간에 번갈아 "맞힘" 이벤트를 넣는다.
      const n = Math.floor(now / cycle);
      if (swing === 0 && strikes.get(id) !== n) {
        strikes.set(id, n);
        if (n % 2 === 1) anim.ingest([{ t: 'hit', x, y, dmg: 1, target: 0, by: id }], now);
      }
    });
    ctx.fillStyle = '#e5e7eb';
    ctx.fillText(def.name.ko, 6, row * CELL_H + 16);
    ctx.fillStyle = '#9ca3af';
    ctx.fillText(def.kind, 6, row * CELL_H + 30);
  });
  AIMS.forEach((_, col) => {
    ctx.fillStyle = '#9ca3af';
    ctx.fillText(AIM_LABEL[col], LABEL_W + col * CELL_W + 4, 12);
  });

  anim.observe(players, now);
  beginCharacters(players);
  if (PHASE_MODE) {
    // 칸마다 정해진 단계의 자세를 그대로 돌려주는 가짜 anim. 그리는 경로는 게임과 같다.
    const still = (col: number): SwingAnim =>
      ({ poseOf: (_p: NetPlayer, def: WeaponDef) => stepPose(def, STEPS[col]) }) as unknown as SwingAnim;
    const style = { isMe: false, teamMode: false, dim: false, wanted: false, nowMs: 0 };
    const look = { sinceSpawn: Number.POSITIVE_INFINITY, flash: 0, ghostRatio: 0, emphasis: 0, blocked: false };
    players.forEach((p, i) => drawCharacterBody(ctx, p, { x: p.x, y: p.y, aim: p.aim }, still(i % AIMS.length), look, style));
    requestAnimationFrame(frame);
    return;
  }
  const style = { isMe: false, teamMode: false, dim: false, wanted: false, nowMs: now };
  const look = { sinceSpawn: Number.POSITIVE_INFINITY, flash: 0, ghostRatio: 0, emphasis: 0, blocked: false };
  for (const p of players) drawCharacterBody(ctx, p, { x: p.x, y: p.y, aim: p.aim }, anim, look, style);
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
