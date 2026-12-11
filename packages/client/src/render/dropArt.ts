/**
 * 바닥에 놓인 것들 — 구급품·자원·무기.
 *
 * 구급품은 체력이 가득하면 줍지 않고 바닥에 2분을 남는다 — 멀쩡할 때 지나쳤다가 다치고
 * 되돌아오는 것이 이 아이템의 요점이다. 그러려면 **멀리서 보이고, 기억에 남아야**
 * 하므로 무기·광석과 실루엣부터 다른 흰 상자 + 붉은 십자로 그린다.
 */
import {
  PLAYER, REVEAL, TILES, Tile, WEAPONS, rarityDef, type DropKind, type NetDrop,
} from '@gojijeon/shared';
import type { Camera } from './camera';
import { withAlpha } from './colors';
import { lighten } from './pixel/color';
import { CRYSTAL, MEDKIT, NUGGET } from './pixel/propPixels';
import { propSprite } from './propSprite';
import { drawSprite } from './spriteCache';
import { drawWeaponSprite } from './weaponSprites';
import { HEALTH_VIS, RARITY_VIS, WEAPON_VIS } from './visualConfig';

/** 자원 드롭 색도 레지스트리에서 끌어온다 — 광석은 광맥 색, 조각은 노드 색. */
const DROP_COLOR: Record<DropKind, string> = {
  weapon: '#ffffff',
  ore: TILES[Tile.ORE_VEIN].color,
  shard: TILES[Tile.SHARD_NODE].color,
  health: HEALTH_VIS.cross,
};

/** 맥동은 눈길을 끌기 위한 것이다 — 규칙과는 아무 관계가 없다. */
const pulseOf = (nowMs: number, phase: number): number =>
  0.5 + 0.5 * Math.sin((nowMs / HEALTH_VIS.pulseMs) * Math.PI * 2 + phase);

export const drawHealthDrop = (ctx: CanvasRenderingContext2D, d: NetDrop, nowMs: number): void => {
  const pulse = pulseOf(nowMs, d.id * 0.9);
  const bob = (pulse - 0.5) * 2 * HEALTH_VIS.bobPx;

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(d.x, d.y + 7, 8, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // 후광이 숨 쉬듯 커졌다 작아진다. 어두운 땅굴에서 이게 없으면 그냥 흰 점이다.
  ctx.fillStyle = withAlpha(HEALTH_VIS.cross, 0.1 + 0.14 * pulse);
  ctx.beginPath();
  ctx.arc(d.x, d.y + bob, HEALTH_VIS.glowPx * (0.75 + 0.18 * pulse), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawSprite(ctx, propSprite('medkit', MEDKIT, HEALTH_VIS.cross), d.x, d.y + bob, 0);
};

/**
 * 다쳤을 때만, 화면 밖에 있는 가장 가까운 구급품 방향을 가장자리에 찍는다.
 * 멀쩡할 때도 띄우면 화면이 화살표로 뒤덮이므로 조건을 좁게 잡았다.
 */
export const drawHealthCompass = (
  ctx: CanvasRenderingContext2D,
  drops: readonly NetDrop[],
  me: { x: number; y: number; hp: number },
  cam: Camera,
  viewW: number,
  viewH: number,
  nowMs: number,
): void => {
  if (me.hp >= PLAYER.maxHp) return;

  let best: NetDrop | null = null;
  let bestD2 = HEALTH_VIS.compassRange ** 2;
  for (const d of drops) {
    if (d.kind !== 'health') continue;
    // 화면 안에 있으면 눈으로 보면 된다. 가리키는 건 안 보이는 것만.
    const onScreen =
      d.x > cam.left && d.x < cam.left + cam.viewW && d.y > cam.top && d.y < cam.top + cam.viewH;
    if (onScreen) continue;
    const d2 = (d.x - me.x) ** 2 + (d.y - me.y) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = d;
    }
  }
  if (!best) return;

  const a = Math.atan2(best.y - me.y, best.x - me.x);
  const cx = viewW / 2;
  const cy = viewH / 2;
  const r = Math.min(cx, cy) - HEALTH_VIS.compassInset;
  const x = cx + Math.cos(a) * r;
  const y = cy + Math.sin(a) * r;
  const pulse = pulseOf(nowMs, 0);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.globalAlpha = 0.45 + 0.35 * pulse;
  ctx.fillStyle = HEALTH_VIS.cross;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-6, -6);
  ctx.lineTo(-6, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

/**
 * 귀한 무기 위로 솟는 빛기둥과 떠오르는 반짝이. 상태 없이 시각만으로 그린다 —
 * 파티클 풀에 넣으면 화면 밖 드롭에도 비용이 들고, 주워지는 순간 지울 방법이 필요해진다.
 * 버린 안: 고지(outpostLayer)의 빛기둥을 같이 쓰기. 크기가 고지 기준으로 묶여 있어 드롭이
 * 고지만큼 커지거나, 고지 쪽을 고치면 드롭까지 같이 움직인다.
 */
const drawBeam = (ctx: CanvasRenderingContext2D, d: NetDrop, color: string, nowMs: number): void => {
  const V = RARITY_VIS;
  const breathe = 0.75 + 0.25 * Math.sin((nowMs / V.beamMs) * Math.PI * 2 + d.id);
  const top = d.y - V.beamH;
  const w = Math.round(V.beamW * breathe);
  const g = ctx.createLinearGradient(0, d.y, 0, top);
  g.addColorStop(0, withAlpha(color, 0.5 * breathe));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(Math.round(d.x - w / 2), top, w, V.beamH);
  ctx.fillStyle = withAlpha('#ffffff', 0.3 * breathe);
  ctx.fillRect(Math.round(d.x - 1), top + V.beamH * 0.35, 2, V.beamH * 0.65);
  const bright = lighten(color, 0.5);
  for (let i = 0; i < V.sparkCount; i++) {
    const t = (nowMs / V.sparkMs + i / V.sparkCount) % 1;
    // 자리를 드롭 id와 순번으로 고정 — 매 프레임 무작위면 반짝이가 아니라 지글거림이다.
    const a = (d.id * 2.39 + i * 1.7) % (Math.PI * 2);
    const x = Math.round(d.x + Math.cos(a) * (6 + (i % 3) * 4));
    const y = Math.round(d.y - 4 - t * V.sparkRise);
    ctx.fillStyle = withAlpha(i % 2 === 0 ? '#ffffff' : bright, (1 - t) * 0.95);
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
};

/**
 * 바닥의 전리품. 무기는 손에 들었을 때와 **같은 그림**으로 그린다 —
 * 멀리서 "저건 창이다, 곡괭이 버리고 가자"가 성립해야 주우러 갈 이유가 생긴다.
 */
export const drawDrop = (ctx: CanvasRenderingContext2D, d: NetDrop, nowMs: number): void => {
  if (d.kind === 'health') {
    drawHealthDrop(ctx, d, nowMs);
    return;
  }
  if (d.kind !== 'weapon') {
    // 자원은 금방 빨려 들어가는 작은 것이라 흔들지 않는다. 조각만 각진 수정이다.
    const art = d.kind === 'shard' ? CRYSTAL : NUGGET;
    drawSprite(ctx, propSprite(d.kind, art, DROP_COLOR[d.kind]), d.x, d.y, 0);
    return;
  }

  // 흔들리지 않으면 바닥 무늬에 묻힌다. 드롭 id로 위상을 어긋내 여러 개가 같이 뛰지 않게.
  const phase = d.id * 0.7;
  const bob = Math.sin(nowMs / WEAPON_VIS.dropBobMs * Math.PI * 2 + phase) * WEAPON_VIS.dropBobPx;
  const color = d.weapon ? WEAPONS[d.weapon].color : DROP_COLOR.weapon;
  const tier = rarityDef(d.rarity);
  // 후광은 등급 색이 이긴다 — 바닥에서 읽혀야 하는 건 "무슨 무기"보다 "얼마나 귀한가"다.
  // 무기 종류는 그림이 이미 말한다.
  const glowing = tier.reveal >= REVEAL.glow;
  const halo = glowing ? tier.color : color;
  const pulse = glowing ? 0.5 + 0.5 * Math.sin((nowMs / RARITY_VIS.glowMs) * Math.PI * 2 + phase) : 0;

  if (tier.reveal >= REVEAL.beam) drawBeam(ctx, d, tier.color, nowMs);

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(d.x, d.y + 6, 9, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = withAlpha(halo, glowing ? 0.22 + 0.16 * pulse : 0.16);
  ctx.beginPath();
  ctx.arc(d.x, d.y + bob, RARITY_VIS.glowPx + (glowing ? 2 + 3 * pulse : 0), 0, Math.PI * 2);
  ctx.fill();
  if (glowing) {
    // 테두리 한 줄. 채운 원만 있으면 땅 색에 따라 묻힌다.
    ctx.strokeStyle = withAlpha(tier.color, 0.55 + 0.35 * pulse);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();

  // 돌리지 않는다 — 도트를 돌리면 계단이 깨져 멀리서 무엇인지 안 읽힌다. 가로로 누운
  // 그대로가 "저건 창이다"를 가장 빨리 말한다. 버린 안: 예전처럼 천천히 회전.
  const drawn = d.weapon !== null &&
    drawWeaponSprite(ctx, d.weapon, d.x, d.y + bob, 0, { scale: WEAPON_VIS.dropScale });
  if (drawn) return;

  // 그림 없는 무기 — 예전 마름모로 버틴다(kind 폴백과 같은 취지).
  ctx.save();
  ctx.translate(d.x, d.y + bob);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = color;
  ctx.fillRect(-6, -6, 12, 12);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-6, -6, 12, 12);
  ctx.restore();
};
