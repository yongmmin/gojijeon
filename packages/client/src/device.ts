import { platform } from './platform';

/**
 * 지금 이 화면이 손가락으로 조작되는가.
 *
 * **화면 폭으로 가르지 않는다.** 폭은 창을 줄인 데스크톱에서도 좁아지고,
 * 아이패드 가로 모드에서는 넓다. 조작 방식을 폭으로 정하면 창을 줄인 사람이
 * 갑자기 조이스틱을 보게 된다. 그래서 "주 입력 장치가 손가락인가"를 묻는
 * `pointer: coarse`를 기준으로 삼는다 — 터치스크린 달린 노트북은 주 입력이
 * 마우스이므로 여기서 걸러진다.
 *
 * 화면 폭은 폭대로 따로 쓴다(좁으면 HUD를 접는다). 둘은 다른 질문이다.
 */

/**
 * 손가락이 주 입력인가. 터치 조작 UI를 띄울지 정한다.
 * 포털이 기기 종류를 알려 주면 그게 우선이다(CrazyGames는 자체 감지를 쓰지 말라고 요구한다).
 */
export const isTouch = (): boolean => {
  if (platform.device) return platform.device !== 'desktop';
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
};

/** 세로로 들고 있는가. 이 게임은 가로가 아니면 맵이 거의 안 보인다. */
export const isPortrait = (): boolean => window.innerHeight > window.innerWidth;

/** HUD를 접어야 할 만큼 좁은가. 터치 여부와 무관하게 폭만 본다. */
export const isNarrow = (): boolean => Math.min(window.innerWidth, window.innerHeight) < 520;

/**
 * 기기 성격을 body의 클래스로 내보낸다.
 *
 * 스타일 분기를 CSS 쪽에 몰아 두기 위한 것이다. TS가 요소마다 스타일을
 * 직접 만지기 시작하면, 같은 규칙이 CSS와 TS 두 곳에 흩어진다.
 *
 *   body.touch     — 손가락 조작
 *   body.portrait  — 세로
 *   body.narrow    — 짧은 변이 520px 미만
 */
export const applyDeviceClasses = (): void => {
  const c = document.body.classList;
  c.toggle('touch', isTouch());
  c.toggle('portrait', isPortrait());
  c.toggle('narrow', isNarrow());
};

/**
 * 방향·크기가 바뀔 때 알린다.
 *
 * `orientationchange`만 듣지 않는다 — 데스크톱 창 크기 변경과 iOS 주소창
 * 접힘은 그 이벤트를 쏘지 않는다. resize 하나로 묶고, 화면이 실제로 바뀐
 * 뒤 값을 읽도록 한 프레임 미룬다(iOS는 이벤트 시점에 아직 옛 크기를 준다).
 */
export const onViewportChange = (fn: () => void): (() => void) => {
  const run = (): void => {
    requestAnimationFrame(fn);
  };
  window.addEventListener('resize', run);
  window.addEventListener('orientationchange', run);
  const vv = window.visualViewport;
  vv?.addEventListener('resize', run);
  return () => {
    window.removeEventListener('resize', run);
    window.removeEventListener('orientationchange', run);
    vv?.removeEventListener('resize', run);
  };
};
