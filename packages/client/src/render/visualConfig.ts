/**
 * 순수 시각 상수만 사는 곳.
 *
 * 게임 밸런스 숫자는 단 하나도 여기 오지 않는다 — 그건 전부 @gojijeon/shared의
 * balance.ts 소관이다. 여기 있는 값은 바꿔도 게임 규칙이 달라지지 않는 것들뿐이다.
 */
export const VIS = {
  /** 카메라가 목표를 따라가는 비율(초당 감쇠). 1에 가까울수록 즉시 붙는다. */
  cameraLerpPerSec: 12,
  /** 관전 자유 이동 속도(px/s). */
  freeCamSpeed: 900,

  /** 플레이어 이름표 폰트. 내 이름만 한 단계 굵고 크게 쓴다. */
  nameFont: '600 11px system-ui, sans-serif',
  nameFontStrong: '700 12px system-ui, sans-serif',
  hudFont: '11px system-ui, sans-serif',
  damageFont: '700 14px system-ui, sans-serif',

  /** 이름표 알약. */
  nameTag: { padX: 6, padY: 2, height: 16, radius: 6, gap: 14, botAlpha: 0.38 },

  /** 내 캐릭터 표식(발밑 링 + 머리 위 마커). 마커 높이는 charAnim.overheadLayout이 정한다. */
  self: {
    ringGap: 4,
    ringWidth: 2.5,
    bobAmp: 3,
    bobPeriodMs: 1100,
  },

  /** HP 바 크기. */
  hpBarWidth: 30,
  hpBarHeight: 4,

  /** 파티클 수명(ms). */
  particleLifeMs: 420,
  ringLifeMs: 320,
  dustLifeMs: 520,
  damageTextLifeMs: 780,
  flashLifeMs: 180,
  /** 이벤트 하나가 만드는 파편 수. */
  burstCount: 8,
  burstSpeed: 130,

  /** 미니맵(화면 우상단). */
  minimap: { size: 168, margin: 12, alpha: 0.9 },

  /** 스냅샷 버퍼가 들고 있는 최대 과거(ms). */
  snapshotHistoryMs: 1000,

} as const;

/**
 * 도트 그림 밖에서 쓰는 재질색. 무기·소품의 재질색은 각 도트 팔레트(pixel/*Pixels.ts)에 있다 —
 * 그림과 색이 한 파일에 있어야 고칠 때 둘이 따로 놀지 않는다.
 */
export const MATERIAL = {
  /** 던진 폭탄 심지 불꽃. */
  spark: '#fde68a',
} as const;

export const WEAPON_VIS = {
  /** 캐릭터 중심에서 손까지. 몸통 밖으로 나와야 무기가 몸에 묻히지 않는다. */
  handGap: 3,
  /**
   * 바닥 드롭 배율. 0.5 또는 1만 쓴다 — 그 사이 값은 아트 픽셀이 들쭉날쭉한 폭으로 찍힌다.
   * 0.5(아트 1칸 = 1px)는 1080p에서 단검이 점으로 보여 1을 골랐다.
   */
  dropScale: 1,
  dropBobPx: 2,
  dropBobMs: 1700,
} as const;

/**
 * 휘두르기 모션의 모양만 정한다 — 타이밍은 전부 서버 값(windup/recoverTicks)에서 온다.
 * 여기 숫자를 바꿔도 판정 시점은 1틱도 움직이지 않는다.
 */
export const SWING = {
  /** 후딜 중 앞으로 터져 나가는 구간의 비율. 짧을수록 타격이 날카롭다. */
  strikeRatio: 0.32,
  /** 근접 휘두름이 훑는 각도(rad)의 하한·상한. halfArc가 이 사이로 사상된다. */
  arcMin: 0.6,
  arcMax: 1.9,
  /** 되돌아오는 각이 전체에서 차지하는 비율(나머지는 앞으로 나간다). */
  backRatio: 0.62,
  /** 최대 전진 거리는 사거리의 이 비율. */
  thrustRatio: 0.34,
  /** 선딜에 뒤로 당기는 양(전진 거리 기준). */
  windupPull: 0.42,
  /** 활을 쏜 직후 뒤로 밀리는 거리(px). */
  bowRecoil: 7,
  /**
   * 원거리 무기가 "당겨서 쏘는 것"인지 "손목으로 뿌리는 것"인지의 경계(틱).
   * 선딜이 이보다 짧으면 겨눌 새가 없다는 뜻이라 뿌리는 동작으로 그린다 —
   * 무기 id가 아니라 레지스트리 수치로 갈리므로 새 원거리 무기도 알아서 맞는 자세가 된다.
   */
  flickWindupTicks: 5,
  /** 던지는 팔이 앞으로 나가는 거리(px). */
  throwPush: 13,
  /** 방패를 밀어내는 거리(px). */
  shieldPush: 9,
  /** 궤적 잔상이 사라지는 기울기. 클수록 빨리 사라진다. */
  trailFade: 1.15,
} as const;

/** 구급품. 회복량·확률은 balance.ts 소관이고 여기 있는 건 생김새뿐이다. */
export const HEALTH_VIS = {
  cross: '#ef4444',
  /** 후광 반지름(px). 상자는 작아도 후광으로 눈에 띈다. */
  glowPx: 17,
  pulseMs: 1100,
  bobPx: 2,
  /** 화면 밖 구급품을 가리키는 범위(px)와 화면 가장자리에서 띄우는 여백. */
  compassRange: 520,
  compassInset: 34,
  /** 회복 텍스트·링 색. */
  heal: '#4ade80',
} as const;

/** 피격 피드백. 한 대가 체력의 8%뿐이라, 숫자 말고 화면이 때렸다고 말해야 한다. */
export const HIT_VIS = {
  /** 맞은 몸이 번쩍이는 시간(ms). 길면 난전에서 계속 하얗다. */
  bodyFlashMs: 110,
  /** 줄어든 체력을 잔상으로 남겼다가 따라오게 하는 시간(ms). */
  hpGhostMs: 480,
  /** 잔상이 붙어 있는 동안 체력바를 굵게. */
  hpBarBoost: 3,
  /** 깎여 나간 구간의 색. */
  hpGhost: '#fca5a5',
  /** 데미지 숫자 크기와 튀어 오르는 속도(px/s). */
  damageFontBig: '800 19px system-ui, sans-serif',
  damagePopSpeed: 60,
  /** 내가 맞았을 때 화면 가장자리 붉은 비네트의 최대 진하기. */
  vignetteAlpha: 0.5,
  /** 이 비율 아래면 상시 은은한 맥동 비네트. */
  lowHpRatio: 0.3,
  lowHpAlpha: 0.3,
  lowHpPulseMs: 1400,
} as const;

/**
 * 붕괴 구역.
 *
 * 색은 피격(붉은색)과 절대 겹치면 안 된다 — 둘 다 붉으면 "맞고 있는 건지 구역
 * 밖인지"를 구분할 수 없는데 대처가 정반대다(싸운다 vs 달린다). 자홍은 팀색·
 * 무기색·타일색 어디에도 쓰이지 않는다.
 */
export const ZONE_VIS = {
  color: '#d946ef',
  /** 경계 바깥을 덮는 기본 진하기. 지형이 보이되 "여기 서 있으면 안 된다"가 남는 선. */
  outsideAlpha: 0.1,
  /** 경계선 굵기와, 안쪽으로 깔아 벽처럼 보이게 하는 빛의 굵기. */
  edgeWidth: 4,
  glowWidth: 26,
  /** 좁아지는 중에만 쓰는 회전 빗금. */
  dash: [22, 14] as readonly number[],
  pulseMs: 900,

  /** 내가 밖에 있을 때의 화면 가장자리 경고. */
  warnAlpha: 0.34,
  warnText: '구역 밖 — 안으로!',
  warnFont: '800 30px system-ui, sans-serif',
  /** 위아래 띠에만 빗금을 넣는다. 화면 전체에 치면 아무것도 안 보인다. */
  stripeBand: 54,
  stripeWidth: 10,
  stripeGap: 26,
  /** 방향 화살표 크기와 화면 중앙에서 띄우는 높이, 그 위 문구까지의 거리.
      셋 다 내 캐릭터(화면 한가운데)를 가리지 않도록 위로만 쌓는다. */
  arrowSize: 30,
  arrowLift: 76,
  textRise: 48,
} as const;

/** 고지(맵 중앙 상징물). 색은 팀색과 타일 레지스트리에서 오고 여기엔 크기만 둔다. */
export const OUTPOST_VIS = {
  /** 상징물(오벨리스크) 크기. 밟고 서는 칸이므로 타일보다 조금 넘겨도 된다. */
  monumentW: 15,
  monumentH: 38,
  /** 점령 게이지 링 반지름과 두께. */
  gaugeRadius: 30,
  gaugeWidth: 5,
  /** 경합 중 점멸 주기(ms). */
  contestBlinkMs: 420,
  /** 중립일 때의 색. 팀색과 절대 헷갈리면 안 되는 회색. */
  neutral: '#94a3b8',
  /** 경합 경고색. */
  contest: '#f87171',
  /** 점령 반경 원의 진하기. */
  fieldAlpha: 0.07,
  /** 미니맵 위 고지 표식 한 변(px). */
  minimapMark: 7,
  /** 빛기둥 높이·폭과 숨 주기. */
  beamH: 150,
  beamW: 18,
  beamMs: 1700,
  /** 반경 안쪽에서 바깥으로 퍼지는 맥동 링 주기. */
  ringMs: 1800,
  /** 떠오르는 불티 수·주기·높이. */
  sparkCount: 16,
  sparkMs: 2000,
  sparkRise: 70,
  /** 깃발 펄럭임 한 장(ms). */
  flagFrameMs: 260,
  /** 점령 게이지 칸 수. 매끈한 호 대신 칸으로 끊어야 도트 화면에 맞는다. */
  gaugeSegments: 24,
} as const;

/**
 * 도트의 기준. 타일 16 아트픽셀 = 월드 32px(TILE). 아트 픽셀 하나를 월드 2px로 그린다.
 * 이 값을 바꾸면 모든 도트가 같은 비율로 커진다 — 그림마다 크기를 따로 적지 않는다.
 */
export const PIXEL = { scale: 2 } as const;

/** 캐릭터. 히트박스(balance.ts의 PLAYER.radius)는 여기서 절대 정하지 않는다. */
export const CHAR_VIS = {
  /**
   * 발바닥이 히트박스 중심에서 아래로 몇 px인가.
   * 히트박스 원이 다리·몸통을 덮고 그림자가 발밑에 오도록 잡았다. 0으로 두면(발 = 중심)
   * 원의 아래 절반이 빈 바닥이 되어 "발밑을 스쳤는데 맞았다"가 생긴다.
   */
  footY: 9,
  /** 발밑 그림자 세로 반지름. 가로는 히트박스 반지름 — 그림자가 곧 맞는 범위다. */
  shadowRy: 4.5,
  /** 걷기 한 박자(ms). 네 박자가 한 걸음 주기다. */
  stepMs: 115,
  /** 숨 주기와 그중 머리가 내려와 있는 비율. */
  breathMs: 1500,
  breathHold: 0.38,
  /** 이 속도(px/s)를 넘으면 걷는다. 보간 떨림(수 px/s)보다 확실히 커야 한다. */
  walkSpeedMin: 30,
  speedSmoothMs: 70,
  /** cos(aim)이 이 안쪽이면(거의 위·아래) 좌우를 뒤집지 않는다. */
  faceDeadZone: 0.2,
  /** 부활 등장 길이와 떨어지는 높이. */
  spawnMs: 340,
  spawnDropPx: 30,
  /** 스프라이트·체력바·이름표·표식 사이 간격. */
  overheadGap: 3,
  /** 접속이 끊긴 사람. */
  disconnectedAlpha: 0.45,
} as const;

/** 지형 도트. 단위는 아트 픽셀(타일 한 변 = 16). */
export const TILE_VIS = {
  /** 아래가 트인 벽이 보여 주는 앞면 높이. 크면 벽이 높아 보이지만 윗면 무늬가 줄어든다. */
  wallFace: 4,
  /** 위에 벽이 있는 바닥 맨 위 몇 줄의 그림자(줄마다 검정 진하기). */
  floorShadow: [0.42, 0.26, 0.12] as readonly number[],
  /** 옆에 벽이 있는 바닥 가장자리 그늘. */
  sideShadow: 0.18,
  /** 금 간 단계마다 더해지는 어둡기. */
  crackDarken: 0.1,
  /** energy 칸의 숨(가산 합성 진하기와 주기). */
  energyBase: 0.02,
  energyAmp: 0.08,
  energyMs: 1500,
  /** 광맥 반짝임 주기(ms, 칸마다 0~900ms 더 어긋남)와 그중 빛나는 비율. */
  glintMs: 2200,
  glintOn: 0.22,
} as const;

/**
 * 타격감. 전부 클라 시각 효과이고 시뮬레이션 시간은 1틱도 건드리지 않는다.
 * 흔들림은 크거나 길면 조준이 불가능해지므로 한 뼘씩만.
 */
export const FX_VIS = {
  /** 내가 맞았을 때. */
  hurtShakePx: 5,
  hurtShakeMs: 220,
  /** 내가 때렸을 때 — 맞은 쪽보다 훨씬 작게. 손맛만. */
  attackShakePx: 2,
  attackShakeMs: 90,
  /** 고지 점령·빼앗김. 이 게임에서 제일 큰 사건이다. 멀리 있으면 줄인다. */
  captureShakePx: 9,
  captureShakeMs: 460,
  captureShakeNear: 700,
  captureShakeFarScale: 0.35,
  /** 폭발: 폭발 반경의 몇 배까지 흔들리는가. */
  blastShakePx: 7,
  blastShakeMs: 300,
  blastShakeReach: 5,
  /** 고지 장식 세기: 가장 가까운 사람이 반경×near 안이면 최저, ×far 밖이면 최대. */
  decoMin: 0.22,
  decoNear: 0.7,
  decoFar: 1.8,
  /** 곡괭이질 한 번에 튀는 흙 조각. */
  chipCount: 4,
  chipLifeMs: 360,
  /** 죽을 때 피어오르는 연기. */
  smokeCount: 9,
  smokeLifeMs: 900,
  /** 도트 숫자: 글꼴 한 칸 = 월드 몇 px. 큰 숫자는 피격·회복, 작은 숫자는 자원. */
  digitPx: 3,
  digitPxSmall: 2,
  /** 점령 순간의 빛 폭발 반지름과 길이. */
  captureFlashR: 220,
  flashLifeMs: 380,
} as const;

/**
 * 조명. 어둠은 지형에만 깔린다(lightLayer) — 캐릭터·투사체는 절대 어두워지지 않는다.
 * 가독성이나 성능이 문제면 enabled만 끄면 된다. 다른 코드는 이 값에 기대지 않는다.
 */
export const LIGHT_VIS = {
  enabled: true,
  /** 지형을 덮는 어둠의 진하기. "약간"이어야 한다 — 파낼 벽이 안 보이면 게임이 안 된다. */
  darkness: 0.36,
  /** 어둠 캔버스 해상도(화면 대비). 0.5면 아트 픽셀과 같은 2px 계단. */
  resolution: 0.5,
  /** 빛 반지름(px). 내 빛을 조금 크게 — 내 주변 지형이 제일 잘 보여야 한다. */
  playerR: 120,
  selfR: 170,
  fireR: 110,
  outpostR: 230,
  /** 화톳불·고지 색을 덧입히는 진하기. */
  tintAlpha: 0.16,
} as const;

/** 건물·코어. */
export const STRUCT_VIS = {
  /** 소속 꺾쇠 한 변 길이(px). */
  bracket: 9,
  /** 화톳불 불꽃 한 장의 길이(ms). */
  flameFrameMs: 120,
} as const;

/** 팀 색. 팀 번호를 인덱스로 돌려 쓴다 — 팀 수가 늘어도 코드를 고칠 필요가 없다. */
export const TEAM_COLORS: readonly string[] = [
  '#60a5fa', '#f87171', '#a3e635', '#fbbf24',
  '#c084fc', '#4fd1c5', '#fb923c', '#f472b6',
];
