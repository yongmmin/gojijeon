/**
 * 커버 장면의 배경 조각들. 전부 **아트 해상도 캔버스**(1px = 아트 1칸)에 그린다 —
 * 마지막에 한 번 정수 배로 늘리므로 어떤 조각도 반 칸에 걸칠 수 없다.
 *
 * 빛(후광·빛기둥·비네트)도 그라디언트를 쓰지 않고 칸마다 단계 색을 찍는다.
 * 매끈한 그라디언트를 늘리면 도트 장면 위에 흐린 얼룩이 생긴다(버린 안).
 * 단계 경계에는 체커 디더를 섞어 띠가 계단처럼 보이지 않게 한다.
 */
import { TILES, Tile, type TileDef } from '@gojijeon/shared';
import { withAlpha } from '../../render/colors';
import { darken, lighten } from '../../render/pixel/color';
import { fromRows, outline, type Grid } from '../../render/pixel/grid';
import { FLAG_FRAMES, OUTPOST_TOWER, PROP_OUTLINE, propPalette, type PropArt } from '../../render/pixel/propPixels';
import { CRACKS, TILE_ART, hash, tileTexture } from '../../render/pixel/tileArt';
import { gridCanvas } from '../../render/spriteCache';
import { upscale } from './gridOps';

export type Ctx = CanvasRenderingContext2D;

/** 같은 시드면 같은 그림. 저장할 때마다 별 위치가 바뀌면 세 장의 분위기가 흔들린다. */
export const rng = (seed: number): (() => number) => {
  let i = 0;
  return () => (hash(i++, seed) % 100000) / 100000;
};

export const blit = (c: Ctx, g: Grid, x: number, y: number, alpha = 1): void => {
  c.globalAlpha = alpha;
  c.drawImage(gridCanvas(g), Math.round(x), Math.round(y));
  c.globalAlpha = 1;
};

export const DIRT = TILES[Tile.SOFT_WALL];
export const ORE = TILES[Tile.ORE_VEIN];
export const STONE = TILES[Tile.HARD_WALL];
export const FLOOR = TILES[Tile.EMPTY];
export const HILL = TILES[Tile.OUTPOST];
const SHARD = TILES[Tile.SHARD_NODE];

/** 하늘(동굴 위 밤하늘): 위가 가장 어둡다. 밝은 것은 고지 하나여야 한다. */
export const paintSky = (c: Ctx, w: number, horizon: number, seed: number): void => {
  const bands = ['#07050d', '#0b0816', '#110c20', '#18112b', '#201736', '#2a1e43'];
  bands.forEach((col, i) => {
    c.fillStyle = col;
    const y0 = Math.floor((horizon * i) / bands.length);
    c.fillRect(0, y0, w, horizon - y0);
  });
  const r = rng(seed);
  c.fillStyle = '#c7c2e8';
  for (let i = 0; i < (w * horizon) / 260; i++) {
    const x = Math.floor(r() * w);
    const y = Math.floor(r() * horizon * 0.9);
    c.globalAlpha = 0.25 + r() * 0.6;
    c.fillRect(x, y, 1, 1);
  }
  c.globalAlpha = 1;
};

/** 칸마다 단계 알파. `fn`이 0..1 거리(1 밖은 안 그림)를 준다. */
export const bandFill = (
  c: Ctx,
  box: readonly [number, number, number, number],
  color: string,
  alphas: readonly number[],
  dist: (x: number, y: number) => number,
): void => {
  const [x0, y0, x1, y1] = box;
  for (let y = Math.max(0, y0); y < y1; y++) {
    for (let x = Math.max(0, x0); x < x1; x++) {
      const dither = (x + y) & 1 ? 0.35 : 0;
      const b = Math.floor(dist(x, y) * alphas.length + dither);
      if (b < 0 || b >= alphas.length) continue;
      c.fillStyle = withAlpha(color, alphas[b]);
      c.fillRect(x, y, 1, 1);
    }
  }
};

/** 고지 후광. 가로로 넓은 타원 — 3/4 시점의 바닥에 깔린 빛이다. */
export const paintGlow = (c: Ctx, cx: number, cy: number, r: number, color: string): void => {
  c.save();
  c.globalCompositeOperation = 'lighter';
  bandFill(c, [cx - r, cy - r, cx + r, cy + r], color, [0.3, 0.21, 0.14, 0.09, 0.05, 0.025],
    (x, y) => Math.hypot(x - cx, (y - cy) * 1.25) / r);
  c.restore();
};

/** 하늘로 솟는 빛기둥. 가운데 흰 심이 있어야 색 띠가 아니라 빛으로 읽힌다(outpostLayer와 같은 이유). */
export const paintBeam = (c: Ctx, cx: number, baseY: number, halfW: number, color: string): void => {
  c.save();
  c.globalCompositeOperation = 'lighter';
  bandFill(c, [cx - halfW, 0, cx + halfW + 1, baseY], color, [0.85, 0.6, 0.4, 0.25, 0.14, 0.07],
    (x, y) => Math.abs(x - cx) / (halfW * (0.55 + 0.45 * (y / baseY))));
  c.fillStyle = withAlpha('#ffffff', 0.85);
  c.fillRect(cx - 1, 0, 3, baseY);
  c.restore();
};

export const tile = (def: TileDef, v: number, up: number): Grid => upscale(tileTexture(def, v), up);

/** 3/4 시점 벽 앞면(tileLayer.paintWallEdges와 같은 문법): 어두운 면 + 세로 결 + 윗모서리 빛. */
export const paintFace = (c: Ctx, x: number, y: number, w: number, h: number, color: string): void => {
  c.fillStyle = darken(color, 0.5);
  c.fillRect(x, y, w, h);
  c.fillStyle = darken(color, 0.64);
  for (let i = 2; i < w; i += 5) c.fillRect(x + i, y + 2, 1, h - 2);
  c.fillStyle = lighten(color, 0.2);
  c.fillRect(x, y, w, 1);
};

/**
 * 먼 땅: 흙·암반·광맥 칸 들판에 땅굴(바닥)이 고지 쪽으로 파여 있다.
 * 땅굴 남쪽 벽의 앞면이 보여야 "파인 것"으로 읽힌다 — 평면이면 색칠로 보인다.
 */
export const paintField = (c: Ctx, w: number, top: number, h: number, hillX: number, seed: number): void => {
  const r = rng(seed);
  const cols = Math.ceil(w / TILE_ART) + 1;
  const rows = Math.ceil((h - top) / TILE_ART) + 1;
  const ox = Math.round(hillX - Math.floor(cols / 2) * TILE_ART - TILE_ART / 2);
  const open = new Set<string>();
  // 바깥에서 고지로 모이는 땅굴 몇 줄. 계단식으로 꺾어 사람이 판 것처럼.
  for (let k = 0; k < 4; k++) {
    let tx = k < 2 ? 0 : cols - 1;
    let ty = Math.floor(r() * rows);
    const gx = Math.floor(cols / 2);
    while (tx !== gx) {
      open.add(`${tx},${ty}`);
      if (r() < 0.7) tx += Math.sign(gx - tx);
      else ty = Math.max(0, Math.min(rows - 1, ty + (ty > 1 ? -1 : 1)));
    }
  }
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const x = ox + tx * TILE_ART;
      const y = top + ty * TILE_ART;
      const roll = hash(tx * 31 + ty, seed) % 100;
      const def = open.has(`${tx},${ty}`) ? FLOOR : roll < 12 ? ORE : roll < 24 ? STONE : DIRT;
      blit(c, tile(def, roll % 4, 0), x, y);
      if (def !== FLOOR && open.has(`${tx},${ty + 1}`)) paintFace(c, x, y + TILE_ART - 5, TILE_ART, 5, def.color);
    }
  }
};

/** 먼 것일수록 어둡게. 앞의 주인공과 고지 빛이 튀어나오게 하는 공기층. */
export const paintFog = (c: Ctx, w: number, y0: number, y1: number, alpha: number): void => {
  c.fillStyle = withAlpha('#0b0816', alpha);
  c.fillRect(0, y0, w, y1 - y0);
};

const propGrid = (art: PropArt, color: string, up: number): { grid: Grid; grip: [number, number] } => {
  const k = 2 ** up;
  return {
    grid: upscale(outline(fromRows(art.rows, propPalette(color)), PROP_OUTLINE), up),
    grip: [(art.grip[0] + 1) * k, (art.grip[1] + 1) * k],
  };
};

/**
 * 고지 단상: 고지 칸(에너지 결, 게임과 같은 1배 칸) 윗면 + 돌 앞면, 아랫단을 한 겹 더 넓게 깔아 "언덕"으로.
 * (x, y)는 윗면 아래 가장자리 가운데. 비콘은 후광을 깐 다음 paintBeacon이 따로 세운다 —
 * 후광 아래 깔리면 수정이 하얗게 타서 모양이 사라졌다.
 */
export const paintHillBase = (c: Ctx, x: number, y: number, up: number): void => {
  const half = TILE_ART * 4;
  const top = TILE_ART * 2;
  const depth = 4 * 2 ** up;
  paintFace(c, x - half - 16, y + depth - 4, half * 2 + 32, depth + 4, DIRT.color);
  for (let i = -half; i < half; i += TILE_ART) {
    for (let j = 0; j < top; j += TILE_ART) blit(c, tile(HILL, (i / TILE_ART + j) & 3, 0), x + i, y - top + j);
  }
  paintFace(c, x - half, y, half * 2, depth, STONE.color);
  c.fillStyle = lighten(HILL.color, 0.5);
  c.fillRect(x - half, y - top, half * 2, 1);
};

/** 게임의 고지 비콘·깃발(주인 색). 반환값은 수정의 중심 — 빛기둥이 거기서 솟는다. */
export const paintBeacon = (c: Ctx, x: number, y: number, up: number, owner: string): { crystalY: number } => {
  const k = 2 ** up;
  const base = y - TILE_ART;
  const tower = propGrid(OUTPOST_TOWER, owner, up);
  blit(c, tower.grid, x - tower.grip[0], base - tower.grip[1]);
  const flag = propGrid(FLAG_FRAMES[1], owner, up);
  // 게임과 같은 자리(outpostLayer: cx + 18 월드px = 9칸).
  blit(c, flag.grid, x + 9 * k - flag.grip[0], base - flag.grip[1]);
  return { crystalY: base - tower.grip[1] + 5 * k };
};

/** 고지 둘레로 떠오르는 불티(outpostLayer.drawSparks의 정지 화면). */
export const paintSparks = (c: Ctx, cx: number, cy: number, r: number, color: string, n: number, seed: number): void => {
  const rnd = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const d = r * (0.2 + rnd() * 0.8);
    const x = Math.round(cx + Math.cos(a) * d);
    const y = Math.round(cy + Math.sin(a) * d * 0.6 - rnd() * r * 0.8);
    c.fillStyle = i % 3 === 0 ? '#ffffff' : lighten(color, 0.5);
    c.globalAlpha = 0.5 + rnd() * 0.5;
    const s = i % 5 === 0 ? 2 : 1;
    c.fillRect(x, y, s, s);
  }
  c.globalAlpha = 1;
};

/**
 * 앞 땅(가장 가까운 겹): 크게 키운 흙·광맥 칸 + 앞면. 금 간 칸이 섞여 "파는 중"이 읽힌다.
 * 윗선은 칸마다 높이를 어긋내 바위 덩어리처럼 울퉁불퉁하게.
 */
export const paintGround = (c: Ctx, w: number, top: number, h: number, up: number, seed: number): void => {
  const s = TILE_ART * 2 ** up;
  const face = Math.round(s * 0.3);
  for (let i = 0, x = -Math.round(s / 3); x < w; i++, x += s) {
    const lift = (hash(i, seed) % 3) * Math.round(s / 6);
    const y = top - lift;
    const def = hash(i, seed + 1) % 4 === 0 ? ORE : DIRT;
    for (let yy = y; yy < h; yy += s) blit(c, tile(def, (i + yy) & 3, up), x, yy);
    paintFace(c, x, y + s - face, s, h - (y + s - face), def.color);
    c.fillStyle = lighten(def.color, 0.3);
    c.fillRect(x, y, s, 1);
    if (hash(i, seed + 2) % 4 === 0) {
      const stage = 1 + (hash(i, seed + 3) % 3);
      blit(c, upscale(fromRows(CRACKS[stage - 1], { x: darken(def.color, 0.62) }), up), x, y, 0.9);
    }
  }
};

/** 땅굴 입구: 앞 땅에 뚫린 어두운 구멍과 밝은 테. 주인공이 여기서 튀어나온다. */
export const paintHole = (c: Ctx, cx: number, cy: number, rx: number, ry: number): void => {
  const d = (x: number, y: number): number => Math.hypot((x - cx) / rx, (y - cy) / ry);
  bandFill(c, [cx - rx - 1, cy - ry - 1, cx + rx + 2, cy + ry + 2], darken(DIRT.color, 0.55), [1], d);
  bandFill(c, [cx - rx, cy - ry, cx + rx, cy + ry], '#05030a', [1, 1, 1, 0.85], (x, y) => d(x, y) * 1.18);
};

const CHUNK = ['.Hc.', 'HCCc', 'CCcc', '.cc.'];
const PEBBLE = ['Hc', 'cc'];

/** 흙 파편·광석 알갱이가 튀는 순간. 게임의 굴착 파편과 같은 흙 색이다. */
export const paintDebris = (
  c: Ctx, cx: number, cy: number, spread: number, n: number, up: number, seed: number,
): void => {
  const rnd = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (rnd() - 0.5) * 2.4;
    const d = spread * (0.3 + rnd() * 0.7);
    const kind = i % 7;
    const color = kind === 0 ? ORE.color : kind === 1 ? SHARD.color : i % 2 ? DIRT.color : lighten(DIRT.color, 0.15);
    const art = kind < 2 ? CHUNK : i % 3 === 0 ? CHUNK : PEBBLE;
    const g = upscale(outline(fromRows(art, propPalette(color)), PROP_OUTLINE), i % 4 === 0 ? up : Math.max(0, up - 1));
    blit(c, g, cx + Math.cos(a) * d - g.w / 2, cy + Math.sin(a) * d * 0.8 - g.h / 2);
  }
};

/** 가장자리를 어둡게 눌러 시선을 가운데(고지)로 모은다. */
export const paintVignette = (c: Ctx, w: number, h: number): void => {
  const cx = w / 2;
  const cy = h * 0.5;
  bandFill(c, [0, 0, w, h], '#05030a', [0, 0, 0, 0, 0.12, 0.24, 0.38],
    (x, y) => Math.hypot((x - cx) / (w * 0.62), (y - cy) / (h * 0.7)) / 1.15);
};

/** 발밑 그림자. 뛰어오른 사람은 그림자가 발에서 떨어져 있어야 떠 보인다. */
export const paintShadow = (c: Ctx, cx: number, cy: number, rx: number): void => {
  const ry = Math.max(2, Math.round(rx * 0.3));
  bandFill(c, [cx - rx, cy - ry, cx + rx + 1, cy + ry + 1], '#000000', [0.5, 0.35],
    (x, y) => Math.hypot((x - cx) / rx, (y - cy) / ry));
};
