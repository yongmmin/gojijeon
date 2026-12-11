/**
 * 커버용 격자 변형(순수). 게임 도트를 키 아트 크기로 키우고 기울이는 일만 한다.
 *
 * 왜 Scale2x(EPX)인가: 커버 주인공은 화면 높이의 30~40%여야 하는데 게임 캐릭터는
 * 23칸이다. 그대로 4배 늘리면 칸 하나가 4×4 덩어리라 "깨진 그림"으로 반려된다.
 * Scale2x는 대각선 계단을 한 칸 더 잘게 채워 넣어, 같은 출력 크기에서 아트 1칸이
 * 다시 작아진다 — 배경 타일과 캐릭터가 같은 점 크기로 그려진다.
 * 버린 안: 출력 1칸을 16px로 키우기 — 선명하지만 포털 규격(작은 점)과 장면의 점 크기가 갈린다.
 */
import type { Grid } from '../../render/pixel/grid.js';

const px = (g: Grid, x: number, y: number): string | null =>
  x < 0 || y < 0 || x >= g.w || y >= g.h ? null : g.px[y * g.w + x];

/**
 * EPX/Scale2x 한 번. 투명(null)도 하나의 색으로 비교한다 — 그래야 외곽선이 계단 없이 둥글어진다.
 *
 * `ink`: 이 색과 다른 불투명 색 사이의 모서리는 다듬지 않는다. 캐릭터는 눈·입이 외곽선과
 * 같은 먹색이라, 그대로 두면 대각선으로 이웃한 입과 눈이 이어져 눈에 꼬리가 달렸다.
 * 먹색 경계를 얼리면 바깥 실루엣(먹색↔투명)만 둥글어지고 얼굴은 게임 그대로 남는다.
 */
export const scale2x = (g: Grid, ink?: string): Grid => {
  const w = g.w * 2;
  const out = new Array<string | null>(w * g.h * 2).fill(null);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const p = px(g, x, y);
      const a = px(g, x, y - 1);
      const b = px(g, x + 1, y);
      const c = px(g, x - 1, y);
      const d = px(g, x, y + 1);
      const o = y * 2 * w + x * 2;
      const may = (q: string | null): boolean =>
        ink === undefined || p === null || q === null || (p !== ink && q !== ink);
      out[o] = c === a && c !== d && a !== b && may(a) ? a : p;
      out[o + 1] = a === b && a !== c && b !== d && may(b) ? b : p;
      out[o + w] = d === c && d !== b && c !== a && may(c) ? c : p;
      out[o + w + 1] = b === d && b !== a && d !== c && may(d) ? d : p;
    }
  }
  return { w, h: g.h * 2, px: out };
};

/** 2의 거듭제곱 배. times=2면 4배. */
export const upscale = (g: Grid, times: number, ink?: string): Grid => {
  let r = g;
  for (let i = 0; i < times; i++) r = scale2x(r, ink);
  return r;
};

/** 그냥 칸 복제(최근접). 제목 글꼴처럼 각진 게 맞는 것에 쓴다. */
export const blocky = (g: Grid, k: number): Grid => {
  const w = g.w * k;
  const out = new Array<string | null>(w * g.h * k);
  for (let y = 0; y < g.h * k; y++) {
    for (let x = 0; x < w; x++) out[y * w + x] = g.px[Math.floor(y / k) * g.w + Math.floor(x / k)];
  }
  return { w, h: g.h * k, px: out };
};

/**
 * 기준점을 중심으로 돌린다(최근접 역사상). 결과 격자와 그 안의 새 기준점을 돌려준다.
 * Scale2x로 키운 뒤에 돌려야 계단이 덜 튄다(RotSprite의 앞 절반). 캔버스 rotate는
 * 가장자리에 반투명 칸을 만들어 도트가 흐려진다 — 그래서 격자에서 직접 돌린다.
 */
export const rotate = (
  g: Grid,
  angle: number,
  pivot: readonly [number, number],
): { grid: Grid; pivot: [number, number] } => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [cx, cy] of [[0, 0], [g.w, 0], [0, g.h], [g.w, g.h]]) {
    const dx = cx - pivot[0];
    const dy = cy - pivot[1];
    xs.push(dx * cos - dy * sin);
    ys.push(dx * sin + dy * cos);
  }
  // cos(π/2)가 0이 아니라 6e-17이라, 여유 없이 올림하면 90° 회전에도 빈 줄이 한 줄 붙는다.
  const EPS = 1e-9;
  const minX = Math.floor(Math.min(...xs) + EPS);
  const minY = Math.floor(Math.min(...ys) + EPS);
  const w = Math.ceil(Math.max(...xs) - EPS) - minX;
  const h = Math.ceil(Math.max(...ys) - EPS) - minY;
  const out = new Array<string | null>(w * h).fill(null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const rx = x + minX + 0.5;
      const ry = y + minY + 0.5;
      const sx = Math.floor(rx * cos + ry * sin + pivot[0]);
      const sy = Math.floor(-rx * sin + ry * cos + pivot[1]);
      out[y * w + x] = px(g, sx, sy);
    }
  }
  return { grid: { w, h, px: out }, pivot: [-minX, -minY] };
};

export const flipX = (g: Grid): Grid => ({
  w: g.w,
  h: g.h,
  px: g.px.map((_, i) => g.px[Math.floor(i / g.w) * g.w + (g.w - 1 - (i % g.w))]),
});

/** 불투명한 칸 수. 테스트가 "키워도 모양이 남는가"를 본다. */
export const filled = (g: Grid): number => g.px.reduce((n, c) => n + (c === null ? 0 : 1), 0);
