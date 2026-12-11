/**
 * 세로로 든 폰에 "가로로 돌려라"를 띄우는 안내막.
 *
 * 세로(375×812)에서는 맵이 화면의 한 뼘밖에 안 보이고 HUD가 그 위를 덮는다.
 * 가로로 돌리면 둘 다 해결되므로, 레이아웃을 세로용으로 따로 하나 더 만드는
 * 대신 **가로를 정답으로 정하고 돌려 달라고 말한다**. 세로 전용 HUD를 짜는
 * 안은 버렸다 — 두 벌을 유지해야 하는데, 정작 세로로는 이 게임이 재미없다.
 *
 * 데스크톱에서는 창을 세로로 길게 늘린 사람이 있을 뿐이라 절대 뜨지 않는다.
 * 그래서 폭이 아니라 `isTouch()`로 가른다.
 */
import { isPortrait, isTouch, onViewportChange } from '../device';
import { t } from '../i18n';
import { el, setShown } from './dom';

/**
 * 회전 잠금을 켜 둔 사람에게 이 막은 막다른 길이다. 빠져나갈 문을 반드시 둔다.
 * 세션(탭) 단위로만 기억한다 — localStorage에 남기면 다음에 진짜 도움이 필요할 때
 * 안내를 볼 방법이 없어진다.
 */
let dismissed = false;

export const mountOrientationGate = (uiRoot: HTMLElement): void => {
  const skip = el('button', { class: 'gate-skip clickable', text: t('gate.skip') });
  const gate = el('div', { class: 'screen gate' }, [
    el('div', { class: 'gate-icon', text: '📱' }),
    el('div', { class: 'gate-title', text: t('gate.title') }),
    el('div', { class: 'muted', text: t('gate.detail') }),
    skip,
  ]);

  const sync = (): void => {
    setShown(gate, !dismissed && isTouch() && isPortrait());
  };

  skip.addEventListener('click', () => {
    dismissed = true;
    sync();
  });

  uiRoot.append(gate);
  sync();
  onViewportChange(sync);
};
