/**
 * 컴퓨터 플레이어.
 *
 * 출시 초기에는 대부분의 판이 봇과만 치러진다. 그래서 봇의 목표는 이기는 것이
 * 아니라 **사람처럼 보이는 상대**가 되는 것이다: 벽 너머는 못 보고, 알아채는 데
 * 시간이 걸리고, 조준이 흔들리고, 무기마다 다르게 싸운다. 그 흔들림의 크기가
 * 곧 난이도다(balance.ts의 BOT).
 *
 *   ai/sense.ts   무엇이 보이고 어디가 뚫렸는가(읽기 전용 조회)
 *   ai/decide.ts  할 수 있는 일마다 점수를 매겨 하나를 고른다
 *   ai/act.ts     고른 일을 이번 틱의 입력으로 바꾼다(무기 kind별 전술)
 *
 * 전역 길찾기는 여전히 없다. 막히면 판다 — 다만 앞 몇 칸을 내다보고, 비슷한
 * 방향에 이미 뚫린 길이 있으면 그리로 간다(sense.ts의 pickDirection).
 *
 * `@gojijeon/shared` 외에는 import 하지 않는다. 다음 단계에서 이 코드를 shared로
 * 옮겨 브라우저 안 싱글 플레이에서 돌린다.
 */
import { BOT, type BotDifficulty } from '../config/balance.js';
import { dist2 } from '../math.js';
import { type Lang } from '../text.js';
import { Button, Phase, type Player, type PlayerId, type World } from '../types.js';
import { act } from './ai/act.js';
import { decide, idlePlan, type Intent, type Mind } from './ai/decide.js';
import { pickDirection, visibleEnemies } from './ai/sense.js';
import { DEFAULT_WEIGHTS, type BotWeights } from './ai/weights.js';

export class BotBrain {
  private readonly mind: Mind;
  private nextThink = 0;
  /** 적별로 처음 보인 틱. 반응 시간을 재는 데 쓴다. 시야에서 사라지면 지운다. */
  private readonly firstSeen = new Map<PlayerId, number>();
  private lastX = 0;
  private lastY = 0;
  private stuck = 0;
  private detourUntil = 0;
  private detourAngle = 0;
  /** 줍기는 눌렀다 떼야 먹힌다. 몇 틱 눌렀는지 센다. */
  private interactTicks = 0;

  /** @param weights 판단 점수표·기준값. 게임에서는 기본값(balance.ts), 자동 조정에서만 바꿔 넣는다. */
  constructor(
    readonly id: PlayerId,
    readonly difficulty: BotDifficulty = 'normal',
    weights: BotWeights = DEFAULT_WEIGHTS,
  ) {
    this.mind = {
      id,
      prof: BOT.difficulty[difficulty],
      noticed: [],
      plan: idlePlan(0, 0),
      aimError: 0,
      strafeSign: 1,
      digTarget: null,
      searchSinceTick: 0,
      fleeUntilTick: 0,
      w: weights,
    };
  }

  /** 지금 하려는 일. 테스트와 디버그 표시용 — 판단에 쓰지 않는다. */
  get intent(): Intent { return this.mind.plan.intent; }

  think(w: World, p: Player): void {
    const input = p.input;
    input.seq += 1;
    if (!p.alive) {
      input.mx = 0; input.my = 0; input.buttons = 0;
      this.mind.digTarget = null;
      this.mind.searchSinceTick = w.tick + 1;
      return;
    }
    const m = this.mind;
    // 무기 찾기 포기 시계는 전투가 시작됐거나 부활한 순간부터 잰다.
    if (w.phase !== Phase.COMBAT) m.searchSinceTick = w.tick + 1;

    if (w.tick >= this.nextThink) {
      this.nextThink = w.tick + m.prof.thinkTicks;
      this.perceive(w, p);
      // 조준 오차와 흔드는 방향은 판단할 때마다 새로 뽑는다. 매 틱 뽑으면 떨림이 되고,
      // 한 번만 뽑으면 늘 같은 쪽으로 빗나가는 봇이 된다.
      m.aimError = (Math.random() * 2 - 1) * m.prof.aimErrorRad;
      if (Math.random() < 0.3) m.strafeSign = -m.strafeSign;
      m.plan = decide(w, p, m);
    }

    const o = act(w, p, m);

    // 제자리를 맴돌면 잠시 옆으로 샌다. 암반 모서리에 끼는 걸 푸는 가장 싼 방법.
    this.trackStuck(w, p, o.move);
    if (w.tick < this.detourUntil) { o.move = this.detourAngle; o.aim = this.detourAngle; }

    input.mx = o.move === null ? 0 : Math.cos(o.move);
    input.my = o.move === null ? 0 : Math.sin(o.move);
    input.aim = o.aim;

    let buttons = o.fire ? Button.PRIMARY : 0;
    // 줍기: 서버는 누르는 순간만 본다. 눌렀다 떼기를 반복한다.
    if (o.interact) {
      if (this.interactTicks === 0) buttons |= Button.INTERACT;
      this.interactTicks = (this.interactTicks + 1) % 4;
    } else {
      this.interactTicks = 0;
    }
    input.buttons = buttons;
  }

  /** 보이는 적 중 반응 시간이 지난 것만 "알아챈" 적으로 남긴다. */
  private perceive(w: World, p: Player): void {
    const seen = visibleEnemies(w, p);
    const ids = new Set(seen.map((o) => o.id));
    for (const id of this.firstSeen.keys()) if (!ids.has(id)) this.firstSeen.delete(id);
    for (const o of seen) if (!this.firstSeen.has(o.id)) this.firstSeen.set(o.id, w.tick);
    this.mind.noticed = seen.filter((o) => w.tick - (this.firstSeen.get(o.id) ?? w.tick) >= this.mind.prof.reactionTicks);
  }

  private trackStuck(w: World, p: Player, move: number | null): void {
    const moved = Math.sqrt(dist2(p.x, p.y, this.lastX, this.lastY));
    this.lastX = p.x;
    this.lastY = p.y;
    // 파는 중이거나 일부러 서 있는 중이면 막힌 게 아니다.
    if (move === null || moved > 0.6 || p.miningTile >= 0) { this.stuck = 0; return; }
    this.stuck += 1;
    if (this.stuck < BOT.stuckTicks || w.tick < this.detourUntil) return;
    this.stuck = 0;
    // 무작위로 꺾으면 또 벽이다. 원래 가려던 방향에서 가장 트인 쪽으로 비켜 간다.
    this.detourAngle = pickDirection(w, p, move + (Math.random() < 0.5 ? -1 : 1) * (Math.PI / 2), Math.PI * 0.6, 3).angle;
    this.detourUntil = w.tick + BOT.stuckTicks + Math.floor(Math.random() * BOT.stuckTicks);
  }
}

/**
 * 봇 이름은 방을 만든 사람의 언어로 짓는다. 영어권 판에 한글 이름이 섞이면
 * 사람인지 봇인지보다 "글자가 깨졌나"가 먼저 눈에 걸린다.
 */
const BOT_NAMES: Readonly<Record<Lang, readonly string[]>> = {
  ko: ['두더지', '광부', '삽질왕', '굴착기', '지렁이', '땅꾼', '곡괭이', '뚫사'],
  en: ['Mole', 'Miner', 'Digger', 'Driller', 'Wormy', 'Burrow', 'Pickaxe', 'Tunnels'],
};
const BOT_FALLBACK: Readonly<Record<Lang, string>> = { ko: '봇', en: 'Bot' };

export const botName = (index: number, lang: Lang = 'ko'): string =>
  BOT_NAMES[lang][index] ?? `${BOT_FALLBACK[lang]}${index + 1}`;

/** 방이 매 틱 호출한다. stepWorld 직전에 봇들의 입력을 채워 넣는 것이 전부다. */
export const driveBots = (w: World, brains: Map<PlayerId, BotBrain>): void => {
  for (const [id, brain] of brains) {
    const p = w.players.get(id);
    if (p) brain.think(w, p);
  }
};
