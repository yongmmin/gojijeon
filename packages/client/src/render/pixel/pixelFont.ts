/**
 * 데미지 숫자용 3×5 도트 글꼴(순수).
 *
 * 숫자와 부호만 있다. 데미지·회복·자원 획득이 전부 숫자라 이걸로 충분하고,
 * 한글("막힘", "고지 점령!")은 도트로 그리면 읽히지 않아 시스템 글꼴로 둔다(버린 안).
 */
import { compose, fromRows, outline, type Grid } from './grid.js';

const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  '0': ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'],
  '1': ['.X.', 'XX.', '.X.', '.X.', 'XXX'],
  '2': ['XXX', '..X', 'XXX', 'X..', 'XXX'],
  '3': ['XXX', '..X', '.XX', '..X', 'XXX'],
  '4': ['X.X', 'X.X', 'XXX', '..X', '..X'],
  '5': ['XXX', 'X..', 'XXX', '..X', 'XXX'],
  '6': ['XXX', 'X..', 'XXX', 'X.X', 'XXX'],
  '7': ['XXX', '..X', '.X.', '.X.', '.X.'],
  '8': ['XXX', 'X.X', 'XXX', 'X.X', 'XXX'],
  '9': ['XXX', 'X.X', 'XXX', '..X', 'XXX'],
  '+': ['...', '.X.', 'XXX', '.X.', '...'],
  '-': ['...', '...', 'XXX', '...', '...'],
};

/** 이 글꼴로 쓸 수 있는 문자열인가. 아니면 부르는 쪽이 시스템 글꼴로 떨어진다. */
export const isPixelText = (text: string): boolean => text.length > 0 && [...text].every((ch) => ch in GLYPHS);

/** 글자 사이 한 칸, 바깥에 먹선 한 칸. 아래 행은 살짝 어둡게 해 입체감을 준다. */
export const textGrid = (text: string, color: string, shadow: string, ink: string): Grid => {
  const chars = [...text];
  const w = chars.length * 4 - 1;
  const parts = chars.map((ch, i) => {
    const rows = GLYPHS[ch];
    return { grid: fromRows(rows.map((r, y) => (y === rows.length - 1 ? r.replace(/X/g, 'Y') : r)), { X: color, Y: shadow }), x: i * 4, y: 0 };
  });
  return outline(compose(w, 5, parts), ink);
};
