/**
 * 도트 개편에서 생긴 시각 상수 — 아트 픽셀 배율, 캐릭터, 지형, 타격감, 조명, 건물.
 *
 * visualConfig.ts가 300줄을 넘어 갈라 둔 것일 뿐, 바깥에서는 언제나 visualConfig에서
 * 가져다 쓴다(그쪽이 다시 내보낸다). 게임 밸런스 숫자는 여기에도 하나도 없다.
 */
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
  /**
   * 앞손 위치: 몸 중심에서 옆으로, 발바닥에서 위로(월드 px). 몸통 그림의 S 칸이다.
   * 무기는 여기를 축으로 돈다. 예전에는 히트박스 중심(배꼽)에서 돌아서, 키가 커진
   * 도트 캐릭터 옆 허공에 무기가 떠 있는 것처럼 보였다.
   */
  handX: 9,
  handY: 13,
  /** 발밑 그림자 세로 반지름. 가로는 히트박스 반지름 — 그림자가 곧 맞는 범위다. */
  shadowRy: 4.5,
  /** 걷기 한 박자(ms). 네 박자가 한 걸음 주기다. 거리를 모를 때만 쓴다. */
  stepMs: 115,
  /**
   * 걷기 한 박자에 가는 거리(px). 기본 속도(168px/s)로 stepMs만큼 간 거리라,
   * 맨손 기준으로는 예전과 같은 박자이고 빠른 무기를 들면 다리가 빨라진다.
   */
  stridePx: 19,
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
  /** 내가 맞았을 때 흔들리는 길이. 세기는 피해에 비례한다(juiceVisual.ts HIT_JUICE). */
  hurtShakeMs: 220,
  /** 내가 때렸을 때 — 맞은 쪽보다 훨씬 짧게. 손맛만. */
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
  // 0.36이었다. 밝은 팔레트와 함께 내렸다 — 어둠이 화면 인상을 '칙칙함'으로 만들었다.
  darkness: 0.2,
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
