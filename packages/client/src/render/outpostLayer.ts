/**
 * 고지(맵 한가운데의 상징물). 게임 이름이 여기서 나오므로 화면에서 제일 화려해야 한다.
 *
 * 지형 레이어가 아니라 여기서 그린다 — 주인·진행도·경합이 매 틱 바뀌므로
 * 오프스크린에 구워 두는 지형 캐시와는 수명이 다르다.
 *
 * 그리는 것(아래→위): 점령 반경 → 맥동 링 → 빛기둥 → 비콘·깃발 → 불티 → 점령 게이지.
 * 그중 **장식**(맥동 링·빛기둥·불티)은 `deco`(0..1)를 곱한다. 고지 위에서 싸우면
 * 장식이 칼과 화살을 덮으므로, 사람이 가까울수록 낮춘다(fx.outpostDeco).
 * 정보(반경·게이지·경합)는 낮추지 않는다 — 싸울 때가 정작 그걸 읽어야 할 때다.
 *
 * 점령·빼앗김의 순간(빛 폭발·흔들림)은 이벤트라 effects.ts가 맡는다.
 */
import { tileCenter, type NetOutpost } from '@gojijeon/shared';
import { t } from '../i18n';
import { teamColor, withAlpha } from './colors';
import { lighten } from './pixel/color';
import { hash } from './pixel/tileArt';
import { FLAG_FRAMES, OUTPOST_TOWER } from './pixel/propPixels';
import { propSprite } from './propSprite';
import { drawSprite } from './spriteCache';
import { OUTPOST_VIS as O } from './visualConfig';

/** 주인 색. 중립은 팀색과 절대 겹치지 않는 회색이어야 한다. */
export const outpostColor = (o: NetOutpost): string =>
  o.owner === null ? O.neutral : teamColor(o.owner);

/** 경합 중에는 점멸시켜 "지금 둘 다 있다"를 색이 아니라 움직임으로 알린다. */
const blinking = (nowMs: number): boolean =>
  Math.floor(nowMs / O.contestBlinkMs) % 2 === 0;

const wave = (nowMs: number, periodMs: number): number => 0.5 + 0.5 * Math.sin((nowMs / periodMs) * Math.PI * 2);

export const drawOutpost = (
  ctx: CanvasRenderingContext2D,
  o: NetOutpost,
  nowMs: number,
  deco: number,
): void => {
  const cx = tileCenter(o.tx);
  const cy = tileCenter(o.ty);
  const owned = outpostColor(o);
  // 점령 중이면 장식도 점령하는 팀 색으로 물든다 — 게이지 말고도 "누가 먹고 있나"가 보인다.
  const live = o.capturing !== null && o.progress > 0 ? teamColor(o.capturing) : owned;

  drawField(ctx, cx, cy, o, owned, nowMs);
  if (deco > 0.01) drawPulseRings(ctx, cx, cy, o.radius, live, nowMs, deco);
  if (deco > 0.01) drawBeam(ctx, cx, cy, live, nowMs, deco);
  drawSprite(ctx, propSprite('outpost', OUTPOST_TOWER, owned), cx, cy + 8, 0);
  // 깃발은 주인이 있을 때만 — 빈 깃대가 서 있으면 "누군가의 것"으로 오해한다.
  // 깃대는 비콘 왕관(반폭 7.5칸 = 15px) 바로 오른쪽. 더 붙이면 왕관 가지와 겹친다.
  if (o.owner !== null) {
    const f = Math.floor(nowMs / O.flagFrameMs) % FLAG_FRAMES.length;
    drawSprite(ctx, propSprite(`flag${f}`, FLAG_FRAMES[f], owned), cx + 18, cy + 8, 0);
  }
  if (deco > 0.01) drawSparks(ctx, cx, cy, o.radius, live, nowMs, deco);
  drawGauge(ctx, cx, cy, o, nowMs);
};

/** 점령 판정 반경. 서 있어야 하는 자리를 은은하게, 테두리는 도트처럼 끊어서. */
const drawField = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  o: NetOutpost,
  color: string,
  nowMs: number,
): void => {
  const warn = o.contested && blinking(nowMs);
  const c = warn ? O.contest : color;
  ctx.fillStyle = withAlpha(c, O.fieldAlpha + (warn ? 0.06 : 0));
  ctx.beginPath();
  ctx.arc(cx, cy, o.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = withAlpha(c, warn ? 0.85 : 0.45);
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -(nowMs / 60) % 8;
  ctx.stroke();
  ctx.setLineDash([]);
};

/** 안에서 밖으로 번지는 두 겹의 링. 고지가 "숨 쉬는 곳"으로 보인다. */
const drawPulseRings = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  nowMs: number,
  deco: number,
): void => {
  ctx.lineWidth = 2;
  for (let k = 0; k < 2; k++) {
    const t = ((nowMs / O.ringMs) + k * 0.5) % 1;
    ctx.strokeStyle = withAlpha(color, (1 - t) * 0.55 * deco);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * (0.25 + 0.75 * t), 0, Math.PI * 2);
    ctx.stroke();
  }
};

/** 하늘로 솟는 빛기둥. 가산 합성이라 어두운 땅굴에서 멀리서도 보인다. */
const drawBeam = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  nowMs: number,
  deco: number,
): void => {
  const top = cy - O.beamH;
  const w = O.beamW * (0.8 + 0.2 * wave(nowMs, O.beamMs));
  const g = ctx.createLinearGradient(0, cy, 0, top);
  g.addColorStop(0, withAlpha(color, 0.55 * deco));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(Math.round(cx - w / 2), top, Math.round(w), O.beamH);
  // 기둥 가운데 흰 심. 이게 있어야 색 띠가 아니라 "빛"으로 읽힌다.
  ctx.fillStyle = withAlpha('#ffffff', 0.35 * deco);
  ctx.fillRect(cx - 2, top + O.beamH * 0.3, 4, O.beamH * 0.7);
  ctx.restore();
};

/**
 * 떠오르는 불티. 상태 없이 시각만으로 위치를 계산한다 — 파티클 풀에 넣으면
 * 화면 밖에서도 쌓이고, 고지가 안 보일 때도 비용이 든다.
 */
const drawSparks = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  nowMs: number,
  deco: number,
): void => {
  const bright = lighten(color, 0.5);
  for (let i = 0; i < O.sparkCount; i++) {
    const t = (nowMs / O.sparkMs + i / O.sparkCount) % 1;
    const cycle = Math.floor(nowMs / O.sparkMs + i / O.sparkCount);
    const a = ((hash(i, cycle) % 628) / 100);
    const r = radius * (0.15 + ((hash(i, cycle + 7) % 70) / 100));
    const x = Math.round(cx + Math.cos(a) * r);
    const y = Math.round(cy + Math.sin(a) * r * 0.6 - t * O.sparkRise);
    ctx.fillStyle = withAlpha(i % 3 === 0 ? '#ffffff' : bright, (1 - t) * 0.9 * deco);
    const s = i % 4 === 0 ? 4 : 2;
    ctx.fillRect(x, y, s, s);
  }
};

/** 비콘 둘레의 칸 게이지. 12시부터 시계방향으로 찬다. 경합이면 칸이 붉게 깜빡인다. */
const drawGauge = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  o: NetOutpost,
  nowMs: number,
): void => {
  const r = O.gaugeRadius;
  const n = O.gaugeSegments;
  const step = (Math.PI * 2) / n;
  const gap = step * 0.22;
  const filled = o.capturing !== null ? Math.floor(Math.min(1, o.progress) * n + 1e-6) : 0;
  const warn = o.contested && blinking(nowMs);
  const fill = warn ? O.contest : o.capturing !== null ? teamColor(o.capturing) : O.neutral;

  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineWidth = O.gaugeWidth + 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = O.gaugeWidth;
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + i * step + gap / 2;
    ctx.strokeStyle = i < filled ? fill : 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a0 + step - gap);
    ctx.stroke();
  }

  if (o.contested) {
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = blinking(nowMs) ? O.contest : '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 4;
    const word = t('fx.contested');
    ctx.strokeText(word, cx, cy + r + 12);
    ctx.fillText(word, cx, cy + r + 12);
  }
  ctx.restore();
};

/** 미니맵용. 중앙 한 칸이라 점 하나로는 안 보이므로 마름모로 키운다. `k`는 월드px→미니맵px 배율. */
export const drawOutpostMark = (
  ctx: CanvasRenderingContext2D,
  o: NetOutpost,
  x: number,
  y: number,
  k: number,
): void => {
  const cx = x + tileCenter(o.tx) * k;
  const cy = y + tileCenter(o.ty) * k;
  const s = O.minimapMark;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = outpostColor(o);
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.lineWidth = 1.5;
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.restore();
};
