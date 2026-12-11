/**
 * 날아다니는 것들.
 *
 * 그림은 `NetProjectile.weapon`이 가리키는 무기의 **kind**로 고른다 — 무기 id로
 * 분기하지 않으므로 shared에 새 투사체 무기를 넣어도 이 파일은 그대로다.
 * `weapon`이 null이면 무기에서 나온 것이 아니다(포탑 탄). 화살과 확실히 다르게
 * 그려야 "누가 쏜 것인지"가 맞기 전에 읽힌다.
 */
import { weaponDef, type WeaponId } from '@gojijeon/shared';
import { MATERIAL as M } from './visualConfig';
import { withAlpha } from './colors';
import { lighten } from './pixel/color';
import { ARROW, BOLT, LOBBED } from './pixel/propPixels';
import { propSprite } from './propSprite';
import { drawSprite } from './spriteCache';
import { drawWeaponSprite } from './weaponSprites';
import type { Pose } from '../net/snapshotBuffer';

/**
 * 같은 kind 안에서도 나는 모양이 다른 무기가 있다(활은 곧게 날고 표창은 돈다).
 * 무기 id로 코드를 가르는 대신 **그림 표**를 두고, 없으면 kind 폴백으로 간다 —
 * 원거리 무기가 또 생겨도 이 파일은 그대로다.
 */
type ProjectileDraw = (
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  r: number,
  weapon: WeaponId,
  color: string,
  nowMs: number,
  id: number,
) => void;

export const drawProjectile = (
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  r: number,
  weapon: WeaponId | null,
  color: string,
  nowMs: number,
  id: number,
): void => {
  if (weapon === null) {
    drawBolt(ctx, pose, r, color, nowMs);
    return;
  }
  const custom = PROJECTILE_ART[weapon];
  if (custom) {
    custom(ctx, pose, r, weapon, color, nowMs, id);
    return;
  }
  if (weaponDef(weapon).kind === 'throwable') {
    drawLobbed(ctx, pose, r, weapon, color, nowMs);
    return;
  }
  drawArrow(ctx, pose, r, color);
};

/**
 * 제 축으로 빠르게 도는 것. 화살과의 결정적 차이가 회전이라 진행 방향과 무관하게 돈다.
 * 손에 든 그림을 그대로 돌리므로 "주운 것이 저것"이 한 번에 붙는다.
 */
const spinning: ProjectileDraw = (ctx, pose, r, weapon, color, nowMs, id) => {
  // id를 위상에 섞지 않으면 여러 개가 한 몸처럼 같은 각도로 돈다.
  const spin = nowMs / 38 + id * 1.7;

  ctx.fillStyle = withAlpha(color, 0.16);
  ctx.beginPath();
  ctx.arc(pose.x, pose.y, r * 3.4, 0, Math.PI * 2);
  ctx.fill();
  // 짧은 꼬리. 회전만 있으면 날아가는 중인지 멈춰 있는지 알 수 없다.
  drawTrail(ctx, pose, color, 3, Math.max(5, r * 2.2), 4);

  if (drawWeaponSprite(ctx, weapon, pose.x, pose.y, spin, { scale: 0.9 })) return;

  // 스프라이트가 아직 안 구워졌을 때. 도는 십자 하나로 버틴다.
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(spin);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 2, 0); ctx.lineTo(r * 2, 0);
  ctx.moveTo(0, -r * 2); ctx.lineTo(0, r * 2);
  ctx.stroke();
  ctx.restore();
};

const PROJECTILE_ART: Partial<Record<WeaponId, ProjectileDraw>> = {
  shuriken: spinning,
};

/**
 * 꼬리: 진행 반대쪽으로 점점 옅고 작아지는 네모 몇 개. 상태 없이 현재 방향만으로 그린다 —
 * 지나온 자리를 기억하면 투사체마다 배열이 생기고, 벽에 맞아 사라질 때 꼬리만 남는다.
 */
const drawTrail = (
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  color: string,
  count: number,
  spacing: number,
  size: number,
): void => {
  const dx = -Math.cos(pose.aim);
  const dy = -Math.sin(pose.aim);
  ctx.fillStyle = color;
  for (let i = 1; i <= count; i++) {
    const k = 1 - i / (count + 1);
    const s = Math.max(2, Math.round(size * k));
    ctx.globalAlpha = 0.65 * k;
    ctx.fillRect(Math.round(pose.x + dx * spacing * i - s / 2), Math.round(pose.y + dy * spacing * i - s / 2), s, s);
  }
  ctx.globalAlpha = 1;
};

/** 활에서 나온 것. 촉이 팀색 — 누가 쏜 화살인지가 맞기 전에 읽혀야 한다. */
const drawArrow = (ctx: CanvasRenderingContext2D, pose: Pose, r: number, color: string): void => {
  drawTrail(ctx, pose, lighten(color, 0.4), 4, Math.max(5, r * 2), 4);
  drawSprite(ctx, propSprite('arrow', ARROW, color), pose.x, pose.y, pose.aim);
};

/**
 * 포탑 탄. 사람이 쏜 것이 아니므로 화살과 실루엣부터 다르게 —
 * 꼬리가 짧고 둥근 탄이 흰 심을 품고 번진다.
 */
const drawBolt = (
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  r: number,
  color: string,
  nowMs: number,
): void => {
  const pulse = 0.75 + 0.25 * Math.sin(nowMs / 70);
  ctx.fillStyle = withAlpha(color, 0.22);
  ctx.beginPath();
  ctx.arc(pose.x, pose.y, Math.max(2.5, r) * 3 * pulse, 0, Math.PI * 2);
  ctx.fill();
  drawTrail(ctx, pose, color, 2, Math.max(4, r * 1.6), 4);
  drawSprite(ctx, propSprite('bolt', BOLT, color), pose.x, pose.y, 0);
};

/** 던져진 몸통. 회전과 깜빡이는 심지 불꽃이 "곧 터진다"를 말해 준다. */
const drawLobbed = (
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  r: number,
  weapon: WeaponId,
  color: string,
  nowMs: number,
): void => {
  // 몸통은 무기 고유색, 팀색은 바닥 그림자로만 — 폭탄은 누가 던졌든 똑같이 위험하다.
  ctx.fillStyle = withAlpha(color, 0.25);
  ctx.beginPath();
  ctx.arc(pose.x, pose.y + 4, r * 2.1, 0, Math.PI * 2);
  ctx.fill();
  const spin = Math.floor(nowMs / 90) * (Math.PI / 2);
  drawSprite(ctx, propSprite('lobbed', LOBBED, weaponDef(weapon).color), pose.x, pose.y, spin);
  // 불꽃은 회전과 무관하게 깜빡여야 타이머처럼 보인다.
  if (Math.floor(nowMs / 60) % 2 === 0) {
    ctx.fillStyle = M.spark;
    ctx.fillRect(Math.round(pose.x - 2), Math.round(pose.y - r * 1.9 - 2), 4, 4);
  }
};
