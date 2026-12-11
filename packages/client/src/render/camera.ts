/**
 * 카메라. 월드(픽셀) ↔ 화면(픽셀) 변환의 유일한 주인.
 *
 * 살아 있으면 내 캐릭터를 따라가고, 관전 중이면 자유 이동하거나 특정 플레이어를 붙잡는다.
 */
import { MAP_TILES, TILE, clamp } from '@gojijeon/shared';
import { VIS } from './visualConfig.js';

const WORLD_SIZE = MAP_TILES * TILE;

export class Camera {
  /** 화면 중앙이 보고 있는 월드 좌표. */
  x = WORLD_SIZE / 2;
  y = WORLD_SIZE / 2;
  /** 보이는 월드 크기(월드 px). 화면 크기 ÷ zoom. */
  viewW = 1;
  viewH = 1;
  /** 월드 1px이 화면 CSS 몇 px인가. */
  zoom = 1;
  /** 자유 이동 모드(관전). false면 대상 추적. */
  free = false;
  /**
   * 순간 줌 배율(1 = 평소). 고지 점령 같은 절정에 화면을 확 당긴다.
   * 화면↔월드 변환이 같은 zoom을 읽으므로 당기는 동안에도 조준은 마우스를 따라온다.
   */
  punch = 1;

  /** 화면 크기(CSS px)와 기기 배율. 매 프레임 불러도 된다. */
  setViewport(w: number, h: number, dpr = 1): void {
    this.zoom = zoomFor(h, dpr) * this.punch;
    this.viewW = w / this.zoom;
    this.viewH = h / this.zoom;
  }

  /** 추적 대상으로 부드럽게 붙는다. */
  follow(tx: number, ty: number, dtMs: number): void {
    const k = 1 - Math.exp((-VIS.cameraLerpPerSec * dtMs) / 1000);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    this.clampToWorld();
  }

  /** 자유 이동(관전). dir은 -1..1. */
  pan(dx: number, dy: number, dtMs: number): void {
    const step = (VIS.freeCamSpeed * dtMs) / 1000;
    this.x += dx * step;
    this.y += dy * step;
    this.clampToWorld();
  }

  snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.clampToWorld();
  }

  /** 화면보다 맵이 작을 때는 중앙에 둔다 — 그렇지 않으면 경계에 붙인다. */
  private clampToWorld(): void {
    const halfW = this.viewW / 2;
    const halfH = this.viewH / 2;
    this.x = this.viewW >= WORLD_SIZE ? WORLD_SIZE / 2 : clamp(this.x, halfW, WORLD_SIZE - halfW);
    this.y = this.viewH >= WORLD_SIZE ? WORLD_SIZE / 2 : clamp(this.y, halfH, WORLD_SIZE - halfH);
  }

  get left(): number {
    return this.x - this.viewW / 2;
  }

  get top(): number {
    return this.y - this.viewH / 2;
  }

  screenToWorldX(sx: number): number {
    return this.left + sx / this.zoom;
  }

  screenToWorldY(sy: number): number {
    return this.top + sy / this.zoom;
  }

  /** 이후 그리는 모든 좌표를 월드 좌표로 다룰 수 있게 한다. restore는 호출자 몫. */
  apply(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.left), -Math.round(this.top));
  }
}

/**
 * 화면 높이에 맞춘 확대 배율.
 *
 * 예전에는 늘 1배라 화면이 클수록 맵이 넓게 보이고 캐릭터는 작아졌다 —
 * 1080p 모니터에서 타일 34칸이 보여 캐릭터가 점이었다. 화면 높이에 타일이
 * 대략 일정한 수만큼 보이게 키운다.
 *
 * 배율은 "도트 한 칸이 기기 픽셀 정수 개"가 되는 값으로만 고른다. 2.3배 같은
 * 값이면 도트마다 2px·3px이 섞여 줄무늬처럼 일렁인다. 아트 1칸 = 월드 2px이므로
 * zoom × dpr이 0.5의 배수면 된다. 가장 가까운 값으로 반올림한다(내리기만 하면
 * 720p가 늘 1배에 머문다).
 */
export const zoomFor = (viewH: number, dpr: number): number => {
  const step = 0.5 / Math.max(1, dpr);
  const raw = viewH / (VIS.camera.tilesTall * TILE);
  const q = Math.round(raw / step) * step;
  return clamp(q, VIS.camera.minZoom, VIS.camera.maxZoom);
};

export const WORLD_PIXELS = WORLD_SIZE;
