/**
 * 포털 커버 세 장(CrazyGames: 16:9 1920×1080 · 2:3 800×1200 · 1:1 800×800)의 배치.
 *
 * 좌표는 전부 아트 칸(출력 px ÷ P). P는 정수여야 한다 — 소수 배율은 "깨진 그림" 반려 사유다.
 * 정사각만 P=3인 이유: 800÷4=200칸이면 4배 주인공(92칸)이 화면의 46%를 덮는다.
 * 3이면 267칸(801px, 1px은 잘림)에서 34%로 맞는다.
 *
 * 팀: 고지 주인은 금색(3) — 제목과 같은 빛이라 시선이 고지→제목으로 이어진다. 지키는 도깨비도 금색.
 * 몰려드는 쪽은 파랑(0)·빨강(1)·연두(2)·보라(4). 전부 게임의 팀색이다.
 *
 * 무기: 가로 커버는 8종 전부(손에 든 6 + 날아가는 표창·폭탄). 세로·정사각은 6종.
 * 사람끼리 겹치지 않게 칸을 나눴다 — 첫 판에서 무기 자루가 가운데로 몰려 엉켰다.
 */
import { WeaponId } from '@gojijeon/shared';
import type { ActorSpec } from './actors';
import type { CoverLayout } from './scene';

const SKIN = { miner: 0, mole: 1, rabbit: 2, bear: 3, fox: 4, mushroom: 5, dokkaebi: 6, beanie: 7 } as const;
type Hero = CoverLayout['heroes'][number];

const bunny = (x: number, y: number, left = false): ActorSpec =>
  ({ skin: SKIN.rabbit, team: 2, weapon: WeaponId.BOW, x, y, up: 1, angle: -0.1, left });
const bear = (x: number, y: number): ActorSpec =>
  ({ skin: SKIN.bear, team: 4, weapon: WeaponId.SPEAR, x, y, up: 1, angle: 0.25, legs: 2, reach: 2 });
/** 고지를 지키는 금색 도깨비 — 단검을 막 휘두른 순간. */
const imp = (x: number, y: number, left: boolean): ActorSpec =>
  ({ skin: SKIN.dokkaebi, team: 3, weapon: WeaponId.DAGGER, x, y, up: 1, angle: 0.5, trailFrom: -1.6, left, legs: 1 });
/** 방패로 화살을 받아 내는 버섯돌이. */
const shroom = (x: number, y: number): ActorSpec =>
  ({ skin: SKIN.mushroom, team: 0, weapon: WeaponId.SHIELD, x, y, up: 1, angle: 0, legs: 2 });
/** 곡괭이를 치켜든 채 땅굴에서 뛰어오르는 광부. */
const miner = (x: number, y: number, hover: number, angle = -0.95): Hero =>
  ({ skin: SKIN.miner, team: 0, weapon: WeaponId.PICKAXE, x, y, hover, up: 2, angle, trailFrom: angle - 1.85, front: true, legs: 1 });
/**
 * 망치를 내리찍는 여우. 좁은 커버는 가운데 위쪽으로 휘두르는 중간 순간(foxRaise).
 * 버린 안: 머리 위로 치켜든 자세 — 앞에 그리면 자루가 얼굴을 가리고, 뒤에 그리면 망치가 머리에 숨었다.
 * 앞손에서 바깥(가운데 쪽)으로 뻗는 각도만 얼굴을 비켜 간다.
 */
const foxSmash = (x: number, y: number): Hero =>
  ({ skin: SKIN.fox, team: 1, weapon: WeaponId.HAMMER, x, y, up: 2, angle: 0.3, trailFrom: -1.9, front: true, left: true, legs: 2 });
const foxRaise = (x: number, y: number, angle: number): Hero =>
  ({ skin: SKIN.fox, team: 1, weapon: WeaponId.HAMMER, x, y, up: 2, angle, trailFrom: angle - 1.9, front: true, left: true, legs: 2 });

export const LANDSCAPE: CoverLayout = {
  name: 'cover-1920x1080.png',
  W: 1920, H: 1080, P: 4,
  title: { lines: ['HOLD THE HILL'], cell: 5, y: 6 },
  hill: { x: 240, y: 184, up: 2 },
  owner: 3,
  horizon: 140,
  ground: { top: 228, up: 1 },
  holes: [{ x: 84, y: 240, rx: 30 }],
  mids: [bear(162, 206), imp(198, 178, true), shroom(298, 178), bunny(452, 206, true)],
  midFx: [
    { kind: 'clash', x: 318, y: 162, r: 9 },
    { kind: 'arrow', x: 382, y: 160, dir: Math.PI + 0.06, team: 2, up: 1 },
    { kind: 'shuriken', x: 150, y: 104, dir: 0.32, up: 1 },
    { kind: 'bomb', x: 372, y: 96, dir: 2.5, up: 1 },
  ],
  heroes: [miner(84, 242, 22), foxSmash(392, 266)],
  frontFx: [{ kind: 'explosion', x: 244, y: 244, r: 20 }],
  seed: 11,
};

export const PORTRAIT: CoverLayout = {
  name: 'cover-800x1200.png',
  W: 800, H: 1200, P: 4,
  title: { lines: ['HOLD', 'THE HILL'], cell: 4, y: 6 },
  hill: { x: 96, y: 206, up: 2 },
  owner: 3,
  horizon: 150,
  ground: { top: 258, up: 1 },
  holes: [{ x: 40, y: 290, rx: 24 }],
  mids: [imp(50, 200, false), shroom(150, 200)],
  midFx: [
    { kind: 'clash', x: 169, y: 184, r: 8 },
    { kind: 'arrow', x: 194, y: 180, dir: Math.PI + 0.1, team: 2, up: 1 },
    { kind: 'shuriken', x: 34, y: 118, dir: 0.4, up: 1 },
    // 세로는 아래 가운데가 두 주인공의 무기 자리다. 폭탄은 터지기 전, 하늘에서 날아오는 순간으로.
    { kind: 'bomb', x: 24, y: 170, dir: 0.5, up: 1 },
  ],
  heroes: [miner(40, 296, 8, -1.2), foxRaise(160, 298, -0.75)],
  frontFx: [],
  seed: 11,
};

export const SQUARE: CoverLayout = {
  name: 'cover-800x800.png',
  W: 800, H: 800, P: 3,
  title: { lines: ['HOLD', 'THE HILL'], cell: 4, y: 4 },
  hill: { x: 133, y: 200, up: 2 },
  owner: 3,
  horizon: 132,
  ground: { top: 234, up: 1 },
  holes: [{ x: 42, y: 254, rx: 24 }],
  mids: [imp(106, 194, false), shroom(178, 194)],
  midFx: [
    { kind: 'clash', x: 195, y: 178, r: 8 },
    { kind: 'arrow', x: 224, y: 172, dir: Math.PI + 0.1, team: 2, up: 1 },
    { kind: 'shuriken', x: 36, y: 112, dir: 0.4, up: 1 },
  ],
  heroes: [miner(42, 258, 8, -1.35), foxRaise(228, 266, -0.4)],
  frontFx: [{ kind: 'explosion', x: 126, y: 256, r: 15 }],
  seed: 11,
};

export const COVERS: readonly CoverLayout[] = [LANDSCAPE, PORTRAIT, SQUARE];
