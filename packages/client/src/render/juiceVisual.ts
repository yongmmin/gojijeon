/**
 * 손맛(juice) 숫자 — 피격 멈칫, 처치 파편, 연속 처치, 고지 점령 절정.
 *
 * visualConfig.ts가 300줄에 닿아 갈라 둔 것이다(pixelVisual.ts와 같은 사정).
 * 바깥에서는 언제나 visualConfig에서 가져다 쓴다. 전부 화면 연출이라 바꿔도
 * 판정은 1틱도 움직이지 않는다 — 서버 시뮬레이션 시간은 여기서 절대 건드리지 않는다.
 *
 * CrazyGames 심사에서 "때리고 죽이고 고지를 먹어도 밋밋하다"로 반려되어 생겼다.
 */

/** 피격. 한 대가 체력의 8%라 화면이 대신 "세게 맞았다"를 말해야 한다. */
export const HIT_JUICE = {
  /**
   * 맞은 몸이 그 자리에 멈칫하는 시간(ms). 그리기용 자세만 붙잡고 서버 위치는 그대로다.
   * 풀리면 보간이 밀려난 자리(서버 넉백)까지 한 번에 따라가 "튕겨 나갔다"로 보인다.
   * 90ms 넘게 잡으면 연타 중 상대가 순간이동하는 것처럼 읽혔다.
   */
  victimStopMs: 60,
  /**
   * 흔들림 = 기본 + 피해 × 계수, 상한까지. 예전엔 피해와 무관하게 고정이라
   * 곡괭이(8)와 창(30)이 똑같이 흔들렸다 — 무거운 한 방이 무겁지 않았다.
   */
  hurtShakeBase: 3,
  hurtShakePerDmg: 0.18,
  attackShakeBase: 1.5,
  attackShakePerDmg: 0.08,
  /** 이 위로는 조준이 흔들려 다음 한 방을 못 맞힌다. */
  shakeMaxPx: 10,
  /** 이 피해 이상이면 숫자를 한 단 크게(도트 한 칸 +1px). 창 한 방 언저리. */
  bigHitDmg: 20,
} as const;

/** 처치. 몸이 도트 조각으로 부서지고, 죽인 사람 쪽으로 금빛이 튄다. */
export const KILL_VIS = {
  /** 몸 조각 수와 수명. 조각은 중력으로 떨어져 바닥에 흩어진다. */
  shardCount: 22,
  shardLifeMs: 900,
  shardSpeed: 190,
  /** 금빛 반짝이(동전) 수. 내가 죽였을 때만 두 배. */
  sparkleCount: 6,
  sparkleLifeMs: 700,
  coin: '#fbbf24',
  coinLight: '#fde68a',
} as const;

/**
 * 연속 처치(멀티킬). 같은 사람이 직전 처치로부터 windowMs 안에 또 죽이면 한 단 오른다.
 *
 * 창은 8초다. 총 게임의 4초를 그대로 가져오면 여기서는 거의 안 뜬다 — 체력 100에
 * 곡괭이 8이라 한 사람을 눕히는 데만 3~5초가 걸린다. 12초로 늘리면 "따로 싸운 두 번"
 * 까지 묶여 말이 과장된다. 죽으면 끊긴다(죽고 살아나서 이은 것은 연속이 아니다).
 */
export const STREAK = {
  windowMs: 8000,
  /** 이 단계부터 알린다. 1은 그냥 처치다. */
  minLevel: 2,
  /** 남의 연속 처치 한 줄이 떠 있는 시간과 동시에 보이는 최대 줄 수. */
  feedLifeMs: 3200,
  feedMax: 3,
} as const;

/** 고지 점령의 절정. 이 게임에서 제일 큰 순간이라 화면 전체가 반응한다. */
export const CLIMAX = {
  /**
   * 카메라 줌 펀치: 빠르게 확 당겼다가(punchInMs) 천천히 돌아온다(punchOutMs).
   * 줌이 0.5 단위에서 벗어나는 짧은 순간만 도트가 살짝 번진다 — 순간이라 감수한다.
   */
  punchAmp: 0.1,
  punchInMs: 90,
  punchOutMs: 520,
  /** 남끼리 주고받은 점령은 이 비율로만 반응한다. 딴 데서 싸우는 중일 수 있다. */
  otherScale: 0.35,
  /** 화면 전체 번쩍임. 금색 = 내가 먹음, 붉은색 = 빼앗김. */
  flashAlpha: 0.42,
  flashMs: 650,
  gold: '#fbbf24',
  lost: '#ef4444',
  /** 꽃가루 수·수명·퍼지는 속도. 폭죽은 고지 둘레 몇 곳에서 시차를 두고 터진다. */
  confettiCount: 70,
  confettiLifeMs: 1800,
  confettiSpeed: 260,
  fireworks: 4,
  fireworkGapMs: 180,
  fireworkSparks: 26,
  /** 왕관이 떨어지는 높이·시간, 머무는 시간. 깃발은 원래 있으니 왕관은 순간에만. */
  crownDropPx: 120,
  crownDropMs: 420,
  crownHoldMs: 1600,
  crownFadeMs: 400,
  crownScale: 2,
  /**
   * 마지막 몇 초를 세는가. 3초 — 사운드 진행음이 1초에 한 번이라 심장 박동 셋,
   * 숫자 셋이 박자를 맞춘다. 5초는 너무 일찍부터 긴장시켜 정작 끝이 안 무겁다.
   */
  countdownSec: 3,
  /** 카운트다운 숫자 도트 한 칸(px)과 고지 위로 띄우는 높이. */
  countdownPx: 7,
  countdownLift: 92,
  /** 바뀌는 순간 한 단 커졌다가 돌아오는 시간(ms). */
  countdownPopMs: 220,
  /** 조여드는 링: 반경 → 게이지 링까지 좁혀진다. 맥박마다 한 번 굵어진다. */
  ringWidth: 4,
  ringBeatMs: 1000,
} as const;

/** 한꺼번에 살아 있는 파티클 상한. 8인 난전 + 점령 폭죽이 겹쳐도 1080p 노트북에서 버틴다. */
export const PARTICLE_CAP = 700;
