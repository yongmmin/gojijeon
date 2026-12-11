/**
 * 성장(경험치·레벨·외형 해금·일일 미션)의 모든 수치.
 *
 * 왜 있나: 게임에 "다음에 또 올 이유"가 하나도 없었다(포털은 1일차 재방문율로 노출을 정한다).
 * 판 안의 규칙은 건드리지 않는다 — 여기 숫자는 **겉모습과 기록**만 바꾼다.
 * 그래서 shared/config/balance.ts가 아니라 클라에 둔다. 서버는 이 값을 몰라도 된다.
 *
 * 기준 판: 개인전 4인(나 + 컴퓨터 3), 3라운드. 시뮬레이터(npm run sim ffa 4)에서
 * 라운드 하나가 1.5~5분, 한 사람이 라운드마다 처치 1~10, 무기 발굴 3~5, 점령 0~55초였다.
 * 그 판을 평범하게 지면 한 판에 대략 150, 이기면 350 안팎이 나온다.
 */
import { TILE } from '@gojijeon/shared';

/** 판에서 세는 것들. 경험치·미션·결과 화면이 전부 이 이름을 공유한다. */
export type Stat =
  | 'rounds' | 'matches' | 'kills' | 'holdSec' | 'digs' | 'captures' | 'roundWins' | 'matchWins';

/** 결과 화면의 줄 순서. 많이 나오는 것부터. */
export const STATS: readonly Stat[] = [
  'rounds', 'kills', 'digs', 'holdSec', 'captures', 'roundWins', 'matches', 'matchWins',
];

/**
 * 하나당 경험치.
 *
 * 고지(holdSec·captures)를 처치보다 무겁게 친다 — 이 게임의 목표는 고지다. 처치를 무겁게
 * 치면 중앙을 비우고 사냥만 하는 게 성장에 유리해진다(버린 안: 처치 20).
 * 발굴을 따로 세는 이유: "무기는 파야 나온다"가 이 게임의 두 번째 문장이라 파는 손에도 보상이 가야 한다.
 * 참가(rounds·matches)는 진 사람도 레벨이 오르게 하는 바닥이다 — 처음 온 사람은 거의 진다.
 */
export const XP_PER: Readonly<Record<Stat, number>> = {
  rounds: 20,
  matches: 30,
  kills: 8,
  holdSec: 1,
  digs: 4,
  captures: 10,
  roundWins: 25,
  matchWins: 50,
};

/**
 * 레벨 L → L+1에 드는 경험치 = first + step × (L − 1). 120, 220, 320 …
 *
 * 2레벨은 첫 판 끝에 온다(평범하게 져도 ~150, 참가만 해도 90) — 첫 판 끝에 LEVEL UP을 한 번은 봐야 한다.
 * 뒤로 갈수록 한 칸이 100씩 길어져 3레벨 ~2판, 5레벨 ~5판, 8레벨 ~13판이 된다(미션 보상 제외).
 * 버린 안: 1.5배씩 늘리는 지수 곡선 — 8레벨이 40판 넘게 걸려 마지막 외형이 사실상 안 열린다.
 */
export const LEVEL = { first: 120, step: 100 } as const;

/**
 * 외형 해금 레벨. 여기 없는 외형은 1레벨(처음부터 열림)이다.
 *
 * 처음부터 셋은 열어 둔다(광부·두더지·버섯돌이) — 고르는 칸이 자물쇠뿐이면 고르는 재미가 없다.
 * 2·3·4레벨이 촘촘한 건 첫날 두세 판 안에 "새 외형"을 두 번은 보게 하려는 것이고,
 * 6·8레벨은 둘째 날 이후에 돌아올 이유다. 키가 외형 id라 skins.ts 순서를 바꿔도 안 어긋난다.
 */
export const SKIN_UNLOCK: Readonly<Record<string, number>> = {
  rabbit: 2,
  bear: 3,
  fox: 4,
  dokkaebi: 6,
  beanie: 8,
};

/**
 * 무기 발굴을 "내가 팠다"로 칠 거리. 전리품 이벤트에는 누가 팠는지가 없어서
 * 나온 자리와 내 위치로 판단한다. 곡괭이 사거리(2.2칸) 안쪽이면 거의 항상 내가 판 칸이다.
 * 버린 안: 무기 줍기(pickup)로 세기 — 버렸다 다시 주우면 무한히 쌓인다.
 */
export const DIG_CREDIT_PX = TILE * 2.5;

/** 일일 미션 하나. 이름은 i18n의 mission.{stat}에 {n}을 끼워 만든다. */
export interface MissionDef {
  readonly id: string;
  readonly stat: Stat;
  readonly target: number;
  readonly xp: number;
}

/**
 * 일일 미션 표. 하루에 MISSIONS_PER_DAY개를 날짜로 뽑는다.
 *
 * 목표는 "평범하게 두세 판 하면 대부분 채워지는" 크기다 — 하루 미션이 하루에 안 끝나면
 * 내일 다시 올 이유가 아니라 포기할 이유가 된다. 보상은 셋을 다 하면 한 판 반어치(~300).
 * 라운드 승리·매치 승리는 운이 끼므로 목표를 1로 둔다.
 */
export const MISSIONS: readonly MissionDef[] = [
  { id: 'play3', stat: 'rounds', target: 3, xp: 60 },
  { id: 'kill5', stat: 'kills', target: 5, xp: 80 },
  { id: 'kill12', stat: 'kills', target: 12, xp: 140 },
  { id: 'hold45', stat: 'holdSec', target: 45, xp: 100 },
  { id: 'dig3', stat: 'digs', target: 3, xp: 60 },
  { id: 'dig8', stat: 'digs', target: 8, xp: 120 },
  { id: 'cap2', stat: 'captures', target: 2, xp: 80 },
  { id: 'win1', stat: 'roundWins', target: 1, xp: 100 },
  { id: 'match1', stat: 'matchWins', target: 1, xp: 150 },
];

export const MISSIONS_PER_DAY = 3;
