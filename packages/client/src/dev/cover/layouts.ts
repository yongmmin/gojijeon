/**
 * 포털 커버 세 장(CrazyGames: 16:9 1920×1080 · 2:3 800×1200 · 1:1 800×800)의 배치.
 *
 * 좌표는 전부 아트 칸(출력 px ÷ P). P는 정수여야 한다 — 소수 배율은 "깨진 그림" 반려 사유다.
 * 정사각만 P=3인 이유: 800÷4=200칸이면 4배 주인공(92칸)이 화면의 46%를 덮는다.
 * 3이면 267칸(801px, 1px은 잘림)에서 34%로 맞는다.
 *
 * 팀: 고지 주인은 금색(3) — 제목과 같은 빛이라 시선이 고지→제목으로 이어진다.
 * 몰려드는 쪽은 파랑(0)·빨강(1)·연두(2)·보라(4). 전부 게임의 팀색이다.
 */
import { WeaponId } from '@gojijeon/shared';
import type { ActorSpec } from './actors';
import type { CoverLayout } from './scene';

const SKIN = { miner: 0, mole: 1, rabbit: 2, bear: 3, fox: 4, mushroom: 5, dokkaebi: 6, beanie: 7 } as const;

const bunny = (x: number, y: number): ActorSpec =>
  ({ skin: SKIN.rabbit, team: 2, weapon: WeaponId.BOW, x, y, up: 1, angle: -0.35 });
const bear = (x: number, y: number): ActorSpec =>
  ({ skin: SKIN.bear, team: 4, weapon: WeaponId.SPEAR, x, y, up: 1, angle: -0.15, left: true, legs: 2, reach: 2 });
/** 곡괭이를 치켜든 채 땅굴에서 뛰어오르는 광부. */
const miner = (x: number, y: number, hover: number, angle = -0.95): CoverLayout['heroes'][number] =>
  ({ skin: SKIN.miner, team: 0, weapon: WeaponId.PICKAXE, x, y, hover, up: 2, angle, trailFrom: angle - 1.85, front: true, legs: 1 });
/** 망치를 내리찍는 순간의 여우. angle이 클수록 더 내려온 순간이다. */
const fox = (x: number, y: number, angle: number): CoverLayout['heroes'][number] =>
  ({ skin: SKIN.fox, team: 1, weapon: WeaponId.HAMMER, x, y, up: 2, angle, trailFrom: angle - 2.2, front: true, left: true, legs: 2 });

export const LANDSCAPE: CoverLayout = {
  name: 'cover-1920x1080.png',
  W: 1920, H: 1080, P: 4,
  title: { lines: ['HOLD THE HILL'], cell: 5, y: 8 },
  hill: { x: 240, y: 176, up: 2 },
  owner: 3,
  horizon: 140,
  ground: { top: 226, up: 1 },
  holes: [{ x: 100, y: 238, rx: 30 }],
  mids: [bunny(186, 168), bear(296, 168)],
  heroes: [miner(100, 240, 22), fox(386, 266, 0.3)],
  seed: 11,
};

export const PORTRAIT: CoverLayout = {
  name: 'cover-800x1200.png',
  W: 800, H: 1200, P: 4,
  title: { lines: ['HOLD', 'THE HILL'], cell: 4, y: 8 },
  hill: { x: 100, y: 190, up: 2 },
  owner: 3,
  horizon: 150,
  ground: { top: 252, up: 1 },
  holes: [{ x: 48, y: 268, rx: 26 }],
  // 폭이 좁아 토끼는 광부 머리에 가린다 — 세로·정사각은 셋만 세운다.
  mids: [bear(156, 184)],
  // 두 무기가 가운데로 V자로 솟아 고지를 감싼다. 가로 커버처럼 무기를 눕히면 좁은 폭에서 서로 엉킨다.
  heroes: [miner(48, 270, 14, -1.3), fox(154, 296, -1.25)],
  seed: 11,
};

export const SQUARE: CoverLayout = {
  name: 'cover-800x800.png',
  W: 800, H: 800, P: 3,
  title: { lines: ['HOLD', 'THE HILL'], cell: 4, y: 6 },
  hill: { x: 133, y: 174, up: 2 },
  owner: 3,
  horizon: 132,
  ground: { top: 226, up: 1 },
  holes: [{ x: 52, y: 242, rx: 26 }],
  mids: [bear(190, 168)],
  heroes: [miner(52, 244, 14, -1.15), fox(216, 266, -1.1)],
  seed: 11,
};

export const COVERS: readonly CoverLayout[] = [LANDSCAPE, PORTRAIT, SQUARE];
