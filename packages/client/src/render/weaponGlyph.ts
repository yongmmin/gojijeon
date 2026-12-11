/**
 * 손에 든 무기를 화면에 얹는 곳.
 *
 * 도트 그림(pixel/weaponPixels) · 캐시(weaponSprites) · 동작(swingPose)을 조립하기만 한다.
 * 무기 id로 분기하지 않는다 — 스프라이트가 없으면 kind만 보고 도형으로 그리므로,
 * shared에 무기를 새로 넣어도 클라를 고치지 않고 일단 나온다. **이 폴백은 지우지 않는다.**
 */
import { PLAYER, type WeaponDef } from '@gojijeon/shared';
import { withAlpha } from './colors';
import type { SwingPose } from './swingPose';
import { SWING, WEAPON_VIS } from './visualConfig';
import { drawWeaponSprite } from './weaponSprites';

export interface HeldState {
  /** 손(무기가 도는 축). 몸통 그림의 앞손 자리. */
  x: number;
  y: number;
  aim: number;
  /**
   * 히트박스 중심. 판정은 여기서 나간다 — 예고 부채꼴과 타격 판정 표시는 손이 아니라
   * 여기를 꼭짓점으로 그려야 "보이는 범위 = 맞는 범위"가 된다.
   */
  cx: number;
  cy: number;
}

export const drawHeldWeapon = (
  ctx: CanvasRenderingContext2D,
  s: HeldState,
  def: WeaponDef,
  pose: SwingPose,
): void => {
  ctx.save();
  // 맞을 범위 예고는 판정과 같은 방향(aim)에 그려야 한다 — 휘두르는 그림만 흔들린다.
  if (pose.charge > 0 && def.kind === 'melee') {
    drawArcTelegraph(ctx, s, def.range, def.halfArc, def.color, pose.charge);
  }
  if (def.kind === 'ranged' && pose.charge > 0) drawAimLine(ctx, s, def, pose.charge);
  if (def.kind === 'throwable' && pose.charge > 0) drawThrowArc(ctx, s, def, pose.charge);
  if (pose.flash > 0) drawStrikeMark(ctx, s, def, pose);
  if (pose.trail > 0) drawSlashTrail(ctx, s, def, pose);

  // 왼쪽을 볼 때는 모든 자세 각을 좌우 대칭으로 뒤집는다. 안 그러면 오른쪽은 위→아래로
  // 내려치는데 왼쪽은 아래→위로 올려친다.
  const side = Math.cos(s.aim) < 0 ? -1 : 1;
  const angle = s.aim + side * pose.angle;
  const hand = WEAPON_VIS.armPx + pose.reach;
  // 왼쪽을 겨누면 그림이 180° 돌아 날이 아래로 간다. 축을 따라 뒤집어 날이 늘 위를 보게.
  const flipY = side < 0;

  // 잔상: 베는 동안 직전 각도들에 무기를 흐리게 한 번씩 더 찍는다. 도트 게임의 "휙"은 이것이다.
  if (pose.phase === 'strike' && pose.trail > 0.15 && def.kind === 'melee') {
    for (let i = SWING.ghosts; i >= 1; i--) {
      const back = side * (pose.angle - pose.trailFrom) * (i / (SWING.ghosts + 1));
      drawWeaponAt(ctx, s, def, angle - back, hand, flipY, pose, pose.trail * (0.45 / i));
    }
  }
  drawWeaponAt(ctx, s, def, angle, hand, flipY, pose, 1);
  ctx.restore();
};

const drawWeaponAt = (
  ctx: CanvasRenderingContext2D,
  s: HeldState,
  def: WeaponDef,
  angle: number,
  hand: number,
  flipY: boolean,
  pose: SwingPose,
  alpha: number,
): void => {
  const hx = s.x + Math.cos(angle) * hand;
  const hy = s.y + Math.sin(angle) * hand;
  const opts = { pulled: pose.pull > 0.35, flipY, alpha: alpha < 1 ? alpha : undefined };
  if (drawWeaponSprite(ctx, def.id, hx, hy, angle, opts)) return;
  if (alpha < 1) return;
  drawFallbackShape(ctx, s, def, angle, hand);
};

/**
 * 타격 순간의 **실제 판정 범위**. 맞혔으면 무기 색으로 밝게 터지고, 빗나갔으면
 * 회색 점선만 남는다. "이 정도 거리면 닿는구나"를 몇 번 휘둘러 보는 것으로
 * 몸이 배우게 하는 장치다 — 예고(선딜) 부채꼴과 같은 꼭짓점·반지름·각도를 쓴다.
 */
const drawStrikeMark = (ctx: CanvasRenderingContext2D, s: HeldState, def: WeaponDef, pose: SwingPose): void => {
  const a = pose.flash;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s.cx, s.cy);
  ctx.arc(s.cx, s.cy, def.range, s.aim - def.halfArc, s.aim + def.halfArc);
  ctx.closePath();
  if (pose.connected) {
    ctx.fillStyle = withAlpha(def.color, 0.32 * a);
    ctx.fill();
    ctx.strokeStyle = withAlpha('#ffffff', 0.9 * a);
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    ctx.fillStyle = withAlpha('#9ca3af', 0.08 * a);
    ctx.fill();
    ctx.strokeStyle = withAlpha('#d1d5db', 0.55 * a);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
  }
  ctx.restore();
};

/** 맞을 범위를 미리 보여주는 부채꼴. 피할 기회를 주는 것이 이 게임의 재미다. */
const drawArcTelegraph = (
  ctx: CanvasRenderingContext2D,
  s: HeldState,
  range: number,
  halfArc: number,
  color: string,
  p: number,
): void => {
  ctx.fillStyle = withAlpha(color, 0.08 + 0.16 * p);
  ctx.beginPath();
  ctx.moveTo(s.cx, s.cy);
  ctx.arc(s.cx, s.cy, range, s.aim - halfArc, s.aim + halfArc);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = withAlpha(color, 0.25 + 0.35 * p);
  ctx.lineWidth = 1;
  ctx.stroke();
};

/** 통로 끝을 노린다는 사실 자체가 정보다. 시위를 당기는 동안에만 보여준다. */
const drawAimLine = (ctx: CanvasRenderingContext2D, s: HeldState, def: WeaponDef, p: number): void => {
  ctx.strokeStyle = withAlpha(def.color, 0.18 + 0.32 * p);
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(s.cx + Math.cos(s.aim) * PLAYER.radius, s.cy + Math.sin(s.aim) * PLAYER.radius);
  ctx.lineTo(s.cx + Math.cos(s.aim) * def.range, s.cy + Math.sin(s.aim) * def.range);
  ctx.stroke();
  ctx.setLineDash([]);
};

/** 폭탄이 어디까지 날아가는지. 자기 발밑에 터뜨리는 사고를 줄인다. */
const drawThrowArc = (ctx: CanvasRenderingContext2D, s: HeldState, def: WeaponDef, p: number): void => {
  ctx.strokeStyle = withAlpha(def.color, 0.35);
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(s.cx, s.cy);
  ctx.lineTo(s.cx + Math.cos(s.aim) * def.range * p, s.cy + Math.sin(s.aim) * def.range * p);
  ctx.stroke();
  ctx.setLineDash([]);
};

/** 궤적 잔상. 한 겹이면 충분하다 — 이게 있고 없고가 타격감의 대부분이다. */
const drawSlashTrail = (
  ctx: CanvasRenderingContext2D,
  s: HeldState,
  def: WeaponDef,
  pose: SwingPose,
): void => {
  // 손에서 도는 무기 끝이 훑은 띠. 안쪽은 손잡이 근처, 바깥은 무기 끝.
  // 사거리를 그대로 쓰면 폭탄(던지는 거리)이나 표창(7칸)에서 화면 절반이 잔상이
  // 되어 근접 베기처럼 보인다. 근접만 사거리를 따라가고, 나머지는 손목만큼만 남긴다.
  const inner = 6;
  const outer = def.kind === 'melee'
    ? Math.min(Math.max(inner + 8, def.range * 0.6), 34)
    : inner + 10;
  const side = Math.cos(s.aim) < 0 ? -1 : 1;
  const from = s.aim + side * pose.trailFrom;
  const to = s.aim + side * pose.angle;
  const ccw = to < from;

  ctx.save();
  ctx.globalAlpha = pose.trail * 0.55;
  ctx.fillStyle = def.color;
  ctx.beginPath();
  ctx.arc(s.x, s.y, outer, from, to, ccw);
  ctx.arc(s.x, s.y, inner, to, from, !ccw);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = pose.trail * 0.9;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(s.x, s.y, outer, from, to, ccw);
  ctx.stroke();
  ctx.restore();
};

/**
 * 스프라이트가 아직 없거나 그림이 정의되지 않은 무기. kind와 레지스트리 수치만 읽는다.
 * 동작(angle/reach)은 스프라이트와 똑같이 먹으므로 폴백 상태에서도 휘두르는 게 보인다.
 */
const drawFallbackShape = (
  ctx: CanvasRenderingContext2D,
  s: HeldState,
  def: WeaponDef,
  angle: number,
  hand: number,
): void => {
  const ox = Math.cos(angle);
  const oy = Math.sin(angle);
  ctx.strokeStyle = def.color;
  ctx.fillStyle = def.color;
  ctx.lineCap = 'round';

  switch (def.kind) {
    case 'shield': {
      const half = def.block ? def.block.halfArc : Math.PI / 3;
      ctx.lineWidth = 5;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(s.x, s.y, hand + 3, angle - half, angle + half);
      ctx.stroke();
      return;
    }
    case 'ranged': {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x + ox * hand * 0.8, s.y + oy * hand * 0.8, 9, angle - 1, angle + 1);
      ctx.stroke();
      return;
    }
    case 'throwable': {
      ctx.beginPath();
      ctx.arc(s.x + ox * hand, s.y + oy * hand, 5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    default: {
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x + ox * hand, s.y + oy * hand);
      ctx.lineTo(s.x + ox * (hand + def.range * 0.7), s.y + oy * (hand + def.range * 0.7));
      ctx.stroke();
    }
  }
};

/** 맨손. 주먹 하나만 표시해 "무장 해제 상태"가 즉시 읽히게 한다. */
export const drawBareHand = (ctx: CanvasRenderingContext2D, s: HeldState): void => {
  ctx.fillStyle = 'rgba(229,231,235,0.7)';
  ctx.beginPath();
  ctx.arc(
    s.x + Math.cos(s.aim) * 3,
    s.y + Math.sin(s.aim) * 3,
    3,
    0,
    Math.PI * 2,
  );
  ctx.fill();
};
