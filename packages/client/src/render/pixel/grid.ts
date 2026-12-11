/**
 * 도트 그림의 원자 — 색 격자.
 *
 * 그림은 "팔레트 문자 한 칸 = 아트 픽셀 하나"인 문자열 배열로 적는다. 그림 파일이
 * 없으니 용량도 저작권도 없고, 색은 팔레트에서 오므로 팀색을 갈아 끼우는 것이
 * 문자 하나를 다른 색에 묶는 일로 끝난다(팔레트 스왑).
 *
 * 이 파일은 DOM을 모른다. 격자를 만들고 합치고 외곽선을 두르는 데까지만 한다.
 * 캔버스로 굽는 것은 spriteCache가 한다 — 그래서 여기 있는 건 전부 노드에서 테스트된다.
 */

/** 투명. 어느 팔레트에도 이 문자는 색으로 묶지 않는다. */
export const CLEAR = '.';

/** 문자 → 색. 색은 `#rrggbb`. */
export type Palette = Readonly<Record<string, string>>;

export interface Grid {
  readonly w: number;
  readonly h: number;
  /** 행 우선. null은 투명. */
  readonly px: readonly (string | null)[];
}

/**
 * 문자 그림 → 색 격자.
 * 모르는 문자는 조용히 투명으로 넘기지 않고 던진다 — 오타 하나로 눈에 구멍이 뚫린
 * 캐릭터가 출시되는 것보다 개발 중에 터지는 편이 낫다.
 */
export const fromRows = (rows: readonly string[], pal: Palette): Grid => {
  const h = rows.length;
  const w = h === 0 ? 0 : rows[0].length;
  const px: (string | null)[] = [];
  for (const row of rows) {
    if (row.length !== w) throw new Error(`Pixel row width mismatch: "${row}" (${row.length} ≠ ${w})`);
    for (const ch of row) {
      if (ch === CLEAR) {
        px.push(null);
        continue;
      }
      const c = pal[ch];
      if (c === undefined) throw new Error(`Character not in palette: "${ch}"`);
      px.push(c);
    }
  }
  return { w, h, px };
};

export const empty = (w: number, h: number): Grid => ({ w, h, px: new Array<string | null>(w * h).fill(null) });

export const at = (g: Grid, x: number, y: number): string | null =>
  x < 0 || y < 0 || x >= g.w || y >= g.h ? null : g.px[y * g.w + x];

/** 여러 조각을 한 장에. 뒤에 오는 조각이 위에 그려진다. 범위 밖은 잘린다. */
export const compose = (
  w: number,
  h: number,
  parts: ReadonlyArray<{ grid: Grid; x: number; y: number }>,
): Grid => {
  const px = new Array<string | null>(w * h).fill(null);
  for (const { grid, x, y } of parts) {
    for (let gy = 0; gy < grid.h; gy++) {
      for (let gx = 0; gx < grid.w; gx++) {
        const c = grid.px[gy * grid.w + gx];
        const tx = x + gx;
        const ty = y + gy;
        if (c === null || tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
        px[ty * w + tx] = c;
      }
    }
  }
  return { w, h, px };
};

/**
 * 바깥 테두리 한 칸. 격자가 사방으로 1씩 커진다.
 *
 * 외곽선을 그림마다 손으로 적지 않는 이유: 다리가 움직이면 테두리도 따라 바뀌어야
 * 하는데, 프레임마다 적어 두면 반드시 어긋난다. 합친 뒤에 한 번 두르면 실루엣이
 * 언제나 닫혀 있다. 대각선 이웃은 보지 않는다 — 보면 테두리가 뭉툭해져 귀여움이 준다.
 */
export const outline = (g: Grid, color: string): Grid => {
  const w = g.w + 2;
  const h = g.h + 2;
  const px = new Array<string | null>(w * h).fill(null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const self = at(g, x - 1, y - 1);
      if (self !== null) {
        px[y * w + x] = self;
        continue;
      }
      const touch =
        at(g, x - 2, y - 1) !== null || at(g, x, y - 1) !== null ||
        at(g, x - 1, y - 2) !== null || at(g, x - 1, y) !== null;
      if (touch) px[y * w + x] = color;
    }
  }
  return { w, h, px };
};

/** 불투명한 칸을 전부 한 색으로. 피격 번쩍임처럼 "모양만 남기는" 데 쓴다. */
export const silhouette = (g: Grid, color: string): Grid => ({
  w: g.w,
  h: g.h,
  px: g.px.map((c) => (c === null ? null : color)),
});
