/**
 * 도트 격자 → 캔버스 스프라이트 캐시.
 *
 * 격자는 **최초 1회만** 굽는다. 매 프레임 픽셀을 fillRect로 찍으면 8인 난전에서
 * 프레임이 무너진다. 구운 캔버스는 아트 해상도(1칸 = 1px) 그대로 두고, 그릴 때
 * imageSmoothing을 끈 채 PIXEL.scale배로 늘린다 — 메모리는 1/4, 계단은 또렷하다.
 *
 * 무엇을 그리는지는 모른다. 캐릭터·무기·타일·구급품이 전부 여기를 지난다.
 * 버린 안: SVG를 이미지로 래스터화하던 예전 경로 — 비동기라 첫 프레임에 폴백이
 * 깜빡였고, 도트 격자는 동기로 바로 구워지므로 더 이상 필요 없다.
 */
import type { Grid } from './pixel/grid';
import { PIXEL } from './visualConfig';

export interface Sprite {
  readonly image: HTMLCanvasElement;
  /** 월드 px 크기. */
  readonly w: number;
  readonly h: number;
  /** 좌상단 기준 기준점 위치(월드 px). 회전 중심이자 배치 기준. */
  readonly gx: number;
  readonly gy: number;
}

const ready = new Map<string, Sprite>();

/** 격자를 아트 해상도 캔버스로. 같은 색이 이어지는 가로 구간은 한 번에 칠한다. */
export const gridCanvas = (g: Grid): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, g.w);
  canvas.height = Math.max(1, g.h);
  const c = canvas.getContext('2d');
  if (!c) return canvas;
  for (let y = 0; y < g.h; y++) {
    let x = 0;
    while (x < g.w) {
      const col = g.px[y * g.w + x];
      let run = 1;
      while (x + run < g.w && g.px[y * g.w + x + run] === col) run++;
      if (col !== null) {
        c.fillStyle = col;
        c.fillRect(x, y, run, 1);
      }
      x += run;
    }
  }
  return canvas;
};

/**
 * 키로 캐시된 스프라이트. 없으면 `make`로 격자를 받아 바로 굽는다.
 * @param grip 기준점(아트 픽셀 좌표). 손잡이·발바닥처럼 그림마다 다르다.
 */
export const pixelSprite = (
  key: string,
  make: () => { grid: Grid; grip: readonly [number, number] },
): Sprite => {
  const hit = ready.get(key);
  if (hit) return hit;
  const { grid, grip } = make();
  const s = PIXEL.scale;
  const sp: Sprite = { image: gridCanvas(grid), w: grid.w * s, h: grid.h * s, gx: grip[0] * s, gy: grip[1] * s };
  ready.set(key, sp);
  return sp;
};

export interface DrawOpts {
  scale?: number;
  alpha?: number;
  /** 좌우 반전. 회전 전에 적용되므로 "왼쪽을 보는 그림"을 따로 굽지 않아도 된다. */
  flipX?: boolean;
  /**
   * 위아래 반전(회전 뒤 그림 축 기준). 왼쪽을 겨눈 무기를 180° 돌리면 날이 아래로
   * 뒤집힌다 — 그때 축을 따라 한 번 뒤집어 날이 위를 보게 한다.
   */
  flipY?: boolean;
}

/** 기준점을 (x, y)에 두고 `angle`만큼 돌려 그린다. */
export const drawSprite = (
  ctx: CanvasRenderingContext2D,
  sp: Sprite,
  x: number,
  y: number,
  angle: number,
  opts: DrawOpts = {},
): void => {
  const k = opts.scale ?? 1;
  // 회전도 반전도 없으면 save/restore 없이 바로 찍는다 — 타일·드롭처럼 수가 많은 쪽이 대부분 여기다.
  if (angle === 0 && !opts.flipX && !opts.flipY && opts.alpha === undefined) {
    ctx.drawImage(sp.image, Math.round(x - sp.gx * k), Math.round(y - sp.gy * k), sp.w * k, sp.h * k);
    return;
  }
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(angle);
  if (opts.flipX) ctx.scale(-1, 1);
  if (opts.flipY) ctx.scale(1, -1);
  ctx.drawImage(sp.image, -sp.gx * k, -sp.gy * k, sp.w * k, sp.h * k);
  ctx.restore();
};
