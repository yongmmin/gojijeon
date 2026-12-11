/**
 * 소리의 생김새. 음원 파일 대신 이 표가 소리다.
 *
 * 모든 소리는 두 재료의 조합이다 — 주파수가 미끄러지는 발진기(osc)와 필터를 건
 * 잡음(noise). 이 둘만으로 휘두름(대역 잡음 쓸기), 타격(저음 + 짧은 잡음),
 * 금속(높은 삼각파) 이 다 나온다. 재료를 더 늘리지 않은 이유는 표를 읽고
 * 소리를 머릿속에서 그릴 수 있어야 고치기 때문이다.
 *
 * 파일 대신 합성을 고른 이유: 저작권 걱정이 없고 다운로드가 0바이트다.
 * 클라에 런타임 의존성을 두지 않는다는 원칙도 그대로 지킨다.
 *
 * `tone`(0..1)은 같은 소리 안의 결이다. 무기는 무게, 타일은 단단함, 드랍은 희귀함.
 */
import type { CueId } from './cues.js';

interface VoiceBase {
  /** 시작 주파수 → 끝 주파수(Hz). 지수 곡선으로 미끄러진다. */
  f0: number;
  f1: number;
  /** 길이(초). */
  dur: number;
  /** 이 목소리의 볼륨 0..1. */
  gain: number;
  /** 소리 시작 기준 지연(초). 화음·아르페지오에 쓴다. */
  at?: number;
  /** 올라오는 시간(초). 0에 가까우면 딱 하고 친다. */
  attack?: number;
}

export type Voice =
  | (VoiceBase & { osc: 'sine' | 'square' | 'sawtooth' | 'triangle' })
  | (VoiceBase & { noise: 'lowpass' | 'highpass' | 'bandpass'; q?: number });

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 음 하나. 음계형 소리(알림·팡파르)를 짧게 적으려고. */
const note = (
  f: number, at: number, dur: number, gain = 0.5,
  osc: 'sine' | 'square' | 'sawtooth' | 'triangle' = 'triangle',
): Voice => ({ osc, f0: f, f1: f, at, dur, gain, attack: 0.01 });

/** 단단한 것이 부딪힐 때 남는 쨍 소리. 단단할수록 크고 높다. */
const clink = (t: number, at = 0): Voice =>
  ({ osc: 'triangle', f0: lerp(1400, 2600, t), f1: lerp(1300, 2400, t), dur: 0.07, gain: 0.5 * t, at });

export const RECIPES: Readonly<Record<CueId, (tone: number) => Voice[]>> = {
  // 무거울수록 낮고 길게 쓸린다.
  swing: (t) => [
    { noise: 'bandpass', q: 1.2, f0: lerp(2400, 900, t), f1: lerp(700, 250, t), dur: lerp(0.11, 0.2, t), gain: 0.9, attack: 0.03 },
  ],
  // 시위 튕김. 짧은 삼각파 미끄럼 + 바람 가르는 고역 잡음.
  shoot: (t) => [
    { osc: 'triangle', f0: lerp(700, 380, t), f1: lerp(260, 140, t), dur: 0.12, gain: 0.6 },
    { noise: 'highpass', f0: 3500, f1: 2000, dur: 0.08, gain: 0.5, attack: 0.005 },
  ],
  throw: () => [
    { noise: 'bandpass', q: 0.8, f0: 700, f1: 220, dur: 0.22, gain: 0.9, attack: 0.04 },
  ],
  // 흙은 퍽, 광맥은 퍽 위에 쨍. 단단함 하나로 둘이 갈린다.
  dig: (t) => [
    { noise: 'lowpass', f0: lerp(700, 2200, t), f1: 250, dur: 0.09, gain: 1 },
    { osc: 'sine', f0: lerp(150, 220, t), f1: 70, dur: 0.08, gain: 0.6 },
    clink(t),
  ],
  // 못 파는 벽. 곡괭이가 튕겨 나오는 금속음 — "여긴 안 된다"를 귀로 안다.
  clank: () => [
    { osc: 'square', f0: 950, f1: 900, dur: 0.05, gain: 0.3 },
    { osc: 'triangle', f0: 2300, f1: 2200, dur: 0.14, gain: 0.45 },
    { noise: 'highpass', f0: 4500, f1: 3000, dur: 0.04, gain: 0.5 },
  ],
  tileBreak: (t) => [
    { noise: 'lowpass', f0: lerp(1200, 2600, t), f1: 160, dur: 0.3, gain: 1, attack: 0.005 },
    { osc: 'sine', f0: 95, f1: 42, dur: 0.22, gain: 0.7 },
    clink(t, 0.02),
  ],
  hit: (t) => [
    { osc: 'sine', f0: lerp(240, 170, t), f1: 60, dur: lerp(0.08, 0.14, t), gain: 0.9 },
    { noise: 'lowpass', f0: 1800, f1: 400, dur: 0.07, gain: 0.6 },
  ],
  // 내가 맞은 소리는 남이 맞은 소리와 달라야 한다. 거칠고 낮은 사각파를 섞는다.
  hurt: (t) => [
    { osc: 'square', f0: 230, f1: 100, dur: lerp(0.1, 0.16, t), gain: 0.35 },
    { osc: 'sine', f0: 130, f1: 50, dur: 0.18, gain: 0.9 },
    { noise: 'lowpass', f0: 1400, f1: 300, dur: 0.1, gain: 0.5 },
  ],
  // 방패에 막힘. 피 대신 금속이 울린다 — 이펙트가 파란 링인 것과 같은 이유.
  blocked: () => [
    { osc: 'triangle', f0: 1450, f1: 1380, dur: 0.2, gain: 0.55 },
    { osc: 'triangle', f0: 2170, f1: 2100, dur: 0.15, gain: 0.35 },
    { noise: 'highpass', f0: 5000, f1: 3000, dur: 0.05, gain: 0.5 },
  ],
  explosion: (t) => [
    { noise: 'lowpass', f0: lerp(1800, 3000, t), f1: 70, dur: lerp(0.55, 0.8, t), gain: 1, attack: 0.005 },
    { osc: 'sine', f0: 75, f1: 28, dur: 0.5, gain: 1 },
  ],
  // tone 1 = 내 죽음. 길고 낮게 떨어진다.
  death: (t) => [
    { osc: 'sawtooth', f0: 420, f1: 70, dur: lerp(0.3, 0.55, t), gain: 0.3 },
    { noise: 'lowpass', f0: 900, f1: 100, dur: 0.3, gain: 0.6 },
  ],
  spawn: () => [
    { osc: 'sine', f0: 300, f1: 900, dur: 0.25, gain: 0.5, attack: 0.05 },
    { osc: 'sine', f0: 600, f1: 1800, dur: 0.2, gain: 0.2, at: 0.05, attack: 0.04 },
  ],
  // 땅에서 무기가 나온 순간. 귀할수록 한 음 더 올라간다.
  loot: (t) => [
    note(880, 0, 0.12, 0.45, 'sine'),
    note(1175, 0.07, 0.12, 0.45, 'sine'),
    note(1568, 0.14, 0.16, 0.45, 'sine'),
    ...(t >= 0.5 ? [note(2093, 0.21, 0.22, 0.4, 'sine')] : []),
  ],
  // 영웅·전설. 위로 치솟는 장조 아르페지오 + 반짝이는 고음. 전설(tone 1)은 한 옥타브 더 올라가 길게 끈다.
  fanfare: (t) => [
    note(523, 0, 0.1, 0.5, 'square'),
    note(659, 0.08, 0.1, 0.5, 'square'),
    note(784, 0.16, 0.1, 0.5, 'square'),
    note(1047, 0.24, lerp(0.3, 0.55, t), 0.55, 'square'),
    note(2093, 0.24, lerp(0.3, 0.55, t), 0.25, 'sine'),
    ...(t >= 1 ? [note(1568, 0.4, 0.5, 0.4, 'triangle'), note(3136, 0.48, 0.4, 0.2, 'sine')] : []),
  ],
  // 동전 소리. 조각(tone 1)은 광석보다 한 단 높다.
  pickup: (t) => [
    note(lerp(990, 1320, t), 0, 0.05, 0.3, 'square'),
    note(lerp(1320, 1760, t), 0.05, 0.09, 0.3, 'square'),
  ],
  pickupWeapon: () => [
    { osc: 'triangle', f0: 330, f1: 660, dur: 0.1, gain: 0.6 },
    note(660, 0.08, 0.12, 0.4, 'square'),
  ],
  heal: () => [
    { osc: 'sine', f0: 520, f1: 780, dur: 0.25, gain: 0.5, attack: 0.03 },
    { osc: 'sine', f0: 780, f1: 1040, dur: 0.25, gain: 0.3, at: 0.08, attack: 0.03 },
  ],
  // 망치질 두 번.
  build: () => [
    { noise: 'lowpass', f0: 1600, f1: 500, dur: 0.06, gain: 0.8 },
    { osc: 'sine', f0: 260, f1: 190, dur: 0.08, gain: 0.6 },
    { noise: 'lowpass', f0: 1600, f1: 500, dur: 0.06, gain: 0.7, at: 0.1 },
    { osc: 'sine', f0: 300, f1: 220, dur: 0.08, gain: 0.5, at: 0.1 },
  ],
  structureDown: () => [
    { noise: 'lowpass', f0: 1000, f1: 110, dur: 0.45, gain: 1 },
    { osc: 'sine', f0: 110, f1: 40, dur: 0.35, gain: 0.8 },
  ],
  coreHit: () => [
    { osc: 'sine', f0: 90, f1: 50, dur: 0.25, gain: 0.9 },
    { osc: 'triangle', f0: 620, f1: 590, dur: 0.22, gain: 0.3 },
  ],
  // 고지 진행음. 진행도만큼 한 옥타브 올라간다 — 보지 않아도 얼마 남았는지 안다.
  captureTick: (t) => [note(440 * 2 ** t, 0, 0.09, 0.6, 'sine')],
  captureTickEnemy: (t) => [note(294 * 2 ** t, 0, 0.09, 0.6, 'triangle')],
  // tone 1 = 우리 팀(장조 팡파르), 0 = 남의 팀(단조 세 음).
  // 우리 팀 점령은 이 게임에서 제일 큰 순간이라 승리음(victory)보다도 길다 — 북 + 나팔 + 화음.
  capture: (t) => (t >= 0.5
    ? [
      { noise: 'lowpass', f0: 600, f1: 80, dur: 0.35, gain: 0.8 },
      note(523, 0, 0.1, 0.5, 'square'), note(523, 0.1, 0.1, 0.5, 'square'),
      note(659, 0.2, 0.1, 0.5, 'square'), note(784, 0.3, 0.55, 0.5, 'square'),
      note(1047, 0.3, 0.7, 0.35), note(659, 0.3, 0.7, 0.3), note(392, 0.3, 0.7, 0.3, 'sawtooth'),
      { noise: 'highpass', f0: 6000, f1: 3000, dur: 0.5, gain: 0.25, at: 0.3 },
    ]
    : [note(392, 0, 0.12), note(466, 0.12, 0.12), note(587, 0.24, 0.35)]),
  captureLost: () => [
    { osc: 'sawtooth', f0: 440, f1: 220, dur: 0.4, gain: 0.3 },
    { osc: 'triangle', f0: 330, f1: 165, dur: 0.4, gain: 0.5, at: 0.1 },
  ],
  // 봉쇄벽이 무너진다. 땅울림 위에 뿔나팔 5도.
  combatStart: () => [
    { noise: 'lowpass', f0: 500, f1: 60, dur: 1.0, gain: 1, attack: 0.02 },
    { osc: 'sawtooth', f0: 196, f1: 196, dur: 0.6, gain: 0.22, attack: 0.08 },
    { osc: 'sawtooth', f0: 294, f1: 294, dur: 0.6, gain: 0.18, attack: 0.08 },
  ],
  roundEnd: () => [note(523, 0, 0.15), note(392, 0.15, 0.3)],
  victory: () => [note(523, 0, 0.12), note(659, 0.12, 0.12), note(784, 0.24, 0.12), note(1047, 0.36, 0.45)],
  defeat: () => [note(392, 0, 0.2), note(370, 0.2, 0.2), note(311, 0.4, 0.55)],
  // 내가 눕혔다. 피격음(둔탁)과 겹쳐도 들리게 높은 종소리 두 겹 + 동전.
  kill: () => [
    { osc: 'sine', f0: 140, f1: 50, dur: 0.18, gain: 0.8 },
    note(1319, 0.02, 0.12, 0.45, 'square'),
    note(1976, 0.08, 0.22, 0.4, 'triangle'),
  ],
  // 연속 처치. 단계가 오를수록 시작음이 높아진다(2단 → 5단 이상, 장3도씩).
  streak: (t) => {
    const f = 523 * 2 ** t;
    return [
      note(f, 0, 0.08, 0.45, 'square'), note(f * 1.26, 0.08, 0.08, 0.45, 'square'),
      note(f * 1.5, 0.16, 0.3, 0.45, 'square'), note(f * 2, 0.16, 0.35, 0.3),
    ];
  },
  // 심장 박동(쿵-쿵). 점령 마지막 3초. 저음 사인 두 번이라 다른 소리를 덮지 않는다.
  heartbeat: () => [
    { osc: 'sine', f0: 90, f1: 45, dur: 0.12, gain: 1 },
    { osc: 'sine', f0: 80, f1: 40, dur: 0.14, gain: 0.75, at: 0.17 },
  ],
};
