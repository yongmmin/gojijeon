/**
 * 무기 도트 그림(순수 데이터).
 *
 * 규약: 모든 무기는 **오른쪽(+x)을 향한 자세**로 그린다. 회전은 그리는 쪽이 맡는다.
 * 고유색은 팔레트의 C/c/H(바탕·어둠·빛)이고, 값은 언제나 WEAPONS[id].color에서
 * 온다 — 무기 색을 이 파일에 적어 두면 레지스트리와 화면이 갈라진다.
 *
 * **없는 무기는 없는 채로 둔다.** 그리는 쪽이 weaponDef.kind 폴백 도형으로 넘어가므로
 * shared에 무기를 새로 넣어도 클라를 고치지 않고 일단 나온다(CLAUDE.md 1번 규칙).
 *
 * 문자: C c H 고유색 · W w 나무 · L 가죽 · M m 금속 · S 시위 · Y y 불꽃
 * grip은 손이 쥐는 지점(아트 픽셀, 외곽선 두르기 전 좌표).
 */
import type { WeaponId } from '@gojijeon/shared';
import type { Palette } from './grid.js';
import { ramp } from './color.js';

export interface WeaponPose {
  readonly rows: readonly string[];
  readonly grip: readonly [number, number];
}

export interface WeaponPixels extends WeaponPose {
  /** 당긴 자세(활 시위). 없으면 기본 자세를 그대로 쓴다. */
  readonly pulled?: WeaponPose;
}

export const weaponPalette = (color: string): Palette => {
  const r = ramp(color);
  return {
    C: r.base, c: r.dark, H: r.light,
    W: '#8a5a33', w: '#5a3a20', L: '#4a3f4f',
    M: '#cbd5e1', m: '#64748b', S: '#e5e7eb',
    Y: '#fde68a', y: '#f97316',
  };
};

export const WEAPON_OUTLINE = '#0b0d12';

export const WEAPON_PIXELS: Partial<Record<WeaponId, WeaponPixels>> = {
  // 나무 자루 끝에 양쪽으로 굽은 날. 두 갈래 사이가 비어야 도끼가 아니라 곡괭이다.
  pickaxe: {
    grip: [2, 5],
    rows: [
      '..............H.',
      '.............HC.',
      '............HCc.',
      '...........mMm..',
      'LLLWWWWWWWWmMm..',
      'LLLwwwwwwwwmMm..',
      '...........mMm..',
      '............cCc.',
      '.............Cc.',
      '..............c.',
    ],
  },
  // 짧은 날 + 코등이. 길이로 창과 바로 갈린다.
  dagger: {
    grip: [2, 2.5],
    rows: [
      '....m.......',
      'LLLmMCCCCC..',
      'LLLmMHHHHHCC',
      'LLLmMCCCCC..',
      '....m.......',
    ],
  },
  // 네 갈래 별, 가운데 구멍. 날붙이 중 유일하게 자루가 없다.
  shuriken: {
    grip: [4.5, 4.5],
    rows: [
      '....H....',
      '....C....',
      '...cCc...',
      '..cCmCc..',
      'HCCm.mCCH',
      '..cCmCc..',
      '...cCc...',
      '....C....',
      '....c....',
    ],
  },
  // 화면에서 가장 긴 무기. 사거리가 그림만으로 읽힌다.
  spear: {
    grip: [4, 3],
    rows: [
      '......................CH...',
      '..L.......L.........mCCCH..',
      'WWLWWWWWWWLWWWWWWWWWMCCCCCH',
      'wwLwwwwwwwLwwwwwwwwwmcCCCc.',
      '......................cc...',
    ],
  },
  // ")" 모양 활대 + 왼쪽 시위. 당긴 자세는 시위가 V로 접히고 화살이 걸린다.
  bow: {
    grip: [6, 8.5],
    rows: [
      'Hc.....',
      'SCc....',
      'S.Cc...',
      'S..CC..',
      'S...CC.',
      'S...CC.',
      'S....LL',
      'S....LL',
      'S....LL',
      'S....LL',
      'S....LL',
      'S...CC.',
      'S...CC.',
      'S..CC..',
      'S.Cc...',
      'SCc....',
      'Hc.....',
    ],
    pulled: {
      grip: [10, 8.5],
      rows: [
        '....Hc.......',
        '...S.Cc......',
        '...S..Cc.....',
        '..S....CC....',
        '..S.....CC...',
        '.S......CC...',
        '.S.......LL..',
        'S........LL..',
        'SWWWWWWWWWWMm',
        'S........LL..',
        '.S.......LL..',
        '.S......CC...',
        '..S.....CC...',
        '..S....CC....',
        '...S..Cc.....',
        '...S.Cc......',
        '....Hc.......',
      ],
    },
  },
  // 위에서 본 굽은 판 + 가운데 쇠 장식. 몸 앞을 가로막는 물건으로 읽힌다.
  shield: {
    grip: [1, 7.5],
    rows: [
      '..cC....',
      '..cCC...',
      '..cCHC..',
      '..cCHCC.',
      '..cCHCC.',
      '..cCCCCC',
      'LLcCCMMC',
      'LLcCMMMC',
      'LLcCCMMC',
      '..cCCCCC',
      '..cCHCC.',
      '..cCHCC.',
      '..cCHC..',
      '..cCC...',
      '..cC....',
    ],
  },
  // 자루 + 두툼한 네모 머리. 곡괭이와 머리 모양이 정반대다.
  hammer: {
    grip: [2, 5],
    rows: [
      '..........cCCCc.',
      '..........CHHCC.',
      '..........CHCCC.',
      '..........mmmmm.',
      'LLLWWWWWWWmMMMm.',
      'LLLwwwwwwwmMMMm.',
      '..........mmmmm.',
      '..........CCCCC.',
      '..........CCCCc.',
      '..........cCCcc.',
    ],
  },
  // 둥근 몸통 + 심지 + 불꽃.
  bomb: {
    grip: [4, 6.5],
    rows: [
      '........Yy',
      '.......Y..',
      '......w...',
      '...mmw....',
      '..cCCCc...',
      '.cCHCCCc..',
      '.cHCCCCc..',
      '.cCCCCCc..',
      '..cCCCc...',
      '...ccc....',
    ],
  },
};
