/**
 * 플레이어 한 명을 화면에 세운다 — 그림자, 몸, 손에 든 것, 머리 위 정보.
 *
 * **두 번에 나눠 그린다.** 몸은 아래에 선 사람이 앞으로 오게 y순으로, 머리 위 정보
 * (체력바·이름표·내 표식)는 그 다음에 한꺼번에. 캐릭터가 커지자 뒤에 선 사람의
 * 이름표를 앞사람 머리가 덮었다 — 한 번에 그리면 그 순서를 피할 수 없다.
 *
 * 몸은 좌우 반전만 하고, 무기만 조준 각도로 돈다. 몸까지 돌리면 도트가 깨지고
 * 귀여움이 사라진다.
 */
import { PLAYER, REVEAL, WEAPONS, rarityDef, type NetPlayer } from '@gojijeon/shared';
import type { Pose } from '../net/snapshotBuffer';
import { t } from '../i18n';
import { shade, teamColor, withAlpha } from './colors';
import type { HitLook } from './hitFeedback';
import { hpBar } from './hpBar';
import { drawNameTag } from './nameTag';
import { MotionTracker, charFrame, overheadLayout, spawnLook } from './pixel/charAnim';
import { CHAR_H, CHAR_W, composeCharacter, type CharPose } from './pixel/character';
import { MARKER } from './pixel/propPixels';
import { skinOf } from './pixel/skins';
import { propSprite } from './propSprite';
import { drawSprite, pixelSprite, type Sprite } from './spriteCache';
import type { SwingAnim } from './swingPose';
import { CHAR_VIS, PIXEL, RARITY_VIS, VIS } from './visualConfig';
import { drawBareHand, drawHeldWeapon } from './weaponGlyph';

const motion = new MotionTracker();
const LAYOUT = overheadLayout();

/** 바닥에 선 발 기준점. 외형·프레임과 무관하게 같은 곳이라 이름표 높이가 흔들리지 않는다. */
const characterSprite = (skin: number, team: string, pose: CharPose, white: boolean): Sprite =>
  pixelSprite(`c:${skin}:${team}:${pose.legs}:${pose.headDy}:${white ? 1 : 0}`, () => ({
    grid: composeCharacter(skin, team, pose, white),
    grip: [CHAR_W / 2, CHAR_H],
  }));

export interface CharacterStyle {
  isMe: boolean;
  teamMode: boolean;
  /** 싱글의 봇처럼 이름표 존재감을 낮출 대상. */
  dim: boolean;
  /** 현상수배(1등, COMEBACK). 이름표 위에 붉은 표가 붙는다 — 모두가 노릴 표적. */
  wanted: boolean;
  nowMs: number;
}

/** 이번 프레임에 그릴 사람들. 걷기 기억을 정리하는 김에 받는다. */
export const beginCharacters = (players: readonly NetPlayer[]): void => {
  motion.retain(new Set(players.map((p) => p.id)));
};

export const drawCharacterBody = (
  ctx: CanvasRenderingContext2D,
  p: NetPlayer,
  pose: Pose,
  anim: SwingAnim,
  hit: HitLook,
  style: CharacterStyle,
): void => {
  const col = teamColor(p.team);
  const { moving, left, stride } = motion.observe(p.id, pose.x, pose.y, pose.aim, style.nowMs);
  // 위상을 id로 어긋낸다. 안 그러면 봇 일곱이 군무처럼 같이 숨 쉰다.
  const frame = charFrame(moving, style.nowMs, p.id * 337, stride);
  const spawn = spawnLook(hit.sinceSpawn);
  const weapon = p.weapon ? WEAPONS[p.weapon] : null;
  const swing = weapon ? anim.poseOf(p, weapon, style.nowMs) : null;
  // 휘두를 때 몸도 따라간다 — 선딜에 젖히고 타격에 내딛는다. 위아래는 절반만(원근감).
  const lean = swing ? swing.lean : 0;
  const lx = Math.cos(pose.aim) * lean;
  const ly = Math.sin(pose.aim) * lean * 0.5;
  const bodyX = pose.x + lx;
  const footY = pose.y + CHAR_VIS.footY + frame.bob * PIXEL.scale + spawn.dy + ly;

  drawFootprint(ctx, pose.x, pose.y, col, style.isMe, spawn.flash);

  ctx.save();
  if (!p.connected) ctx.globalAlpha = CHAR_VIS.disconnectedAlpha;

  // 위를 겨누면 무기가 몸 뒤로 간다. 늘 앞에 그리면 머리 위로 칼이 솟아 얼굴을 가린다.
  const weaponBehind = Math.sin(pose.aim) < -0.35;
  // 앞손: 보는 쪽 손. 몸 그림의 S 칸 자리라 무기를 "쥔" 것처럼 보인다.
  const held = {
    x: bodyX + (left ? -CHAR_VIS.handX : CHAR_VIS.handX),
    y: footY - CHAR_VIS.handY,
    aim: pose.aim,
    cx: pose.x,
    cy: pose.y,
  };
  // 귀한 무기는 손 뒤에 등급 색 후광. 다가가기 전에 "저 사람 전설 들었다"가 보여야 피하거나 노린다.
  const tier = weapon ? rarityDef(p.rarity) : null;
  const drawHand = (): void => {
    if (tier && tier.reveal >= REVEAL.glow) {
      ctx.fillStyle = withAlpha(tier.color, 0.35);
      ctx.beginPath();
      ctx.arc(held.x, held.y, RARITY_VIS.handGlowPx, 0, Math.PI * 2);
      ctx.fill();
    }
    if (weapon && swing) drawHeldWeapon(ctx, held, weapon, swing);
    else drawBareHand(ctx, held);
  };
  if (weaponBehind) drawHand();

  const skin = skinOf(p);
  drawSprite(ctx, characterSprite(skin, col, frame, false), bodyX, footY, 0, { flipX: left });

  // 맞은 몸을 통째로 하얗게. 등장 순간에도 같은 흰 실루엣이 빠져나간다.
  const white = Math.max(hit.blocked ? 0 : hit.flash, spawn.flash);
  if (white > 0.01) {
    drawSprite(ctx, characterSprite(skin, col, frame, true), bodyX, footY, 0, { flipX: left, alpha: white });
  }
  if (!weaponBehind) drawHand();
  ctx.restore();

  // 막힌 것은 피가 아니라 금속이다. 흰 번쩍임 대신 파란 테만 울린다.
  if (hit.blocked && hit.flash > 0) {
    ctx.strokeStyle = withAlpha('#93c5fd', hit.flash);
    ctx.lineWidth = 3 + hit.flash * 3;
    ctx.beginPath();
    ctx.arc(pose.x, pose.y, PLAYER.radius + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
};

/**
 * 발밑 그림자 = 맞는 범위. 가로 반지름이 히트박스 반지름과 같아서, 그림자에 닿으면
 * 맞는다는 것이 눈으로 읽힌다. 테두리는 팀색 — 스프라이트가 가려져도 팀이 남는다.
 */
const drawFootprint = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  col: string,
  isMe: boolean,
  spawnFlash: number,
): void => {
  const cy = y + CHAR_VIS.footY - 1;
  const rx = PLAYER.radius;
  const ry = CHAR_VIS.shadowRy;
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = withAlpha(col, 0.85);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (spawnFlash > 0) {
    ctx.strokeStyle = withAlpha(col, spawnFlash);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, cy, rx + 10 * spawnFlash, ry + 5 * spawnFlash, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (!isMe) return;
  // 내 발밑에만 흰 테 + 노란 테. 밝은 바닥에서도 어두운 땅굴에서도 하나는 남는다.
  const { ringGap, ringWidth } = VIS.self;
  ctx.lineWidth = ringWidth;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(x, cy, rx + ringGap, ry + ringGap * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(250,204,21,0.8)';
  ctx.beginPath();
  ctx.ellipse(x, cy, rx + ringGap + ringWidth, ry + ringGap * 0.5 + ringWidth, 0, 0, Math.PI * 2);
  ctx.stroke();
};

/** 체력바 → 이름표 → 내 표식. 높이는 전부 overheadLayout 한 곳에서 온다. */
export const drawCharacterOverhead = (
  ctx: CanvasRenderingContext2D,
  p: NetPlayer,
  pose: Pose,
  hit: HitLook,
  style: CharacterStyle,
): void => {
  // 등장 중에는 몸이 위에서 떨어지므로 머리 위 정보도 같이 내려온다.
  const y = pose.y + spawnLook(hit.sinceSpawn).dy;
  // 적 체력바는 만난 순간부터 보여야 싸울지 도망갈지 정할 수 있다 — 항상 그린다.
  hpBar(ctx, pose.x, y + LAYOUT.hpY, VIS.hpBarWidth, p.hp / PLAYER.maxHp, hit);
  const label = style.isMe ? t('tag.me', { name: p.name }) : p.name;
  drawNameTag(ctx, pose.x, y + LAYOUT.nameBottom, label, {
    color: style.isMe ? '#ffffff' : style.teamMode ? shade(teamColor(p.team), 1.35) : '#e5e7eb',
    alpha: style.dim ? VIS.nameTag.botAlpha : 1,
    emphasis: style.isMe,
  });
  if (style.wanted) {
    drawNameTag(ctx, pose.x, y + LAYOUT.nameBottom - VIS.nameTag.height - 3, t('tag.wanted'), {
      color: '#fff1f1', alpha: 1, emphasis: true, fill: 'rgba(185,28,28,0.92)',
    });
  }
  if (!style.isMe) return;
  const { bobAmp, bobPeriodMs } = VIS.self;
  const bob = Math.sin((style.nowMs / bobPeriodMs) * Math.PI * 2) * bobAmp;
  drawSprite(ctx, propSprite('marker', MARKER, '#facc15'), pose.x, y + LAYOUT.markerTip + bob, 0);
};
