/**
 * 움직이는 것들. 지형 위, 이펙트 아래.
 *
 * 그리는 순서: 고지 → 드롭 → 건축물 → 코어 → 플레이어 몸(y순) → 투사체 → 머리 위 정보.
 * 색과 크기는 전부 shared 레지스트리에서 읽는다.
 */
import {
  ModeId, TILE, tileCenter, tileXOf, tileYOf, type NetOutpost, type NetPlayer,
  wantedTeam,
} from '@gojijeon/shared';
import type { ClientWorld } from '../net/clientWorld';
import type { Pose, SampledWorld } from '../net/snapshotBuffer';
import type { Camera } from './camera';
import { beginCharacters, drawCharacterBody, drawCharacterOverhead, type CharacterStyle } from './characterLayer';
import { teamColor } from './colors';
import { drawDrop } from './dropArt';
import type { HitFeedback } from './hitFeedback';
import { LightLayer } from './lightLayer';
import { drawOutpost } from './outpostLayer';
import { outpostDeco } from './pixel/fx';
import { drawCore, drawStructure } from './structureLayer';
import { drawProjectile } from './projectileArt';
import type { SwingAnim } from './swingPose';

/** 조명은 캔버스 하나를 재사용한다. 지형 바로 위·개체 아래에 깔리므로 여기서 그린다. */
const lighting = new LightLayer();

/** 프레임마다 달라지지만 월드 상태는 아닌 것들. 인자 목록이 길어지는 것을 막는다. */
export interface EntityFrame {
  nowMs: number;
  anim: SwingAnim;
  hits: HitFeedback;
}

export const drawEntities = (
  ctx: CanvasRenderingContext2D,
  world: ClientWorld,
  sample: SampledWorld,
  cam: Camera,
  frame: EntityFrame,
): void => {
  const snap = world.snapshot;
  if (!snap) return;
  const { nowMs, anim, hits } = frame;
  const teamMode = world.mode === ModeId.TEAM;
  const single = world.isSingle;

  // 어둠은 개체보다 먼저 — 사람·투사체·이름표는 어둠에 절대 묻히지 않는다.
  lighting.draw(ctx, world, sample, cam, nowMs);
  if (snap.outpost) drawOutpost(ctx, snap.outpost, nowMs, outpostDecoFor(snap.outpost, snap.players, sample));
  for (const d of snap.drops) drawDrop(ctx, d, nowMs);
  for (const st of world.structures.values()) drawStructure(ctx, st, nowMs);
  for (const c of snap.cores) drawCore(ctx, c, nowMs);

  anim.observe(snap.players, nowMs);
  hits.observe(snap.players, nowMs);
  beginCharacters(snap.players);

  // 화면 밖은 이름표·HP바 비용이 아까우므로 통째로 건너뛴다.
  const pad = TILE * 2;
  const shown: Array<{ p: NetPlayer; pose: Pose; style: CharacterStyle }> = [];
  const wanted = wantedTeam(snap.score);
  for (const p of snap.players) {
    if (!p.alive) continue;
    const pose = sample.players.get(p.id) ?? { x: p.x, y: p.y, aim: p.aim };
    if (
      pose.x < cam.left - pad || pose.x > cam.left + cam.viewW + pad ||
      pose.y < cam.top - pad || pose.y > cam.top + cam.viewH + pad
    ) continue;
    const isMe = p.id === world.youId;
    // 싱글에서 봇 이름까지 또렷하면 정작 내 이름이 묻힌다. 봇은 한 단계 내린다.
    shown.push({ p, pose, style: { isMe, teamMode, dim: single && p.bot, wanted: p.team === wanted, nowMs } });
  }
  // 아래에 선 사람이 앞으로. 머리가 큰 캐릭터라 순서가 틀리면 얼굴이 몸통을 뚫고 나온다.
  shown.sort((a, b) => a.pose.y - b.pose.y);
  for (const s of shown) {
    if (s.p.mining >= 0) drawMiningLink(ctx, s.pose, s.p.mining);
    drawCharacterBody(ctx, s.p, s.pose, anim, hits.look(s.p, nowMs), s.style);
  }
  // 투사체는 날고 있으므로 몸 위에. 몸이 커진 뒤로 몸 아래에 두면 화살이 머리에 숨었다.
  for (const pr of snap.projectiles) {
    const pose = sample.projectiles.get(pr.id) ?? { x: pr.x, y: pr.y, aim: Math.atan2(pr.vy, pr.vx) };
    drawProjectile(ctx, pose, pr.r, pr.weapon, teamColor(pr.team), nowMs, pr.id);
  }
  // 머리 위 정보는 몸을 다 그린 뒤에. 내 것은 맨 마지막 — 겹쳐도 내 이름이 위다.
  shown.sort((a, b) => Number(a.style.isMe) - Number(b.style.isMe));
  for (const s of shown) drawCharacterOverhead(ctx, s.p, s.pose, hits.look(s.p, nowMs), s.style);
};

/** 무엇을 파고 있는지 보이면 "저기 뚫린다"를 남들이 읽을 수 있다. */
const drawMiningLink = (ctx: CanvasRenderingContext2D, pose: Pose, tile: number): void => {
  const tx = tileXOf(tile);
  const ty = tileYOf(tile);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(pose.x, pose.y);
  ctx.lineTo(tileCenter(tx), tileCenter(ty));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeRect(tx * TILE + 1, ty * TILE + 1, TILE - 2, TILE - 2);
};

/** 고지 장식 세기. 살아 있는 사람 중 가장 가까운 거리로 정한다(보간된 위치 기준). */
const outpostDecoFor = (o: NetOutpost, players: readonly NetPlayer[], sample: SampledWorld): number => {
  const cx = tileCenter(o.tx);
  const cy = tileCenter(o.ty);
  let nearest = Number.POSITIVE_INFINITY;
  for (const p of players) {
    if (!p.alive) continue;
    const pose = sample.players.get(p.id) ?? p;
    nearest = Math.min(nearest, Math.hypot(pose.x - cx, pose.y - cy));
  }
  return outpostDeco(nearest, o.radius);
};
