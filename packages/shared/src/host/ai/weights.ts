/**
 * 봇의 판단 가중치: 점수표와 판단 기준값. 봇마다 하나씩 든다.
 *
 * 기본값은 balance.ts의 BOT에서 온다 — 게임에서 도는 봇은 늘 그 값을 쓴다. 따로 들게
 * 한 이유는 자동 조정(tools/tune.mjs) 때문이다: "후보 가중치 봇 대 현재 가중치 봇"을
 * 한 판 안에서 붙여야 어느 쪽이 나은지 잴 수 있다. 조정 결과는 사람이 검토한 뒤
 * balance.ts에 옮겨 적는다(게임 중에 스스로 바뀌지 않는다).
 *
 * 감지 범위·반응 시간처럼 "보는 능력"은 여기 없다. 그건 난이도(BOT.difficulty)의 몫이고,
 * 섞어서 조정하면 쉬움 봇이 멀리 보는 식으로 난이도가 무너진다.
 */
import { BOT } from '../../config/balance.js';

export type ScoreKey = keyof typeof BOT.score;

export interface BotWeights {
  readonly score: Readonly<Record<ScoreKey, number>>;
  readonly holdLeash: number;
  readonly selfDefense: number;
  readonly chaseSlack: number;
  readonly evadeRange: number;
  readonly cornerRange: number;
  readonly healHpRatio: number;
  readonly fleeExitHpRatio: number;
  readonly contestProgress: number;
  readonly rangedKeepMin: number;
  readonly rangedKeepMax: number;
}

export const DEFAULT_WEIGHTS: BotWeights = {
  score: { ...BOT.score },
  holdLeash: BOT.holdLeash,
  selfDefense: BOT.selfDefense,
  chaseSlack: BOT.chaseSlack,
  evadeRange: BOT.evadeRange,
  cornerRange: BOT.cornerRange,
  healHpRatio: BOT.healHpRatio,
  fleeExitHpRatio: BOT.fleeExitHpRatio,
  contestProgress: BOT.contestProgress,
  rangedKeepMin: BOT.rangedKeepMin,
  rangedKeepMax: BOT.rangedKeepMax,
};
