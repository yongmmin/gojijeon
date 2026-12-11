/**
 * 무기 등급 레지스트리.
 *
 * 무기 **종류**는 weapons.ts가 정하고, 등급은 **한 자루마다** 붙는다. 같은 단검이라도
 * 흔함과 전설이 있다. 파는 행위를 슬롯머신으로 만드는 장치다 — "다음 칸은 전설일지도".
 *
 * 등급별로 달라지는 것(피해 배수·색·연출의 크기)은 전부 아래 표가 말한다.
 * 전투·렌더·소리·봇은 `if (rarity === 전설)` 대신 이 표의 칸을 읽는다.
 * 수치(가중치·배수)는 balance.ts의 RARITY에 있다.
 *
 * 등급은 0부터 세는 작은 정수다. 와이어에 그대로 실려도 한 글자라 스냅샷이 거의 안 늘고,
 * 크기 비교가 곧 "더 귀한가"라 봇이 따로 순위를 매길 필요가 없다.
 *
 * 버린 안: 무기 종류마다 고정 등급(창은 늘 '드묾'). 종류가 곧 등급이면 같은 칸을
 * 다시 파도 기대할 게 없다 — 뽑기의 재미는 "같은 단검인데 이번엔 금색"에서 나온다.
 */
import { RARITY } from './config/balance.js';
import type { LocalText } from './text.js';

export const RarityId = {
  COMMON: 0,
  RARE: 1,
  EPIC: 2,
  LEGENDARY: 3,
} as const;

export type Rarity = (typeof RarityId)[keyof typeof RarityId];

export interface RarityDef {
  readonly id: Rarity;
  readonly name: LocalText;
  /** 바닥 후광·손·HUD 글자 색. */
  readonly color: string;
  /** 사람에게 주는 피해 배수(balance.ts). */
  readonly damageMultiplier: number;
  /** 추첨 가중치(balance.ts). */
  readonly weight: number;
  /**
   * 드러남의 크기(REVEAL). 연출 쪽은 이 숫자의 문턱만 본다 —
   * 등급을 하나 더 끼워도 연출은 이 칸 값만 정하면 따라온다.
   */
  readonly reveal: number;
}

/** 드러남의 문턱. 등급이 이 값 이상이면 그 연출이 붙는다. */
export const REVEAL = {
  /** 바닥 후광·손 후광·HUD 색. */
  glow: 1,
  /** 빛기둥·반짝이·팡파르. */
  beam: 2,
  /** 화면 한가운데 알림. */
  announce: 3,
} as const;

const tier = (id: Rarity, name: LocalText, color: string, reveal: number): RarityDef => ({
  id, name, color, reveal,
  damageMultiplier: RARITY.damageMultiplier[id],
  weight: RARITY.weights[id],
});

export const RARITIES: readonly RarityDef[] = [
  tier(RarityId.COMMON, { ko: '흔함', en: 'Common' }, '#e5e7eb', 0),
  tier(RarityId.RARE, { ko: '희귀', en: 'Rare' }, '#60a5fa', REVEAL.glow),
  tier(RarityId.EPIC, { ko: '영웅', en: 'Epic' }, '#c084fc', REVEAL.beam),
  tier(RarityId.LEGENDARY, { ko: '전설', en: 'Legendary' }, '#fbbf24', REVEAL.announce),
];

export const rarityDef = (r: Rarity): RarityDef => RARITIES[r];

/** 와이어에서 온 숫자를 등급으로. 모르는 값은 흔함 — 옛 서버와 붙어도 그림이 깨지지 않게. */
export const toRarity = (v: unknown): Rarity =>
  (typeof v === 'number' && RARITIES[v] ? RARITIES[v].id : RarityId.COMMON);

const RARITY_TOTAL = RARITIES.reduce((n, r) => n + r.weight, 0);

/**
 * 가중치 추첨. `roll`은 [0, 1) — rollWeapon과 같이 호출자가 난수를 넘겨 순수하게 둔다.
 * `floor`보다 낮게 나오면 floor로 올린다(무기 광맥). 위쪽 확률은 바뀌지 않는다.
 */
export const rollRarity = (roll: number, floor: Rarity = RarityId.COMMON): Rarity => {
  let acc = roll * RARITY_TOTAL;
  let got: Rarity = RARITIES[RARITIES.length - 1].id;
  for (const r of RARITIES) {
    acc -= r.weight;
    if (acc < 0) { got = r.id; break; }
  }
  return got < floor ? floor : got;
};

/** 등급별 확률(%). 전리품 안내판이 그대로 쓴다. */
export const rarityOdds = (): Array<{ id: Rarity; percent: number }> =>
  RARITIES.map((r) => ({ id: r.id, percent: (r.weight / RARITY_TOTAL) * 100 }));
