/**
 * 카메라 변환 **밖**에 그리는 것들 — 화면에 고정된 겹.
 *
 * 여기서는 순서가 곧 우선순위다. 제일 급한 경고를 먼저 깔고, **미니맵을 맨 마지막에**
 * 그린다 — 구역 경고가 한창일 때가 정작 "어디로 뛰어야 하나"를 미니맵에서 읽어야
 * 하는 때라서, 경고 무늬가 미니맵을 덮으면 안 된다.
 */
import { PLAYER, Phase, TILES, Tile, tileCenter } from '@gojijeon/shared';
import { loc } from '../i18n';
import { isTouch } from '../device';
import type { ClientWorld } from '../net/clientWorld';
import type { Camera } from './camera';
import { drawHealthCompass } from './dropArt';
import type { Effects } from './effects';
import type { Minimap } from './minimap';
import { minimapLayout } from './visualConfig';
import { drawZoneWarning, outsideZone } from './zoneLayer';

/**
 * 주 입력 장치는 세션 중에 바뀌지 않는다. 매 프레임 matchMedia를 새로 묻지 않고
 * 처음 그릴 때 한 번만 확인한다(모듈 로드 시점에 읽으면 테스트 환경에서 터진다).
 */
let touchCache: boolean | null = null;
const touchDevice = (): boolean => (touchCache ??= isTouch());

export interface ScreenLayerDeps {
  world: ClientWorld;
  cam: Camera;
  minimap: Minimap;
  effects: Effects;
  viewW: number;
  viewH: number;
  nowMs: number;
}

/**
 * 고지가 화면 밖이면 화면 가장자리에 고지 쪽 화살표를 띄운다.
 *
 * 심사자처럼 해 보니 전투가 시작돼도 어디로 가야 하는지 미니맵 말고는 알 길이 없었다.
 * 기지를 나서자마자 암반에 부딪혀 돌아섰다. 이 게임의 목표는 하나뿐이니 늘 가리킨다.
 */
const drawHillCompass = (
  ctx: CanvasRenderingContext2D, world: ClientWorld, cam: Camera, viewW: number, viewH: number, nowMs: number,
): void => {
  const snap = world.snapshot;
  const me = world.me;
  if (!snap?.outpost || !me || !me.alive || (snap.phase !== Phase.PREP && snap.phase !== Phase.COMBAT)) return;
  const hx = tileCenter(snap.outpost.tx);
  const hy = tileCenter(snap.outpost.ty);
  if (hx > cam.left && hx < cam.left + cam.viewW && hy > cam.top && hy < cam.top + cam.viewH) return;

  const a = Math.atan2(hy - me.y, hx - me.x);
  const cx = viewW / 2;
  const cy = viewH / 2;
  // 가로로 긴 화면에서 원을 쓰면 좌우 끝이 비므로 화면 테두리에 붙인다.
  const inset = 46;
  const s = Math.min((cx - inset) / Math.abs(Math.cos(a) || 1e-6), (cy - inset) / Math.abs(Math.sin(a) || 1e-6));
  const x = cx + Math.cos(a) * s;
  const y = cy + Math.sin(a) * s;
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 220);
  const gold = TILES[Tile.OUTPOST].color;

  ctx.save();
  ctx.translate(x, y);
  ctx.save();
  ctx.rotate(a);
  ctx.translate(4 * pulse, 0);
  ctx.fillStyle = gold;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-10, -14);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-10, 14);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = gold;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeText(loc(TILES[Tile.OUTPOST].name), -Math.cos(a) * 26, -Math.sin(a) * 26);
  ctx.fillText(loc(TILES[Tile.OUTPOST].name), -Math.cos(a) * 26, -Math.sin(a) * 26);
  ctx.restore();
};

export const drawScreenLayer = (ctx: CanvasRenderingContext2D, d: ScreenLayerDeps): void => {
  const { world, cam, viewW, viewH, nowMs } = d;
  const me = world.me;
  const snap = world.snapshot;

  d.effects.drawVignette(ctx, viewW, viewH, me ? me.hp / PLAYER.maxHp : 1, nowMs);

  const zone = snap?.zone;
  if (zone && me && me.alive && outsideZone(me.x, me.y, zone)) {
    drawZoneWarning(ctx, zone, me.x, me.y, viewW, viewH, nowMs);
  }
  if (snap && me && me.alive) {
    drawHealthCompass(ctx, snap.drops, me, cam, viewW, viewH, nowMs);
  }
  drawHillCompass(ctx, world, cam, viewW, viewH, nowMs);
  d.minimap.draw(ctx, world, cam, minimapLayout(viewW, viewH, touchDevice()));
};
