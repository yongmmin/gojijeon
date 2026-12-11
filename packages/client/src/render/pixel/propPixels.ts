/**
 * 무기·캐릭터가 아닌 도트 그림(순수 데이터): 구급품·자원·건물·코어·투사체.
 *
 * 고유색이 레지스트리에 있는 것(자원·건물·코어 팀색)은 C/c/H 세 단으로 비워 두고
 * 그리는 쪽이 ramp(색)을 넣는다. 그림에 색을 박아 두면 레지스트리와 화면이 갈라진다.
 */
import type { Palette } from './grid.js';
import { ramp } from './color.js';

export const PROP_OUTLINE = '#0b0d12';

/** C/c/H에 고유색 세 단, 나머지는 공통 재질. */
export const propPalette = (color: string): Palette => {
  const r = ramp(color);
  return {
    C: r.base, c: r.dark, H: r.light,
    K: '#f1f5f9', k: '#b6c2d1', R: '#ef4444',
    M: '#cbd5e1', m: '#64748b', W: '#8a5a33', w: '#5a3a20',
    Y: '#fde68a', y: '#f97316', Z: '#ffffff', E: '#1a1423',
  };
};

export interface PropArt {
  readonly rows: readonly string[];
  /** 기준점(외곽선 두르기 전 아트 좌표). 대개 한가운데. */
  readonly grip: readonly [number, number];
}

const centered = (rows: readonly string[]): PropArt => ({ rows, grip: [rows[0].length / 2, rows.length / 2] });

/** 흰 상자 + 붉은 십자 + 손잡이. 무기·광석과 실루엣부터 다르다. */
export const MEDKIT = centered([
  '...mmmm...',
  '...m..m...',
  'KKKKKKKKKK',
  'KKKKRRKKKK',
  'KKKRRRRKKK',
  'KKKRRRRKKK',
  'KKKKRRKKKK',
  'KKKKKKKKKK',
  'kkkkkkkkkk',
]);

export const NUGGET = centered([
  '.Hc..',
  'HCCc.',
  'CCCcc',
  '.ccc.',
]);

export const CRYSTAL = centered([
  '..H..',
  '.HCc.',
  '.HCc.',
  'HCCcc',
  '.Ccc.',
  '..c..',
]);

/** 코어: 2×2칸짜리 팀색 수정 받침. 팀의 심장이라 무엇보다 단단해 보여야 한다. */
export const CORE = centered([
  '...........HH...........',
  '..........HCCc..........',
  '.........HCCCCc.........',
  '........HCCZCCCc........',
  '.......HCCZCCCCCc.......',
  '......HCCCCCCCCCCc......',
  '.....HCCCCCCCCCCCCc.....',
  '......cCCCCCCCCCCc......',
  '.......cCCCCCCCCc.......',
  '........cCCCCCCc........',
  '.........cCCCCc.........',
  '..mmmmmmmmcCCcmmmmmmmm..',
  '.mMMMMMMMMMccMMMMMMMMMm.',
  'mMMmmmmmmmmmmmmmmmmmmMMm',
  'mMmMMMMMMMMMMMMMMMMMMmMm',
  'mMmMmmmmmmmmmmmmmmmmMmMm',
  'mMmMmCCCCCCCCCCCCCCmMmMm',
  'mMmMmCHHHHHHHHHHHHCmMmMm',
  'mMmMmCCCCCCCCCCCCCCmMmMm',
  'mMmMmmmmmmmmmmmmmmmmMmMm',
  'mMmMMMMMMMMMMMMMMMMMMmMm',
  'mMMmmmmmmmmmmmmmmmmmmMMm',
  '.mMMMMMMMMMMMMMMMMMMMMm.',
  '..mmmmmmmmmmmmmmmmmmmm..',
]);

/** 화살. 촉이 팀색(C) — 누가 쏜 것인지 맞기 전에 읽혀야 한다. */
export const ARROW: PropArt = {
  grip: [5, 1.5],
  rows: [
    'Z.......C.',
    'ZZwwwwwwCC',
    'Z.......C.',
  ],
};

/** 포탑 탄. 꼬리 없는 둥근 탄 — 화살과 실루엣부터 다르다. */
export const BOLT = centered([
  '.cc.',
  'cHZc',
  'cZHc',
  '.cc.',
]);

/** 폭탄 몸통(던져진 것). 손에 든 폭탄 그림보다 작고 심지가 없다 — 불꽃은 따로 깜빡인다. */
export const LOBBED = centered([
  '.cCc.',
  'cHCCc',
  'cCCCc',
  '.ccc.',
]);

/**
 * 건물 생김새. 건물 id가 아니라 **레지스트리 속성**으로 고른다(structureLook).
 * 한 칸(16×16)을 꽉 채우는 지형형 그림이다.
 */
export const STRUCTURE_ART = {
  // 쌓은 벽돌. 흙벽(둥근 점)과 결이 달라야 "사람이 세운 것"으로 읽힌다.
  block: [
    'cccccccccccccccc',
    'HHHHHHHcHHHHHHHc',
    'CCCCCCCcCCCCCCCc',
    'CCCCCCCcCCCCCCCc',
    'cccccccccccccccc',
    'HHHcHHHHHHHcHHHH',
    'CCCcCCCCCCCcCCCC',
    'CCCcCCCCCCCcCCCC',
    'cccccccccccccccc',
    'HHHHHHHcHHHHHHHc',
    'CCCCCCCcCCCCCCCc',
    'CCCCCCCcCCCCCCCc',
    'cccccccccccccccc',
    'HHHcHHHHHHHcHHHH',
    'CCCcCCCCCCCcCCCC',
    'cccccccccccccccc',
  ],
  // 널빤지 문 + 쇠 띠 + 손잡이. 벽돌과 결(세로 vs 가로)이 반대다.
  gate: [
    'cccccccccccccccc',
    'cHCcHCcHCcHCcHCc',
    'cHCcHCcHCcHCcHCc',
    'mMMMMMMMMMMMMMMm',
    'cHCcHCcHCcHCcHCc',
    'cHCcHCcHCcHCcHCc',
    'cHCcHCcHCcHCcHCc',
    'cHCcHCcHCcHYYHCc',
    'cHCcHCcHCcHYYHCc',
    'cHCcHCcHCcHCcHCc',
    'cHCcHCcHCcHCcHCc',
    'mMMMMMMMMMMMMMMm',
    'cHCcHCcHCcHCcHCc',
    'cHCcHCcHCcHCcHCc',
    'cHCcHCcHCcHCcHCc',
    'cccccccccccccccc',
  ],
  // 포탑 받침 + 포신(포신은 따로 돌지 않는다 — 조준 방향은 서버가 안 준다).
  turret: [
    '....mmmmmmmm....',
    '..mmMMMMMMMMmm..',
    '.mMMmmmmmmmmMMm.',
    '.mMmcCCCCCCcmMm.',
    'mMmcCHHHHHHCcmMm',
    'mMmCHCCCCCCHCmMm',
    'mMmCHCEEEECHCmMm',
    'mMmCHCEZZECHCmMm',
    'mMmCHCEZZECHCmMm',
    'mMmCHCEEEECHCmMm',
    'mMmCHCCCCCCHCmMm',
    'mMmcCHHHHHHCcmMm',
    '.mMmcCCCCCCcmMm.',
    '.mMMmmmmmmmmMMm.',
    '..mmMMMMMMMMmm..',
    '....mmmmmmmm....',
  ],
  // 장작 받침. 불꽃은 시간이 들어가므로 structureLayer가 매 프레임 따로 그린다.
  fire: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '..m..........m..',
    '.mWWwwWWwwWWWWm.',
    '..wWWWwwwWWWWw..',
    '.WWwwWWWWwwWWww.',
    '..mmmmmmmmmmmm..',
    '................',
  ],
} as const;

export type StructureLook = keyof typeof STRUCTURE_ART;

/**
 * 건물 정의 → 생김새. 레지스트리 속성으로만 가른다(CLAUDE.md 1번 규칙):
 * 쏘면 포탑, 고치면 화톳불, 아군이 지나가면 문, 나머지는 벽.
 * 새 건물은 속성에 맞는 모양을 자동으로 얻는다.
 */
export const structureLook = (def: {
  readonly turret: unknown;
  readonly heal: unknown;
  readonly friendlyPassable: boolean;
}): StructureLook =>
  def.turret ? 'turret' : def.heal ? 'fire' : def.friendlyPassable ? 'gate' : 'block';

/**
 * 고지 비콘: 왕관 모양 받침 위에 뜬 수정. 수정(C)과 받침의 띠(C)가 주인 색 — 누구 것인지가 멀리서 읽힌다.
 * 기준점은 받침 바닥 가운데(고지 칸 중심에 선다).
 *
 * 버린 안: 삼각 돌 받침 위의 마름모 수정 — 수정 아래 꼭짓점과 받침 꼭짓점이 마주 보아
 * 커버 크기로 키우자 모래시계로 읽혔다. 받침을 U자 왕관으로 벌려 수정이 "떠 있게" 했다.
 * 왕관 가지는 수정에서 두 칸 넘게 떨어뜨린다 — 붙으면 외곽선이 틈을 메워 수정 둘레가 검게 뭉친다.
 */
export const OUTPOST_TOWER: PropArt = {
  grip: [7.5, 19],
  rows: [
    '.......H.......',
    '......HCc......',
    '.....HCCCc.....',
    '.....HZCCc.....',
    '....HZCCCCc....',
    '....HCCCCCc....',
    '.....CCCCc.....',
    '.....cCCCc.....',
    '......cCc......',
    '.......c.......',
    '.M...........M.',
    '.MM.........MM.',
    '.mMM.......MMm.',
    '..mMMMmmmMMMm..',
    '...mMMCCCMMm...',
    '...mMMMMMMMm...',
    '..mMMMMMMMMMm..',
    '.mMMMMMMMMMMMm.',
    'mmmmmmmmmmmmmmm',
  ],
};

/**
 * 고지 깃발 세 장(펄럭임). 금 구슬 꼭지 + 쇠 깃대 + 밑동, 팀색 제비꼬리 깃발에 흰 마름모 문장.
 * 문장이 흰색인 이유: 금색 팀 깃발에 금 문장을 달면 사라진다. 흰색은 여덟 팀색 모두 위에서 보인다.
 * 접힌 면은 기울기에서 정했다: 아래로 꺾이는 칸은 그늘(c), 다시 오르는 칸은 빛(H).
 * 세 장의 물결 꼭대기가 오른쪽으로 흘러가야 바람에 날리는 것으로 보인다.
 * 기준점은 깃대 밑동. 버린 안: 7×12 직사각 깃발 — 작고 납작해 "노란 유령"으로 보였다.
 */
export const FLAG_FRAMES: readonly PropArt[] = [
  {
    grip: [2, 22],
    rows: [
      '.YY.............',
      'YZYy............',
      'yYYy............',
      '.yy.............',
      '.MmHHHc....HHHHH',
      '.MmCCCcHHHHHCCCC',
      '.MmCCCcCCCCHCCCC',
      '.MmCCCcCZCCHCCC.',
      '.MmCCCcZZZCHCC..',
      '.MmCCCcCZCCHCCC.',
      '.MmCCCcCCCCHCCCC',
      '.MmCCCcCCCCHCCCC',
      '.MmccccCCCCccccc',
      '.Mm....cccc.....',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      'mMMm............',
    ],
  },
  {
    grip: [2, 22],
    rows: [
      '.YY.............',
      'YZYy............',
      'yYYy............',
      '.yy.............',
      '.MmHHc...HHc....',
      '.MmCCcHHHHCcHHHH',
      '.MmCCcCCCHCcCCCC',
      '.MmCCcCCZHCcCCCC',
      '.MmCCcCZZZCcCCC.',
      '.MmCCcCCZHCcCC..',
      '.MmCCcCCCHCcCCC.',
      '.MmCCcCCCHCcCCCC',
      '.MmcccCCCcccCCCC',
      '.Mm...ccc...cccc',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      'mMMm............',
    ],
  },
  {
    grip: [2, 22],
    rows: [
      '.YY.............',
      'YZYy............',
      'yYYy............',
      '.yy.............',
      '.MmHc..HHc...HHH',
      '.MmCcHHHCcHHHHCC',
      '.MmCcCCHCcCCCHCC',
      '.MmCcCCHZcCCCHC.',
      '.MmCcCCZZZCCCH..',
      '.MmCcCCHZcCCCHC.',
      '.MmCcCCHCcCCCHCC',
      '.MmCcCCHCcCCCHCC',
      '.MmccCCcccCCCccc',
      '.Mm..cc...ccc...',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      '.Mm.............',
      'mMMm............',
    ],
  },
];

/** 내 머리 위 표식. 아래를 가리키는 도트 화살촉, 기준점은 뾰족한 끝. */
export const MARKER: PropArt = {
  grip: [3.5, 5],
  rows: [
    'HHHHHHH',
    'CCCCCCC',
    '.CCCCC.',
    '..CCC..',
    '...C...',
  ],
};

/** 불꽃 세 프레임. 시간으로 고른다(structureLayer). */
export const FLAME_FRAMES: readonly (readonly string[])[] = [
  ['...y....', '..yYy...', '..yYYy..', '.yYZYy..', '.yYZZYy.', '..yYYy..'],
  ['....y...', '...yYy..', '..yYYy..', '..yYZYy.', '.yYZZYy.', '..yYYy..'],
  ['...y.y..', '..yYyYy.', '..yYYYy.', '.yYZZYy.', '.yYZZYy.', '..yYYy..'],
];
