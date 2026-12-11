/**
 * 지형 레이어.
 *
 * 맵은 128×128 = 16384칸이다. 매 프레임 전부 도는 것은 낭비이므로 오프스크린 캔버스에
 * 한 번 그려두고, 서버가 알려준 바뀐 칸(과 그 이웃)만 덧그린다.
 *
 * 오프스크린은 **아트 해상도**(칸당 16px)다. 화면에 옮길 때 PIXEL.scale배로 늘린다 —
 * 월드 해상도(칸당 32px)로 들고 있으면 4096² = 64MB인데, 이러면 16MB로 끝나고 도트도 또렷하다.
 *
 * 그림은 타일 레지스트리의 속성만 본다(tileArt). 타일 id로 가르는 곳이 없다.
 */
import { MAP_TILES, STRUCTURES, TILE, TILES, tileXOf, tileYOf, type TileDef, type TileId } from '@gojijeon/shared';
import type { ClientWorld } from '../net/clientWorld';
import type { Camera } from './camera';
import { withAlpha } from './colors';
import { darken, lighten } from './pixel/color';
import { fromRows } from './pixel/grid';
import { STRUCTURE_ART, propPalette, structureLook } from './pixel/propPixels';
import {
  CRACKS, E, N, S, TILE_ART, W, crackStage, hash, openMask, tileTexture, variantOf, type TileLook,
} from './pixel/tileArt';
import { gridCanvas } from './spriteCache';
import { TILE_VIS } from './visualConfig';

/** 건물 밑에 깔 바닥. 바닥 타일을 id가 아니라 "평평하고 걸을 수 있는 것"으로 찾는다. */
const FLOOR: TileLook =
  Object.values(TILES).find((d) => !d.solid && d.texture === 'flat') ?? { color: '#12151b', texture: 'flat', solid: false };

const textures = new Map<string, HTMLCanvasElement>();
const textureOf = (look: TileLook, v: number): HTMLCanvasElement => {
  const key = `${look.color}:${look.texture}:${look.solid ? 1 : 0}:${v}`;
  let c = textures.get(key);
  if (!c) {
    c = gridCanvas(tileTexture(look, v));
    textures.set(key, c);
  }
  return c;
};

const structureCanvas = (look: keyof typeof STRUCTURE_ART, color: string): HTMLCanvasElement => {
  const key = `st:${look}:${color}`;
  let c = textures.get(key);
  if (!c) {
    c = gridCanvas(fromRows(STRUCTURE_ART[look], propPalette(color)));
    textures.set(key, c);
  }
  return c;
};

const crackCache = new Map<string, HTMLCanvasElement>();
const crackCanvas = (stage: number, color: string): HTMLCanvasElement => {
  const key = `${stage}:${color}`;
  let c = crackCache.get(key);
  if (!c) {
    c = gridCanvas(fromRows(CRACKS[stage - 1], { x: darken(color, 0.62) }));
    crackCache.set(key, c);
  }
  return c;
};

export class TileLayer {
  private readonly canvas: HTMLCanvasElement = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private epoch = -1;
  private n = MAP_TILES;
  /**
   * 시간이 들어가는 칸. 맥동·반짝임은 오프스크린에 구울 수 없어 매 프레임 그 자리에만 덧칠한다.
   * 봉쇄벽 한 줄, 노드 몇 칸, 광맥 수백 칸뿐이고 화면 밖은 건너뛴다.
   */
  private readonly energyTiles = new Map<number, string>();
  private readonly glintTiles = new Set<number>();

  constructor() {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot create a 2D canvas context');
    this.ctx = ctx;
  }

  /** 매 프레임 호출. 지형이 갈렸으면 전체, 아니면 바뀐 칸과 그 이웃만 다시 그린다. */
  sync(world: ClientWorld): void {
    if (this.epoch !== world.mapEpoch) {
      this.epoch = world.mapEpoch;
      this.rebuild(world);
      return;
    }
    if (world.dirty.size === 0) return;
    // 칸 하나가 뚫리면 이웃 벽의 앞면·그림자가 바뀐다. 그래서 이웃까지 다시 칠한다.
    const todo = new Set<number>();
    for (const idx of world.dirty) {
      todo.add(idx);
      const tx = tileXOf(idx);
      const ty = tileYOf(idx);
      if (ty > 0) todo.add(idx - this.n);
      if (ty < this.n - 1) todo.add(idx + this.n);
      if (tx > 0) todo.add(idx - 1);
      if (tx < this.n - 1) todo.add(idx + 1);
    }
    for (const idx of todo) this.paint(world, idx);
  }

  /** 카메라 변환이 이미 적용된 컨텍스트에 보이는 부분만 늘려서 복사한다. */
  draw(ctx: CanvasRenderingContext2D, cam: Camera, nowMs: number): void {
    // 도트는 이 한 줄이 전부다. 이후 월드에 그리는 모든 스프라이트가 계단 그대로 찍힌다.
    ctx.imageSmoothingEnabled = false;
    const k = TILE / TILE_ART;
    const ax = Math.max(0, Math.floor(cam.left / k));
    const ay = Math.max(0, Math.floor(cam.top / k));
    const aw = Math.min(this.canvas.width - ax, Math.ceil(cam.viewW / k) + 2);
    const ah = Math.min(this.canvas.height - ay, Math.ceil(cam.viewH / k) + 2);
    if (aw <= 0 || ah <= 0) return;
    ctx.drawImage(this.canvas, ax, ay, aw, ah, ax * k, ay * k, aw * k, ah * k);
    this.drawEnergyPulse(ctx, cam, nowMs);
    this.drawGlints(ctx, cam, nowMs);
  }

  /** 봉쇄벽이 "곧 열릴 것"으로 보이려면 숨을 쉬어야 한다. 정지한 벽은 영구적으로 보인다. */
  private drawEnergyPulse(ctx: CanvasRenderingContext2D, cam: Camera, nowMs: number): void {
    if (this.energyTiles.size === 0) return;
    const alpha = TILE_VIS.energyBase + TILE_VIS.energyAmp * (0.5 + 0.5 * Math.sin((nowMs / TILE_VIS.energyMs) * Math.PI * 2));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [idx, color] of this.energyTiles) {
      const x = tileXOf(idx) * TILE;
      const y = tileYOf(idx) * TILE;
      if (!visible(cam, x, y)) continue;
      ctx.fillStyle = withAlpha(color, alpha);
      ctx.fillRect(x, y, TILE, TILE);
    }
    ctx.restore();
  }

  /**
   * 광맥의 반짝임. 칸마다 주기·위치를 어긋내 한꺼번에 깜빡이지 않게 한다.
   * 주기의 앞 일부에만 빛나므로 화면 위 광맥 대부분은 그 순간 조용하다 — 눈이 덜 지친다.
   */
  private drawGlints(ctx: CanvasRenderingContext2D, cam: Camera, nowMs: number): void {
    if (this.glintTiles.size === 0) return;
    const { glintMs, glintOn } = TILE_VIS;
    const px = TILE / TILE_ART;
    ctx.save();
    ctx.fillStyle = '#fffbea';
    for (const idx of this.glintTiles) {
      const x = tileXOf(idx) * TILE;
      const y = tileYOf(idx) * TILE;
      if (!visible(cam, x, y)) continue;
      const period = glintMs + (hash(idx, 5) % 900);
      const t = (nowMs + hash(idx, 6)) / period;
      const phase = t - Math.floor(t);
      if (phase > glintOn) continue;
      const a = Math.sin((phase / glintOn) * Math.PI);
      const cycle = Math.floor(t);
      const gx = x + (3 + (hash(idx, cycle) % 10)) * px;
      const gy = y + (3 + (hash(idx, cycle + 99) % 10)) * px;
      ctx.globalAlpha = a;
      ctx.fillRect(gx, gy, px, px);
      ctx.globalAlpha = a * 0.6;
      ctx.fillRect(gx - px, gy, px, px);
      ctx.fillRect(gx + px, gy, px, px);
      ctx.fillRect(gx, gy - px, px, px);
      ctx.fillRect(gx, gy + px, px, px);
    }
    ctx.restore();
  }

  private rebuild(world: ClientWorld): void {
    this.energyTiles.clear();
    this.glintTiles.clear();
    this.n = world.mapTiles || MAP_TILES;
    const px = this.n * TILE_ART;
    if (this.canvas.width !== px || this.canvas.height !== px) {
      this.canvas.width = px;
      this.canvas.height = px;
    }
    this.ctx.clearRect(0, 0, px, px);
    for (let i = 0; i < this.n * this.n; i++) this.paint(world, i);
  }

  private defAt(world: ClientWorld, tx: number, ty: number): TileDef | null {
    if (tx < 0 || ty < 0 || tx >= this.n || ty >= this.n) return null;
    return TILES[world.tiles[ty * this.n + tx] as TileId];
  }

  private paint(world: ClientWorld, idx: number): void {
    const tx = tileXOf(idx);
    const ty = tileYOf(idx);
    const ax = tx * TILE_ART;
    const ay = ty * TILE_ART;
    const def = TILES[world.tiles[idx] as TileId];
    const c = this.ctx;

    // 봉쇄벽이 무너지면 그 칸의 맥동도 같이 사라져야 한다.
    if (def.texture === 'energy') this.energyTiles.set(idx, def.color);
    else this.energyTiles.delete(idx);
    if (def.texture === 'ore') this.glintTiles.add(idx);
    else this.glintTiles.delete(idx);

    const structure = world.structures.get(idx);
    const v = variantOf(idx);
    c.clearRect(ax, ay, TILE_ART, TILE_ART);
    c.drawImage(textureOf(structure ? FLOOR : def, v), ax, ay);
    if (structure) {
      const sd = STRUCTURES[structure.type];
      c.drawImage(structureCanvas(structureLook(sd), sd.color), ax, ay);
    }

    // 맵 밖은 막힌 것으로 본다 — 외곽 바깥에 가짜 절벽이 생기지 않게.
    const open = openMask((dx, dy) => {
      const d = this.defAt(world, tx + dx, ty + dy);
      return d !== null && !d.solid;
    });
    if (def.solid && !structure) this.paintWallEdges(ax, ay, def.color, open);
    else if (!def.solid) this.paintFloorShade(ax, ay, open);

    // 건축물 피해는 개체 레이어의 HP 바가 보여준다. 여기서는 굴착 진행만 표시한다.
    if (structure || !def.mineable || def.hp <= 0) return;
    const stage = crackStage(world.tileHp[idx], def.hp);
    if (stage === 0) return;
    c.fillStyle = `rgba(0,0,0,${(stage * TILE_VIS.crackDarken).toFixed(3)})`;
    c.fillRect(ax, ay, TILE_ART, TILE_ART);
    c.drawImage(crackCanvas(stage, def.color), ax, ay);
  }

  /**
   * 3/4 시점의 벽. 아래가 트였으면 벽의 **앞면**이 보이고, 그 위 모서리는 빛을 받는다.
   * 옆이 트였으면 옆 모서리만 어둡게. 앞면이 있어야 땅굴이 "파인 것"으로 읽힌다 —
   * 예전처럼 평면 사각형이면 벽과 바닥이 같은 높이의 색 칠하기로 보였다.
   */
  private paintWallEdges(ax: number, ay: number, color: string, open: number): void {
    const c = this.ctx;
    const face = TILE_VIS.wallFace;
    if (open & S) {
      c.fillStyle = darken(color, 0.5);
      c.fillRect(ax, ay + TILE_ART - face, TILE_ART, face);
      c.fillStyle = darken(color, 0.62);
      for (let x = 1; x < TILE_ART; x += 4) c.fillRect(ax + x, ay + TILE_ART - face + 1, 1, face - 1);
      c.fillStyle = lighten(color, 0.18);
      c.fillRect(ax, ay + TILE_ART - face - 1, TILE_ART, 1);
    }
    if (open & N) {
      c.fillStyle = lighten(color, 0.3);
      c.fillRect(ax, ay, TILE_ART, 1);
    }
    c.fillStyle = darken(color, 0.4);
    if (open & E) c.fillRect(ax + TILE_ART - 1, ay, 1, TILE_ART);
    if (open & W) c.fillRect(ax, ay, 1, TILE_ART);
  }

  /** 바닥: 위쪽 벽이 드리운 그림자와 옆 벽의 얕은 그늘. */
  private paintFloorShade(ax: number, ay: number, open: number): void {
    const c = this.ctx;
    if (!(open & N)) {
      TILE_VIS.floorShadow.forEach((a, row) => {
        c.fillStyle = `rgba(0,0,0,${a})`;
        c.fillRect(ax, ay + row, TILE_ART, 1);
      });
    }
    c.fillStyle = `rgba(0,0,0,${TILE_VIS.sideShadow})`;
    if (!(open & W)) c.fillRect(ax, ay, 1, TILE_ART);
    if (!(open & E)) c.fillRect(ax + TILE_ART - 1, ay, 1, TILE_ART);
  }
}

const visible = (cam: Camera, x: number, y: number): boolean =>
  x + TILE >= cam.left && x <= cam.left + cam.viewW && y + TILE >= cam.top && y <= cam.top + cam.viewH;
