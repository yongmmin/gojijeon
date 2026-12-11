/**
 * 캐릭터 한 장을 격자로 조립한다(순수). 머리(외형) + 몸통(팀색 작업복) + 다리(걷기 프레임).
 *
 * 몸통과 다리를 외형마다 따로 그리지 않는 이유: 팀은 몸에서 읽혀야 하므로 몸은
 * 모두 같아야 하고, 걷기 프레임을 외형 수만큼 곱하면 그림이 어긋나기 시작한다.
 *
 * 스쿼시는 크기를 줄이지 않고 **머리를 한 칸 내려 턱이 옷깃을 덮게** 한다.
 * 버린 안: 세로 배율 0.95 — 도트가 반 칸씩 뭉개져 계단이 흔들린다.
 */
import { compose, fromRows, outline, silhouette, type Grid, type Palette } from './grid.js';
import { ramp } from './color.js';
import { HEAD_W, MAX_HEAD_H, SKINS } from './skins.js';

const BODY: readonly string[] = [
  '.tTTTTTTt.',
  'tTTUTTUTTt',
  'STTTTTTTTS',
  '.tTTTTTTt.',
  '.BBBBGBBB.',
];

/** 0: 섬, 1: 왼발 앞, 2: 오른발 앞. */
const LEGS: readonly (readonly string[])[] = [
  ['..DD..DD..', '..DD..DD..', '.OOO..OOO.'],
  ['..DD..DD..', '.OOO..DD..', '......OOO.'],
  ['..DD..DD..', '..DD..OOO.', '.OOO......'],
];

const BODY_X = (HEAD_W - BODY[0].length) / 2;
const BODY_Y = MAX_HEAD_H;
const LEGS_Y = BODY_Y + BODY.length;

/** 외곽선 포함 최종 크기(아트 픽셀). 모든 외형이 같다 — 이름표 높이가 흔들리지 않는다. */
export const CHAR_W = HEAD_W + 2;
export const CHAR_H = LEGS_Y + LEGS[0].length + 2;

/** 어떤 배경에서도 실루엣이 닫히도록. 순검정보다 보랏빛 먹색이 귀엽다. */
export const CHAR_OUTLINE = '#1a1423';

const COMMON: Palette = {
  S: '#f6c9a0', s: '#d99a74',
  W: '#ffffff', E: '#1a1423', P: '#f49ab5',
  D: '#3a3f58', O: '#6b4226', B: '#2a2030', G: '#fcd34d',
};

/** 팀색 세 단을 공통 팔레트·외형 팔레트 위에 얹는다. 이게 팔레트 스왑의 전부다. */
export const characterPalette = (skin: number, teamHex: string): Palette => {
  const t = ramp(teamHex);
  return { ...COMMON, ...SKINS[skin].palette, T: t.base, t: t.dark, U: t.light };
};

export interface CharPose {
  /** LEGS 인덱스. */
  legs: number;
  /** 머리를 내리는 칸 수(0/1). 숨쉬기와 착지 스쿼시. */
  headDy: number;
}

export const composeCharacter = (skin: number, teamHex: string, pose: CharPose, white = false): Grid => {
  const pal = characterPalette(skin, teamHex);
  const head = SKINS[skin].head;
  const parts = [
    { grid: fromRows(LEGS[pose.legs] ?? LEGS[0], pal), x: BODY_X, y: LEGS_Y },
    { grid: fromRows(BODY, pal), x: BODY_X, y: BODY_Y },
    // 머리는 맨 아래(턱)를 몸통 바로 위에 맞춘다. 키가 작은 머리는 위가 빈다.
    { grid: fromRows(head, pal), x: 0, y: MAX_HEAD_H - head.length + pose.headDy },
  ];
  const g = outline(compose(HEAD_W, LEGS_Y + LEGS[0].length, parts), CHAR_OUTLINE);
  return white ? silhouette(g, '#ffffff') : g;
};
