/**
 * 세워진 것들 — 건축물과 코어.
 *
 * 칸의 도트(벽돌·문·포탑·장작)는 지형 레이어가 이미 구웠다. 여기서는 매 틱 바뀌는 것
 * (소속·체력·사거리)과 시간이 들어가는 것(불꽃)만 그 위에 덧붙인다.
 */
import {
  STRUCTURES, TILE, tileCenter, tileXOf, tileYOf, type NetCore, type NetStructure,
} from '@gojijeon/shared';
import { teamColor, withAlpha } from './colors';
import { hpBar } from './hpBar';
import { fromRows } from './pixel/grid';
import { CORE, FLAME_FRAMES, propPalette } from './pixel/propPixels';
import { propSprite } from './propSprite';
import { drawSprite, pixelSprite } from './spriteCache';
import { STRUCT_VIS } from './visualConfig';

const flame = (frame: number, color: string) =>
  pixelSprite(`flame:${frame}:${color}`, () => ({
    grid: fromRows(FLAME_FRAMES[frame], propPalette(color)),
    grip: [FLAME_FRAMES[frame][0].length / 2, FLAME_FRAMES[frame].length],
  }));

export const drawStructure = (ctx: CanvasRenderingContext2D, st: NetStructure, nowMs: number): void => {
  const def = STRUCTURES[st.type];
  const x = tileXOf(st.tile) * TILE;
  const y = tileYOf(st.tile) * TILE;

  // 소속은 네 귀퉁이 꺾쇠로만. 칸 전체에 테를 두르면 벽돌 무늬가 테에 묻힌다.
  ctx.fillStyle = teamColor(st.team);
  const a = STRUCT_VIS.bracket;
  const t = 2;
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + TILE, y, -1, 1], [x, y + TILE, 1, -1], [x + TILE, y + TILE, -1, -1]] as const) {
    ctx.fillRect(sx > 0 ? cx : cx - a, sy > 0 ? cy : cy - t, a, t);
    ctx.fillRect(sx > 0 ? cx : cx - t, sy > 0 ? cy : cy - a, t, a);
  }

  if (def.turret) {
    // 포탑은 한 판에 하나 설까 말까 한 물건이다. 사거리를 눈에 보이게 그려서
    // 세운 쪽도 마주친 쪽도 어디까지가 위험한지 바로 알게 한다.
    ctx.fillStyle = withAlpha(def.color, 0.07);
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + TILE / 2, def.turret.range, 0, Math.PI * 2);
    ctx.fill();
  }
  if (def.heal) {
    ctx.fillStyle = withAlpha(def.color, 0.14);
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + TILE / 2, def.heal.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  if (def.heal) {
    // 불꽃은 시간이 들어가므로 굽지 못한다. 세 장을 돌려 가며 장작 위에 얹는다.
    // 화톳불마다 위상을 어긋내 여러 개가 같이 펄럭이지 않게.
    const f = Math.floor((nowMs + st.tile * 53) / STRUCT_VIS.flameFrameMs) % FLAME_FRAMES.length;
    drawSprite(ctx, flame(f, def.color), x + TILE / 2, y + TILE - 8, 0);
  }

  if (st.hp < st.maxHp) hpBar(ctx, x + TILE / 2, y - 6, TILE - 6, st.hp / st.maxHp);
};

export const drawCore = (ctx: CanvasRenderingContext2D, c: NetCore, nowMs: number): void => {
  const size = TILE * 2;
  const cx = tileCenter(c.tx);
  const cy = tileCenter(c.ty);
  const col = teamColor(c.team);

  // 팀색 바닥 빛 + 수정. 수정이 천천히 위아래로 떠서 "살아 있는 것"으로 읽힌다.
  ctx.fillStyle = withAlpha(col, 0.16);
  ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
  const bob = Math.round(Math.sin(nowMs / 520) * 1.5);
  drawSprite(ctx, propSprite('core', CORE, col), cx, cy + bob, 0);

  hpBar(ctx, cx, cy - size / 2 - 10, size, c.maxHp > 0 ? c.hp / c.maxHp : 0);
};

