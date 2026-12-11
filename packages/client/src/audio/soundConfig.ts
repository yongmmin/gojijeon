/**
 * 소리 수치만 사는 곳. render/visualConfig.ts의 소리판이다.
 *
 * 여기 값은 바꿔도 게임 규칙이 달라지지 않는다. 음색의 모양(주파수 곡선)은
 * recipes.ts에, "얼마나 크게·어디까지 들리는가"는 여기에 둔다 — 플레이테스트에서
 * 손대는 것은 거의 언제나 후자다.
 */
import type { CueId } from './cues.js';

export const SOUND = {
  /** 음소거가 아닐 때의 전체 볼륨. 1이면 클리핑 직전까지 간다. */
  masterVolume: 0.55,

  /**
   * 거리 감쇠(월드 px). near 안쪽은 내 발밑 소리처럼 다 들리고, far에서 0이 된다.
   * 화면 반 폭(약 640px)을 조금 넘겨야 "화면 끝에서 싸우는 소리"가 들린다.
   * cull 밖은 아예 합성하지 않는다 — 안 들릴 소리에 노드를 만들 이유가 없다.
   */
  space: {
    nearPx: 160,
    farPx: 1100,
    cullPx: 1100,
    /** 이 거리(px)만큼 옆에 있으면 팬이 끝까지 간다. 대략 화면 반 폭. */
    panWidthPx: 640,
    /** 완전히 한쪽 귀로만 들리면 어색하다. 팬의 최대치. */
    panMax: 0.8,
  },

  mix: {
    /** 같은 소리가 한 프레임에 여러 번이면 하나로 합친다. 합친 개수만큼 이만큼씩(log2) 키운다. */
    mergeBoost: 0.25,
    /** 같은 소리를 다시 낼 수 있는 최소 간격(ms). 봇 여덟이 동시에 파도 드릴 소리가 안 나게. */
    minGapMs: 45,
    /** 동시에 울리는 목소리 상한. 넘으면 새 소리를 버린다 — 오래된 걸 끊으면 딸깍거린다. */
    maxVoices: 24,
  },

  /** 고지 진행음을 몇 등분마다 낼 것인가. 10이면 1초에 한 번(점령 10초 기준). */
  captureSteps: 10,
  /**
   * 점령 끝 몇 칸에 심장 박동을 겹치는가. 3 = 마지막 3초(화면의 3·2·1과 같은 박자).
   * 진행음만으로는 "곧 끝난다"가 귀에 안 왔다 — 음이 올라가는 건 처음부터 계속이라서.
   */
  heartbeatSteps: 3,

  /** 소리별 기본 볼륨(0..1). 감쇠·마스터와 곱해진다. */
  cueGain: {
    swing: 0.35,
    shoot: 0.45,
    throw: 0.4,
    dig: 0.4,
    clank: 0.35,
    tileBreak: 0.5,
    hit: 0.55,
    hurt: 0.75,
    blocked: 0.6,
    explosion: 0.9,
    death: 0.7,
    spawn: 0.35,
    loot: 0.6,
    fanfare: 0.75,
    pickup: 0.5,
    pickupWeapon: 0.55,
    heal: 0.45,
    build: 0.45,
    structureDown: 0.55,
    coreHit: 0.5,
    captureTick: 0.3,
    captureTickEnemy: 0.22,
    capture: 0.7,
    captureLost: 0.7,
    combatStart: 0.8,
    roundEnd: 0.6,
    victory: 0.7,
    defeat: 0.6,
    kill: 0.7,
    streak: 0.75,
    heartbeat: 0.8,
  } satisfies Record<CueId, number>,
} as const;

/** 배경 음악(audio/music.ts). 효과음보다 확실히 뒤에 있어야 타격음이 묻히지 않는다. */
export const MUSIC = {
  /** 마스터 음량에 곱해지는 음악 겹의 음량. */
  volume: 0.32,
  bpm: 112,
} as const;

/** 음소거 상태를 기억하는 localStorage 키. 다른 저장값과 같은 접두어를 쓴다. */
export const MUTE_KEY = 'burrow.muted';
