/**
 * 부트스트랩. 루프 하나, 씬 하나, 소켓 하나.
 *
 * 여기서 하는 일은 넷뿐이다: 캔버스 크기 관리, 서버 메시지를 ClientWorld에 흘려넣기,
 * 방에 들고 나는 사건을 메뉴 상태에 반영하기, 페이즈에 맞는 씬 갈아끼우기.
 */
import { Phase } from '@gojijeon/shared';
import { audio } from './audio';
import { Connection, type ConnStatus } from './net/connection';
import { ClientWorld } from './net/clientWorld';
import { SnapshotBuffer } from './net/snapshotBuffer';
import { InputController } from './input/inputController';
import { TouchControls } from './input/touchControls';
import { GameScene } from './scenes/gameScene';
import { MenuScene } from './scenes/menuScene';
import type { Scene, SceneContext } from './scenes/scene';
import { applyDeviceClasses, isTouch, onViewportChange } from './device';
import { bootMenu } from './ui/menu/menuState';
import { mountOrientationGate } from './ui/mobileGate';
import { Overlay } from './ui/overlay';
import { bootPlatform } from './platform';
import { GAME_NAME, initLang, lang, loc, t } from './i18n';

/**
 * 포털 SDK부터 띄운다. 기기 종류(터치 여부)·언어·계정 이름을 포털이 알려 주므로
 * 그 전에 화면을 짜면 두 번 짜게 된다. init은 실패해도 resolve 하므로 여기서 멈추지 않는다.
 */
const platform = await bootPlatform();
// 언어는 포털이 뜬 다음에야 안다. 그 전에 그린 문장이 하나라도 있으면 그것만 다른 언어가 된다.
// 빌드가 언어를 정했으면(itch.io) 그게 브라우저 언어보다 앞선다. 웹 플랫폼의 locale은 브라우저 언어라
// 한국어 브라우저에서는 한국어로 뜨는데, itch 이용자는 대부분 영어권이다. 사용자가 고른 언어는 여전히 먼저다.
initLang(import.meta.env.VITE_LANG || platform.locale);
document.documentElement.lang = lang();
document.title = loc(GAME_NAME);
const defaultName =
  (await platform.userName()) ?? t('menu.defaultName', { n: Math.floor(1000 + Math.random() * 9000) });

const canvas = document.getElementById('game');
const uiRoot = document.getElementById('ui');
if (!(canvas instanceof HTMLCanvasElement) || !uiRoot) throw new Error('index.html is missing #game or #ui');
const ctx2d = canvas.getContext('2d');
if (!ctx2d) throw new Error('Canvas 2D is not available in this browser');

const world = new ClientWorld();
const buffer = new SnapshotBuffer();
const input = new InputController();
const view = { w: window.innerWidth, h: window.innerHeight };
const stats = { rttMs: 0, fps: 60 };

/** 메뉴 상태는 씬보다 오래 산다 — 게임에 들어갔다 나와도 이름과 마지막 사유가 남아야 한다. */
const { state: menuState, autoJoinCode } = bootMenu(defaultName);
/** 새로고침 복귀 시도 중인가. 이 시도가 실패하면 사유 없이 조용히 메뉴로 돌아간다. */
let silentRejoin = autoJoinCode !== null;

/** 연결 상태 오버레이는 씬보다 위에 있어야 하므로 main이 직접 들고, z-index로 맨 앞에 둔다. */
const connOverlay = new Overlay();
connOverlay.root.style.zIndex = '50';
uiRoot.append(connOverlay.root);

/** 방에서 튕겨 나온 뒤 남은 상태를 그대로 두면 메뉴 뒤로 죽은 맵이 계속 비친다. */
const dropRoom = (): void => {
  world.reset();
  buffer.clear();
};

const conn = new Connection({
  onMessage: (m) => {
    const now = performance.now();
    switch (m.t) {
      case 'welcome':
        silentRejoin = false;
        world.applyWelcome(m);
        buffer.clear();
        buffer.push(m.snapshot, now);
        break;
      case 'reset':
        world.applyReset(m);
        break;
      case 'snapshot':
        world.applySnapshot(m.s);
        buffer.push(m.s, now);
        conn.noteAck(m.s.ack, now);
        break;
      case 'lobby':
        world.applyLobby(m);
        break;
      case 'denied':
        dropRoom();
        // 사용자가 직접 누른 시도만 사유를 보여 준다. 자동 복귀 실패는 소음일 뿐이다.
        if (silentRejoin) menuState.toStart(null);
        else menuState.fail(t(`deny.${m.reason}`, m.params));
        silentRejoin = false;
        break;
      case 'left':
        dropRoom();
        silentRejoin = false;
        menuState.toStart(m.reason ? t(`left.${m.reason}`) : null);
        break;
      case 'ping':
        // Connection이 이미 pong으로 답했다.
        break;
    }
  },
  onStatus: (status, attempt) => renderConnOverlay(status, attempt),
  onRtt: (rtt) => {
    stats.rttMs = rtt;
  },
});

const sceneCtx: SceneContext = { canvas, uiRoot, conn, world, buffer, input, view, stats };

/**
 * 손가락이 주 입력인 기기에서만 조작 위젯을 붙인다.
 * 데스크톱에서는 만들지도 않으므로 DOM도 이벤트도 늘지 않는다.
 */
const touch = isTouch() ? new TouchControls() : null;
if (touch) {
  touch.setVisible(false);
  uiRoot.append(touch.root);
  input.setTouchSource(touch);
}
mountOrientationGate(uiRoot);

let scene: Scene | null = null;
let sceneKind: 'menu' | 'game' | null = null;

/** welcome(=지형)을 받기 전에는 게임 씬으로 넘어가지 않는다. 빈 맵을 그리는 것보다 메뉴가 낫다. */
const wantedScene = (): 'menu' | 'game' =>
  world.youId >= 0 && world.snapshot && world.snapshot.phase !== Phase.LOBBY ? 'game' : 'menu';

/**
 * 포털에 "지금 놀고 있다"를 알린다. 준비·전투만 플레이이고, 메뉴와 라운드 사이는 쉬는 시간이다.
 * 라운드가 끝나는 순간이 광고를 넣어도 되는 유일한 틈이다 — 전투 중에는 절대 안 된다.
 */
let lastPhase: Phase | null = null;
const syncPlatform = (): void => {
  const phase = sceneKind === 'game' ? (world.snapshot?.phase ?? null) : null;
  platform.setPlaying(!conn.isPaused && (phase === Phase.PREP || phase === Phase.COMBAT));
  audio.setMusic(phase === Phase.PREP || phase === Phase.COMBAT ? 'drive' : 'calm');
  if (phase !== lastPhase && phase === Phase.ROUND_END) {
    // 소리는 광고가 실제로 시작될 때만 끈다(포털 요구). 광고가 안 나오면 끌 일도 없다.
    // 혼자 하기라면 광고 동안 판도 멈춘다 — 라운드 사이 정산 시간보다 광고가 길 수 있다.
    void platform
      .breakForAd(() => {
        audio.suspendForAd();
        conn.setPaused('ad', true);
      })
      .then(() => {
        audio.resumeAfterAd();
        conn.setPaused('ad', false);
      });
  }
  lastPhase = phase;
};

const syncScene = (): void => {
  const want = wantedScene();
  if (want === sceneKind) return;
  scene?.destroy();
  scene = want === 'game' ? new GameScene(sceneCtx) : new MenuScene(sceneCtx, menuState);
  sceneKind = want;
  // 조이스틱을 메뉴 위에 띄워 두면 이름 칸을 가린다. 씬 종류를 아는 곳이 여기뿐이라
  // 씬에게 터치 위젯을 알리는 대신 이쪽에서 껐다 켠다(결합이 한 방향으로만 남는다).
  touch?.setVisible(want === 'game');
};

function renderConnOverlay(status: ConnStatus, attempt: number): void {
  // 서버 연결 이야기는 서버 방에 들어가려 할 때만 한다. 혼자 하기는 서버를 쓰지 않고,
  // 메뉴에서는 아직 서버가 필요 없다 — 서버가 죽어 있어도 첫 화면이 경고로 덮이면 안 된다.
  if (status === 'open' || conn.isLocal || !conn.inRoom) {
    connOverlay.hide();
    return;
  }
  if (status === 'connecting' && attempt === 0) {
    connOverlay.show(t('conn.connecting'));
    return;
  }
  connOverlay.show(t('conn.retrying'), t('conn.attempt', { n: attempt }));
}

const resize = (): void => {
  // 고해상도 화면에서 4K 픽셀을 다 칠할 이유는 없다. 2배까지만 따라간다.
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  // innerWidth/innerHeight만으로는 모자란다. iOS에서 주소창이 접히면 실제로 보이는
  // 높이는 늘어나는데 innerHeight는 그 변화를 늦게, 또는 반올림해서 준다. 그 차이만큼
  // 캔버스가 화면보다 크거나 작아지고, 화면↔월드 변환이 어긋나 조준이 손가락에서
  // 몇 px씩 밀린다. visualViewport는 "지금 실제로 보이는 영역"을 그대로 준다.
  const vv = window.visualViewport;
  view.w = vv ? vv.width : window.innerWidth;
  view.h = vv ? vv.height : window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  canvas.style.width = `${view.w}px`;
  canvas.style.height = `${view.h}px`;
};

// 리사이즈 구독을 한 곳으로 모은다 — 회전과 iOS 주소창 접힘은 resize 이벤트만으로는
// 다 잡히지 않고, 기기 클래스와 캔버스 크기는 언제나 같은 순간에 갱신되어야 한다.
onViewportChange(() => {
  applyDeviceClasses();
  resize();
});
applyDeviceClasses();
resize();
input.attach(canvas);
audio.attach();
audio.setPortalMuted(platform.muted);
platform.onMutedChange((m) => audio.setPortalMuted(m));
// 서버 연결은 부팅 때 열지 않는다. 같이 하기(create/join)를 누르는 순간 Connection이 연다.
if (autoJoinCode) conn.joinRoom({ name: menuState.name.trim(), code: autoJoinCode });

let last = performance.now();
const frame = (now: number): void => {
  // 탭이 백그라운드에 있다가 돌아오면 dt가 몇 초씩 튄다. 물리가 없어도 카메라가 순간이동한다.
  const dt = Math.min(100, now - last);
  last = now;
  stats.fps = stats.fps * 0.9 + (dt > 0 ? 1000 / dt : 60) * 0.1;

  syncScene();
  syncPlatform();

  const dpr = canvas.width / Math.max(1, view.w);
  ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx2d.clearRect(0, 0, view.w, view.h);

  scene?.update(dt);
  scene?.render(ctx2d);

  requestAnimationFrame(frame);
};

requestAnimationFrame(frame);
platform.loadingDone();

// 개발 전용: 포털 미리보기 영상 촬영(dev/showcase.ts). 배포 빌드에서는 이 분기와 모듈이 통째로 빠진다.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('showcase')) {
  void import('./dev/showcase').then((m) => m.runShowcase({ conn, world, canvas, name: menuState.name }));
}
