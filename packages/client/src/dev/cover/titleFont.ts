/**
 * 커버 제목 "HOLD THE HILL"용 굵은 도트 글꼴(순수).
 *
 * 게임의 pixelFont(3×5)는 데미지 숫자용이라 가늘다. 200px 썸네일에서 제목이 읽히려면
 * 획이 두 칸이어야 하고, 필요한 글자는 H O L D T E I 일곱 개뿐이라 직접 그린다.
 * 꾸밈 순서(아래→위): 그림자 → 바깥 먹선 → 안쪽 테 → 돌출(입체) → 금빛 몸통.
 * 버린 안: 시스템 글꼴을 캔버스에 쓰기 — 도트 장면 위에서 혼자 매끈해 겉돈다.
 */
import { compose, fromRows, outline, type Grid } from '../../render/pixel/grid.js';
import { blocky } from './gridOps.js';

const GLYPH_H = 8;
const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  H: ['XX..XX', 'XX..XX', 'XX..XX', 'XXXXXX', 'XXXXXX', 'XX..XX', 'XX..XX', 'XX..XX'],
  O: ['.XXXX.', 'XXXXXX', 'XX..XX', 'XX..XX', 'XX..XX', 'XX..XX', 'XXXXXX', '.XXXX.'],
  L: ['XX....', 'XX....', 'XX....', 'XX....', 'XX....', 'XX....', 'XXXXXX', 'XXXXXX'],
  D: ['XXXXX.', 'XXXXXX', 'XX..XX', 'XX..XX', 'XX..XX', 'XX..XX', 'XXXXXX', 'XXXXX.'],
  T: ['XXXXXX', 'XXXXXX', '..XX..', '..XX..', '..XX..', '..XX..', '..XX..', '..XX..'],
  E: ['XXXXXX', 'XXXXXX', 'XX....', 'XXXXX.', 'XXXXX.', 'XX....', 'XXXXXX', 'XXXXXX'],
  I: ['XX', 'XX', 'XX', 'XX', 'XX', 'XX', 'XX', 'XX'],
  ' ': ['..', '..', '..', '..', '..', '..', '..', '..'],
};

/** 금빛 몸통: 위가 밝고 아래로 갈수록 짙다. 고지의 빛과 같은 색 계열이라 장면과 묶인다. */
const FACE = ['#fffbeb', '#fef3c7', '#fde68a', '#fcd34d', '#fbbf24', '#f59e0b'];
const EXTRUDE = '#b45309';
const RIM = '#7c2d12';
const INK = '#1a1423';
const SHADOW = '#07050c';

/** 한 줄을 칸 격자로(1칸 = 글꼴 1칸). 글자 사이 한 칸. */
const lineCells = (text: string): Grid => {
  const glyphs = [...text].map((ch) => {
    const g = GLYPHS[ch];
    if (!g) throw new Error(`제목 글꼴에 없는 글자: "${ch}"`);
    return g;
  });
  const w = glyphs.reduce((s, g) => s + g[0].length + 1, -1);
  let x = 0;
  const parts = glyphs.map((g) => {
    const part = { grid: fromRows(g, { X: '#ffffff' }), x, y: 0 };
    x += g[0].length + 1;
    return part;
  });
  return compose(w, GLYPH_H, parts);
};

/** 몸통에 세로 띠 색을 입힌다. 띠 경계는 칸 경계와 어긋나도 된다 — 아트 1칸 단위라 계단은 또렷하다. */
const paintFace = (g: Grid): Grid => ({
  w: g.w,
  h: g.h,
  px: g.px.map((c, i) => (c === null ? null : FACE[Math.min(FACE.length - 1, Math.floor((Math.floor(i / g.w) / g.h) * FACE.length))])),
});

const recolor = (g: Grid, color: string): Grid => ({ w: g.w, h: g.h, px: g.px.map((c) => (c === null ? null : color)) });

/**
 * 제목 격자. 줄마다 가운데 맞춤. `cell` = 글꼴 1칸이 아트 몇 칸인가.
 * 입체 돌출 깊이와 테 두께는 cell에 비례시킨다 — 작은 커버에서 장식이 글자를 먹지 않게.
 */
export const titleGrid = (lines: readonly string[], cell: number, gap = cell * 2): Grid => {
  const depth = Math.max(2, Math.round(cell * 0.6));
  const rows = lines.map((l) => blocky(lineCells(l), cell));
  const w = Math.max(...rows.map((r) => r.w));
  const h = rows.reduce((s, r) => s + r.h, 0) + gap * (rows.length - 1);
  let y = 0;
  const placed = rows.map((r) => {
    const p = { grid: r, x: Math.floor((w - r.w) / 2), y };
    y += r.h + gap;
    return p;
  });
  const face = compose(w, h + depth, placed.map((p) => ({ ...p, grid: paintFace(p.grid) })));
  const solid = compose(w, h + depth, placed);
  // 아래로 밀어 쌓은 돌출 + 앞면. 돌출이 있어야 납작한 글씨가 아니라 "간판"으로 보인다.
  const extrude = compose(w, h + depth, [
    ...Array.from({ length: depth }, (_, i) => ({ grid: recolor(solid, EXTRUDE), x: 0, y: depth - i })),
    { grid: face, x: 0, y: 0 },
  ]);
  const rimmed = outline(extrude, RIM);
  const inked = outline(outline(rimmed, INK), INK);
  const sh = depth + 1;
  return compose(inked.w + sh, inked.h + sh, [
    { grid: recolor(inked, SHADOW), x: sh, y: sh },
    { grid: inked, x: 0, y: 0 },
  ]);
};
