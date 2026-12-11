/**
 * 타일 도트(순수). 타일 하나 = 16×16 아트 픽셀.
 *
 * 그림은 **타일 레지스트리 속성(color·texture·solid)만** 보고 만든다. 타일 id로 가르지
 * 않으므로 shared에 타일을 새로 넣어도 여기는 그대로다. 모르는 texture는 flat으로 떨어진다.
 *
 * 무늬는 (속성, 변형 번호)로 결정된다. 매 프레임 난수를 쓰면 가만히 있는 벽이
 * 지글거린다. 변형은 몇 장만 구워 두고 칸 인덱스로 골라 쓴다 — 16384칸을 하나씩
 * 그리는 것보다 수백 배 싸고, 넷이면 반복이 눈에 띄지 않는다.
 */
import { darken, lighten, mixHex } from './color.js';
import type { Grid } from './grid.js';

export const TILE_ART = 16;
export const TILE_VARIANTS = 4;

export interface TileLook {
  readonly color: string;
  readonly texture: string;
  readonly solid: boolean;
}

/** 인덱스 하나에서 서로 무관해 보이는 값 여러 개를 뽑는다. */
export const hash = (n: number, salt: number): number =>
  (Math.imul(n + 1, 2654435761) ^ Math.imul(salt + 1, 40503)) >>> 0;

export const variantOf = (idx: number): number => hash(idx, 7) % TILE_VARIANTS;

type Painter = (px: string[], look: TileLook, v: number) => void;

const put = (px: string[], x: number, y: number, c: string): void => {
  if (x >= 0 && y >= 0 && x < TILE_ART && y < TILE_ART) px[y * TILE_ART + x] = c;
};

/** 바닥: 거의 평평한 어둠에 잔돌 몇 개. 진하면 벽과 헷갈린다. */
const floor: Painter = (px, look, v) => {
  const speck = lighten(look.color, 0.07);
  const pit = darken(look.color, 0.3);
  for (let i = 0; i < 7; i++) {
    const x = hash(v, i) % TILE_ART;
    const y = hash(v, i + 20) % TILE_ART;
    put(px, x, y, i % 3 === 0 ? pit : speck);
  }
};

/** 흙: 둥근 덩이(밝은 윗면 + 어두운 아랫면). 부술 수 있게 생겨야 한다. */
const dirt: Painter = (px, look, v) => {
  const hi = lighten(look.color, 0.16);
  const lo = darken(look.color, 0.28);
  for (let i = 0; i < TILE_ART * TILE_ART; i++) {
    const n = hash(v * 977 + i, 3) % 100;
    if (n < 6) px[i] = lo;
    else if (n < 10) px[i] = mixHex(look.color, hi, 0.5);
  }
  for (let k = 0; k < 4; k++) {
    const x = 1 + (hash(v, k + 40) % 13);
    const y = 1 + (hash(v, k + 50) % 13);
    put(px, x, y, hi);
    put(px, x + 1, y, hi);
    put(px, x, y + 1, look.color);
    put(px, x + 1, y + 1, lo);
    put(px, x, y + 2, lo);
  }
};

/**
 * 암반: 각진 판석. 윗변·왼변 밝게, 아랫변·오른변 어둡게.
 * 흙의 둥근 덩이와 정반대의 직선이어야 "여기는 못 판다"가 색 없이도 남는다.
 */
const stone: Painter = (px, look, v) => {
  const hi = lighten(look.color, 0.22);
  const lo = darken(look.color, 0.35);
  // 판석 경계는 변형마다 어긋낸다. 같은 위치면 격자 무늬가 맵 전체에 깔린다.
  const cut = 5 + (v % 3) * 2;
  for (let x = 0; x < TILE_ART; x++) {
    put(px, x, 0, hi);
    put(px, x, cut, lo);
    put(px, x, cut + 1, hi);
    put(px, x, TILE_ART - 1, lo);
  }
  const split = 4 + (hash(v, 1) % 8);
  for (let y = 1; y < cut; y++) put(px, split, y, lo);
  const split2 = 3 + (hash(v, 2) % 10);
  for (let y = cut + 2; y < TILE_ART - 1; y++) put(px, split2, y, lo);
};

/** 광맥: 어두운 바위 속에 박힌 밝은 알갱이. 팔 값어치가 있다는 표시라 밝게. */
const ore: Painter = (px, look, v) => {
  const rock = darken(look.color, 0.55);
  const rockHi = darken(look.color, 0.4);
  const gem = look.color;
  const gemHi = lighten(look.color, 0.45);
  const gemLo = darken(look.color, 0.2);
  for (let i = 0; i < px.length; i++) px[i] = hash(v * 31 + i, 9) % 7 === 0 ? rockHi : rock;
  for (let k = 0; k < 4; k++) {
    const x = 2 + (hash(v, k + 60) % 11);
    const y = 2 + (hash(v, k + 70) % 11);
    put(px, x, y, gemHi);
    put(px, x + 1, y, gem);
    put(px, x, y + 1, gem);
    put(px, x + 1, y + 1, gemLo);
    if (k % 2 === 0) put(px, x + 2, y + 1, gem);
  }
};

/** 빛나는 것: 사선 결정면. 정지한 빛만 굽고, 숨은 tileLayer가 매 프레임 덧칠한다. */
const energy: Painter = (px, look) => {
  const hi = lighten(look.color, 0.35);
  const lo = darken(look.color, 0.3);
  for (let y = 0; y < TILE_ART; y++) {
    for (let x = 0; x < TILE_ART; x++) {
      const d = (x + y) % 8;
      px[y * TILE_ART + x] = d === 0 ? hi : d === 4 ? lo : look.color;
    }
  }
  for (let x = 0; x < TILE_ART; x++) {
    put(px, x, 0, hi);
    put(px, x, TILE_ART - 1, lo);
  }
};

const PAINTERS: Readonly<Record<string, Painter>> = { dirt, stone, ore, energy };

export const tileTexture = (look: TileLook, variant: number): Grid => {
  const px = new Array<string>(TILE_ART * TILE_ART).fill(mixHex(look.color, look.color, 0));
  // 질감 이름을 모르면 바닥 취급. 단단한 칸이 바닥 무늬면 어색하지만 화면이 비지는 않는다.
  (PAINTERS[look.texture] ?? floor)(px, look, variant);
  return { w: TILE_ART, h: TILE_ART, px };
};

// ── 오토타일 ──────────────────────────────────────────────────────────────────

/** 이웃이 "트여 있는가"(걸을 수 있는가)의 비트. */
export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

/**
 * 네 이웃 중 트인 쪽. 맵 밖은 막힌 것으로 본다 — 외곽 벽 바깥에 가짜 절벽이 생기지 않게.
 * 대각선은 보지 않는다: 3/4 시점의 벽 앞면·그림자는 상하좌우만으로 충분하고,
 * 47장짜리 블롭 타일셋은 한 사람이 문자로 그리기엔 너무 많다(버린 안).
 */
export const openMask = (open: (dx: number, dy: number) => boolean): number =>
  (open(0, -1) ? N : 0) | (open(1, 0) ? E : 0) | (open(0, 1) ? S : 0) | (open(-1, 0) ? W : 0);

/** 굴착 진행 → 금 간 단계(0 = 멀쩡, 3 = 곧 부서짐). */
export const crackStage = (hp: number, maxHp: number): number => {
  if (maxHp <= 0 || hp >= maxHp) return 0;
  const damage = 1 - Math.max(0, hp) / maxHp;
  return Math.max(1, Math.min(3, Math.ceil(damage * 3)));
};

/**
 * 금 간 모양 세 단계. x = 금. 단계가 오를수록 앞 단계의 금을 그대로 품고 더 뻗는다 —
 * 모양이 갑자기 바뀌면 "다른 칸을 치고 있나?"로 읽힌다.
 */
export const CRACKS: readonly (readonly string[])[] = [
  [
    '................', '................', '................', '................',
    '................', '.......x........', '.......xx.......', '........x.......',
    '.......xx.......', '......x.........', '................', '................',
    '................', '................', '................', '................',
  ],
  [
    '................', '................', '...x............', '....x...........',
    '.....x..........', '.....xxx........', '.......xx.......', '........xx......',
    '.......xx.x.....', '......x....x....', '.....x......x...', '................',
    '................', '................', '................', '................',
  ],
  [
    '..x.............', '...x........x...', '...x.......x....', '....x.....x.....',
    '.....x...xx.....', '.....xxxxx......', 'xx.....xx.......', '..xx....xx......',
    '....xxxxx.x.....', '......x....x....', '.....x......xx..', '....x.........x.',
    '...x..........x.', '..x.............', '................', '................',
  ],
];
