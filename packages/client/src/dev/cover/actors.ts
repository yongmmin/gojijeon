/**
 * 커버의 캐릭터 한 명 = 게임 캐릭터 격자 + 게임 무기 격자를 Scale2x로 키워 동작 순간으로 세운 것.
 *
 * 몸은 게임과 똑같이 composeCharacter로 만든다. 따로 그리면 커버에서만 예쁜
 * "게임에 없는 캐릭터"가 된다. 동작은 무기 각도·다리 프레임·잔상으로만 낸다 —
 * 게임에서도 몸은 돌지 않고 무기만 돈다(characterLayer).
 */
import { WEAPONS, type WeaponId } from '@gojijeon/shared';
import { teamColor } from '../../render/colors';
import { CHAR_OUTLINE, characterPalette, composeCharacter } from '../../render/pixel/character';
import { fromRows, outline, type Grid } from '../../render/pixel/grid';
import { HEAD_W, MAX_HEAD_H } from '../../render/pixel/skins';
import { WEAPON_OUTLINE, WEAPON_PIXELS, weaponPalette } from '../../render/pixel/weaponPixels';
import { gridCanvas } from '../../render/spriteCache';
import { rotate, upscale } from './gridOps';

export interface ActorSpec {
  skin: number;
  team: number;
  weapon: WeaponId;
  /** 발바닥 가운데(장면 아트 좌표). */
  x: number;
  y: number;
  /** Scale2x 횟수. 1 = 2배(중경), 2 = 4배(주인공). */
  up: number;
  /** 무기 방향(오른쪽을 볼 때 기준, 라디안). -π/2가 위. */
  angle: number;
  /** 잔상이 시작된 각도. 있으면 휘두르는 중이다. */
  trailFrom?: number;
  left?: boolean;
  legs?: number;
  pulled?: boolean;
  /** 손에서 무기 그립까지(원래 아트 칸). 찌르기는 앞으로 뻗는다. */
  reach?: number;
  /** 위로 든 무기도 몸 앞에 그린다(주인공이 치켜든 무기는 보여야 한다). */
  front?: boolean;
  /** 고지 쪽(가로 방향 부호)에서 오는 역광. 실루엣 가장자리에 빛 테가 생긴다. */
  rim?: { dx: number; color: string };
}

/** 오른손 = 몸통 셋째 줄 오른쪽 S 칸(character.ts의 BODY). 외곽선 한 칸만큼 밀린다. */
const HAND: readonly [number, number] = [1 + (HEAD_W - 10) / 2 + 9 + 0.5, 1 + MAX_HEAD_H + 2 + 0.5];
export const weaponGrid = (id: WeaponId, pulled: boolean): { grid: Grid; grip: [number, number] } | null => {
  const art = WEAPON_PIXELS[id];
  if (!art) return null;
  const pose = pulled && art.pulled ? art.pulled : art;
  return {
    grid: outline(fromRows(pose.rows, weaponPalette(WEAPONS[id].color)), WEAPON_OUTLINE),
    grip: [pose.grip[0] + 1, pose.grip[1] + 1],
  };
};

/** 한 명을 자기 캔버스에 그린다. 반환값의 (fx, fy)가 캔버스 안 발바닥 위치. */
export const actorCanvas = (a: ActorSpec): { canvas: HTMLCanvasElement; fx: number; fy: number } => {
  const k = 2 ** a.up;
  const color = teamColor(a.team);
  const body = upscale(composeCharacter(a.skin, color, { legs: a.legs ?? 0, headDy: 0 }), a.up, CHAR_OUTLINE);
  const w = weaponGrid(a.weapon, a.pulled ?? false);
  const pad = w ? Math.max(w.grid.w, w.grid.h) * k + 8 * k : 8 * k;
  const canvas = document.createElement('canvas');
  canvas.width = body.w + pad * 2;
  canvas.height = body.h + pad * 2;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('2D canvas unavailable');
  c.imageSmoothingEnabled = false;

  const reach = (a.reach ?? 0) * k;
  const hx = pad + HAND[0] * k + Math.cos(a.angle) * reach;
  const hy = pad + HAND[1] * k + Math.sin(a.angle) * reach;
  const big = w ? { grid: upscale(w.grid, a.up, WEAPON_OUTLINE), grip: [w.grip[0] * k, w.grip[1] * k] as const } : null;
  const put = (g: Grid, pivot: readonly [number, number], alpha = 1): void => {
    c.globalAlpha = alpha;
    c.drawImage(gridCanvas(g), Math.round(hx - pivot[0]), Math.round(hy - pivot[1]));
    c.globalAlpha = 1;
  };
  // 위로 치켜든 무기는 몸 뒤로 — 게임도 위를 겨누면 무기를 몸 뒤에 그린다.
  const behind = !a.front && Math.sin(a.angle) < -0.6;
  const drawWeapon = (): void => {
    if (!big) return;
    const r = rotate(big.grid, a.angle, big.grip);
    put(r.grid, r.pivot);
    // 쥔 손. 무기 위에 덮어야 "들고 있는" 것으로 읽힌다.
    const skin = characterPalette(a.skin, color).S;
    const hand = upscale(outline(fromRows(['SS', 'SS'], { S: skin }), CHAR_OUTLINE), a.up);
    put(hand, [hand.w / 2, hand.h / 2]);
  };
  // 궤적은 언제나 몸 뒤. 앞에 깔면 얼굴을 흰 막으로 덮는다(첫 시도에서 그랬다).
  // 버린 안: 직전 각도마다 무기 실루엣을 흐리게 겹치는 잔상(게임의 방식) — 4배로 키우면
  // 자루와 머리가 부채꼴로 쌓여 회색 원판이 됐다. 커버에서는 초승달 궤적 하나가 더 또렷하다.
  if (big && a.trailFrom !== undefined) {
    drawSlash(c, hx, hy, a.trailFrom, a.angle, Math.max(big.grid.w - big.grip[0], 10 * k), color);
  }
  if (behind) drawWeapon();
  c.drawImage(gridCanvas(body), pad, pad);
  if (!behind) drawWeapon();

  const fy = pad + body.h;
  if (!a.left) {
    if (a.rim) rimLight(canvas, a.rim.dx, a.rim.color, a.up + 1);
    return { canvas, fx: pad + body.w / 2, fy };
  }
  const flipped = document.createElement('canvas');
  flipped.width = canvas.width;
  flipped.height = canvas.height;
  const f = flipped.getContext('2d');
  if (!f) throw new Error('2D canvas unavailable');
  f.scale(-1, 1);
  f.drawImage(canvas, -canvas.width, 0);
  if (a.rim) rimLight(flipped, a.rim.dx, a.rim.color, a.up + 1);
  return { canvas: flipped, fx: canvas.width - (pad + body.w / 2), fy };
};

/**
 * 역광 테: 빛 쪽(가로 dx, 그리고 위)으로 `width`칸 안에 투명이 있는 불투명 칸을 빛 색으로 섞는다.
 * 반사광은 칸 단위로 섞는다 — 반투명 덧칠은 도트 가장자리를 흐린다.
 */
const rimLight = (canvas: HTMLCanvasElement, dx: number, color: string, width: number): void => {
  const c = canvas.getContext('2d');
  if (!c) return;
  const img = c.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const W = canvas.width;
  const n = parseInt(color.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const alphaAt = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= W || y >= canvas.height ? 0 : d[(y * W + x) * 4 + 3];
  const lit: number[] = [];
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < W; x++) {
      if (alphaAt(x, y) < 200) continue;
      let edge = alphaAt(x, y - 1) < 40;
      for (let j = 1; j <= width && !edge; j++) edge = alphaAt(x + dx * j, y) < 40;
      if (edge) lit.push((y * W + x) * 4);
    }
  }
  for (const i of lit) for (let k = 0; k < 3; k++) d[i + k] = Math.round(d[i + k] * 0.35 + rgb[k] * 0.65);
  c.putImageData(img, 0, 0);
};

/**
 * 베기 궤적: 무기 끝이 지나간 초승달. 칸마다 점을 찍어 도트로 남긴다(캔버스 arc는 흐린 가장자리).
 * 안쪽은 흰색, 바깥 가장자리는 팀색 — 누구의 공격인지가 궤적에도 남는다.
 */
const drawSlash = (
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  from: number,
  to: number,
  len: number,
  team: string,
): void => {
  const span = to - from;
  const steps = Math.ceil(Math.abs(span) * len * 1.5);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = from + span * t;
    // 끝으로 갈수록(지금 무기 쪽) 두껍고 진하다.
    const thick = Math.max(1, Math.round(len * 0.3 * t * t));
    for (let d = 0; d < thick; d++) {
      const r = len - d;
      c.globalAlpha = 0.25 + 0.6 * t;
      c.fillStyle = d < 2 ? team : '#ffffff';
      c.fillRect(Math.round(cx + Math.cos(ang) * r), Math.round(cy + Math.sin(ang) * r), 1, 1);
    }
  }
  c.globalAlpha = 1;
};
