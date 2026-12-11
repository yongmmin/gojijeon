/**
 * 도트용 색 계산. 순수 함수만 — 노드 테스트에서 그대로 돈다.
 *
 * colors.ts의 shade()는 `rgb(...)` 문자열을 돌려준다. 도트 팔레트는 색을
 * 다시 섞고 비교해야 하므로 언제나 `#rrggbb`로 닫혀 있어야 한다. 그래서 따로 둔다.
 */

const parse = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const hex2 = (v: number): string =>
  Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');

const toHex = (r: number, g: number, b: number): string => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

/** a→b로 t만큼. 곱하기(shade)와 달리 밝은 색을 더 밝게 해도 255에서 뭉개지지 않는다. */
export const mixHex = (a: string, b: string, t: number): string => {
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
};

export const darken = (hex: string, t: number): string => mixHex(hex, '#0b0d12', t);
export const lighten = (hex: string, t: number): string => mixHex(hex, '#ffffff', t);

/**
 * 한 색에서 도트 세 단(어둠·바탕·빛)을 뽑는다.
 * 어둠 쪽을 검정이 아니라 남색으로 섞어야 흙·돌 위에서 그림자가 탁해지지 않는다.
 */
export const ramp = (hex: string): { base: string; dark: string; light: string } => ({
  base: mixHex(hex, hex, 0),
  dark: darken(hex, 0.38),
  light: lighten(hex, 0.38),
});

/** 0..1 밝기. 같은 팔레트 안에서 "어두운 쪽"이 정말 어두운지 테스트가 확인한다. */
export const luma = (hex: string): number => {
  const [r, g, b] = parse(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};
