/**
 * 순수 시각 상수만 사는 곳.
 *
 * 게임 밸런스 숫자는 단 하나도 여기 오지 않는다 — 그건 전부 @gojijeon/shared의
 * balance.ts 소관이다. 여기 있는 값은 바꿔도 게임 규칙이 달라지지 않는 것들뿐이다.
 */
export const VIS = {
  /** 카메라가 목표를 따라가는 비율(초당 감쇠). 1에 가까울수록 즉시 붙는다. */
  cameraLerpPerSec: 12,
  /**
   * 화면 높이에 타일이 대략 몇 칸 보이게 확대하는가(render/camera.ts zoomFor).
   * 작게 잡으면 캐릭터가 커지지만 앞이 안 보인다. 최소 1배 — 작은 화면을
   * 더 줄이지는 않는다(800×450에서 14칸이 이미 빠듯하다).
   */
  // 18이었다. 포털 기본 창(907×510)에서 캐릭터가 30px 남짓이라 '작고 밋밋하다'는 인상을 줬다.
  // 12면 같은 창에서 1.5배로 그려진다(줌은 0.5 단위로 끊는다 — 도트가 뭉개지지 않게).
  camera: { tilesTall: 12, minZoom: 1, maxZoom: 3 },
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

  /** 미니맵(화면 우상단). size는 넓은 화면에서의 한 변 = 상한. 실제 값은 minimapLayout(). */
  minimap: { size: 168, margin: 12, alpha: 0.9 },

  /** 스냅샷 버퍼가 들고 있는 최대 과거(ms). */
  snapshotHistoryMs: 1000,

} as const;

/** 미니맵 한 변이 짧은 변에서 차지하는 비율과 그 하한. */
const MINIMAP_SHORT_RATIO = 0.34;
const MINIMAP_MIN_PX = 92;
/**
 * 터치 기기의 우상단 버튼 줄(무기표·메뉴).
 *
 * 미니맵은 이 줄 **아래**에서 시작해야 한다. 예전에는 "버튼 높이 + 여백을 넉넉히"
 * 어림한 40px 상수였는데, 실제 버튼은 top 10 + 높이 48 = 아래끝 58이라 미니맵
 * (top 52)의 위쪽 6px을 덮었다. 어림한 값은 한쪽이 바뀌는 순간 조용히 틀린다.
 *
 * 그래서 숫자를 여기 한 번만 적고 touchControls가 같은 값을 읽어 버튼을 놓는다.
 * 버튼 크기를 바꿔도 미니맵이 따라 내려온다.
 */
export const TOUCH_TOPBAR = { top: 10, height: 48 } as const;

export interface MinimapBox {
  size: number;
  left: number;
  top: number;
  /** 아래에 무엇을 붙일 수 있는 y(여백 포함). 순위표가 여기서 시작한다. */
  bottom: number;
}

/**
 * 미니맵이 실제로 차지하는 사각형.
 *
 * **크기를 두 곳에서 각자 계산하면 반드시 어긋난다** — 순위표(hud.ts)는 미니맵
 * 아래에 붙으므로 같은 값을 읽어야 한다. 그래서 산수는 여기 하나뿐이다.
 * "터치인가"는 인자로 받는다. 이 파일이 document를 들여다보기 시작하면
 * 순수 상수 모듈이 아니게 되고, 테스트에서 값을 확인할 수도 없어진다.
 *
 * 짧은 변이 494px 이상이면 상한(VIS.minimap.size)에 걸려 데스크톱은 종전과 같다.
 */
export const minimapLayout = (viewW: number, viewH: number, touch: boolean): MinimapBox => {
  const margin = VIS.minimap.margin;
  const short = Math.min(viewW, viewH);
  const size = Math.round(
    Math.min(VIS.minimap.size, Math.max(MINIMAP_MIN_PX, short * MINIMAP_SHORT_RATIO)),
  );
  const top = margin + (touch ? TOUCH_TOPBAR.top + TOUCH_TOPBAR.height : 0);
  return { size, left: viewW - size - margin, top, bottom: top + size + margin };
};

/**
 * 도트 그림 밖에서 쓰는 재질색. 무기·소품의 재질색은 각 도트 팔레트(pixel/*Pixels.ts)에 있다 —
 * 그림과 색이 한 파일에 있어야 고칠 때 둘이 따로 놀지 않는다.
 */
export const MATERIAL = {
  /** 던진 폭탄 심지 불꽃. */
  spark: '#fde68a',
} as const;

export const WEAPON_VIS = {
  /** 손에서 무기 손잡이까지(px). 0이면 주먹 한가운데를 쥔다. */
  armPx: 1,
  /**
   * 바닥 드롭 배율. 0.5 또는 1만 쓴다 — 그 사이 값은 아트 픽셀이 들쭉날쭉한 폭으로 찍힌다.
   * 0.5(아트 1칸 = 1px)는 1080p에서 단검이 점으로 보여 1을 골랐다.
   */
  dropScale: 1,
  dropBobPx: 2,
  dropBobMs: 1700,
} as const;

/**
 * 무기 등급의 드러남(shared/rarity.ts의 reveal 문턱). 어느 등급에 무엇이 붙는지는 레지스트리가,
 * 얼마나 크게 그릴지는 여기가 정한다.
 */
export const RARITY_VIS = {
  /** 바닥 후광 반지름(px)과 맥동 주기. 흔함은 예전처럼 무기 색으로 옅게, 맥동 없이. */
  glowPx: 13,
  glowMs: 1300,
  /**
   * 빛기둥. 고지 빛기둥(150px)보다 확실히 작게 — 고지보다 눈에 띄면 시선이 고지에서 떠난다.
   * 그래도 화면 반 너머에서 "저기 뭔가 좋은 게 있다"가 읽혀야 한다.
   */
  beamH: 84,
  beamW: 10,
  beamMs: 1100,
  /** 기둥 둘레에서 떠오르는 반짝이 수·주기·높이. */
  sparkCount: 6,
  sparkMs: 1400,
  sparkRise: 46,
  /** 손에 든 무기 뒤 후광 반지름(px). 누가 좋은 걸 들었는지가 싸우기 전에 보여야 한다. */
  handGlowPx: 9,
  /** 파낸 순간의 링·번쩍 크기. 등급(0..3)마다 이만큼씩 커진다. */
  revealRingPx: 46,
  revealRingStep: 16,
  revealFlashPx: 70,
  /** 전설 알림은 이 거리(px) 안에서 나왔을 때만 띄운다. 맵 반대편 전설까지 띄우면 매번 화면이 가려진다. */
  announceRangePx: 520,
  /** 파낸 순간 떠오르는 반짝이 수(등급마다 더해진다). */
  revealSparkles: 6,
} as const;

/**
 * 한 칸이 부서지는 순간. 이 게임에서 가장 자주 일어나는 일이라 매번 작은 보상처럼 느껴져야 한다.
 * 싸게 — 파티클 몇 개뿐이고 상태가 없다.
 */
export const DIG_VIS = {
  /** 굵은 덩어리(4px) 수. 가는 먼지만 있으면 "부서졌다"가 아니라 "흩어졌다"로 보인다. */
  chunkCount: 6,
  /** 광석이 나오는 칸에서 떠오르는 동전 반짝이 수. 많이 나오는 칸일수록 더(광석 수의 절반, 상한). */
  coinSparkles: 4,
  coinSparklesMax: 9,
  coinColor: '#fde68a',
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
  /**
   * 몸이 따라 움직이는 거리(px). 선딜에 뒤로 젖혔다가 타격에 앞으로 내딛는다.
   * 무기만 돌고 몸이 가만히 있으면 "막대가 혼자 도는" 그림이 된다.
   */
  leanBack: 2,
  leanForward: 4,
  /**
   * 맞았을 때 휘두르던 무기가 멈칫하는 시간(ms). 화면만 멈추고 판정·위치는 그대로다.
   * 이게 있어야 "베었다"와 "허공을 갈랐다"가 손끝으로 갈린다. 길면 굼떠 보인다.
   */
  hitstopMs: 70,
  /** 타격 순간 실제 판정 범위(부채꼴)를 보여 주는 시간(ms). */
  strikeFlashMs: 240,
  /** 맞음으로 칠 타격 시각과 hit 이벤트 시각의 차(ms). 스냅샷 한두 장 차이를 덮는다. */
  connectWindowMs: 160,
  /** 타격 중 무기 잔상(이전 각도의 무기 그림) 수. */
  ghosts: 2,
  /**
   * 근접 무기를 평소에 치켜드는 각(rad). 커서 쪽으로 일자로 내밀면 막대처럼 뻣뻣하고
   * 곡괭이가 석궁처럼 보였다. 찌르는 무기(부채꼴이 좁은 창)는 이만큼 덜 든다.
   */
  carry: 0.85,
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

export * from './pixelVisual.js';
export * from './juiceVisual.js';

/** 팀 색. 팀 번호를 인덱스로 돌려 쓴다 — 팀 수가 늘어도 코드를 고칠 필요가 없다. */
export const TEAM_COLORS: readonly string[] = [
  '#60a5fa', '#f87171', '#a3e635', '#fbbf24',
  '#c084fc', '#4fd1c5', '#fb923c', '#f472b6',
];
