/**
 * 손가락으로 하는 조작 전부. 트윈스틱 + 액션 버튼.
 *
 * 왼손은 걷고 오른손은 겨눈다. 오른쪽 스틱은 **잡고 있는 동안 계속 공격**이다 —
 * 이 게임의 기본 동작이 활 연사와 채굴 연타라서, 탭으로 한 번씩 치게 만들면
 * 벽 하나 뚫는 데 손가락이 먼저 죽는다.
 *
 * **스타일을 CSS가 아니라 여기서 준다.** 이 위젯은 터치 기기에서만 DOM에 붙는
 * 선택적 조각이라, 스타일까지 스스로 들고 있어야 통째로 떼고 붙이기가 안전하다.
 *
 * 화면 밖으로 이 파일이 아는 것은 `TouchSource` 하나뿐이다. InputController는
 * "터치인지"를 모르고, 씬은 이 파일의 존재조차 모른다.
 */
import { Button } from '@gojijeon/shared';
import { onViewportChange } from '../device';
import { TOUCH_TOPBAR, minimapLayout } from '../render/visualConfig';
import type { TouchSource, UiCommand } from './inputController';
import { TouchStick } from './touchStick';
import { t } from '../i18n';

/**
 * 손가락이 빗나가지 않는 버튼 높이(CSS px). 44가 거의 모든 접근성 지침의 하한이라
 * 그보다 조금 위를 쓴다.
 *
 * 값 자체는 visualConfig가 들고 있다 — 미니맵이 우상단 버튼 줄 아래에서 시작해야
 * 해서 그쪽도 같은 숫자를 알아야 하고, 두 벌로 두면 한쪽만 바뀌어 다시 겹친다.
 */
const TAP_MIN_PX = TOUCH_TOPBAR.height;

/**
 * 짧은 탭이 프레임 사이에 끼어 사라지는 것을 막는 유예(ms).
 * 입력은 30Hz로만 나가므로 눌린 흔적을 최소 한 번은 실어 보낸다(키보드 쪽과 같은 이유).
 */
const TAP_LATCH_MS = 90;

/** 스틱이 손가락을 받는 영역. 아래 절반 정도를 좌우로 나눠 가진다. */
const ZONE_W = '44%';
const ZONE_H = '62%';

const SAFE_TOP = 'env(safe-area-inset-top, 0px)';
const SAFE_RIGHT = 'env(safe-area-inset-right, 0px)';

export class TouchControls implements TouchSource {
  readonly root = document.createElement('div');
  private readonly moveStick = new TouchStick(t('touch.move'));
  private readonly aimStick = new TouchStick(t('touch.aim'));
  private readonly actions = document.createElement('div');
  private readonly placeBtn: HTMLButtonElement;
  private readonly offViewport: () => void;

  private commands: UiCommand[] = [];
  /** 눌려 있는 액션 비트. 버튼을 떼도 TAP_LATCH_MS 동안은 살아 있다. */
  private readonly heldBits = new Set<number>();
  private readonly releasedAt = new Map<number, number>();
  /**
   * 건설 모드가 켜져 있는가 — 실제 진실은 씬이 들고 있고 이건 거울이다.
   * 씬에서 상태를 끌어오려면 씬↔터치 위젯이 서로를 알아야 해서, 손가락만 쓰는
   * 기기에서 어긋날 일이 없는 쪽(내 버튼이 보낸 명령만 반영)을 택했다.
   * 블루투스 키보드로 B를 누르면 이 거울만 틀어지는데, 그때는 화면에 '설치'가
   * 안 보일 뿐 좌클릭 경로가 키보드에 그대로 남아 있다.
   */
  private buildMirror = false;
  /** 마지막으로 유효했던 조준각. 손을 다 떼도 총구는 그대로 있어야 한다. */
  private lastAim: number | null = null;

  constructor() {
    const s = this.root.style;
    s.position = 'absolute';
    s.inset = '0';
    s.pointerEvents = 'none';
    s.zIndex = '30'; // HUD 위, 일시정지 메뉴(40)·연결 오버레이(50) 아래.

    placeZone(this.moveStick.root, 'left');
    placeZone(this.aimStick.root, 'right');

    const as = this.actions.style;
    as.position = 'absolute';
    as.right = `calc(10px + ${SAFE_RIGHT})`;
    as.display = 'flex';
    as.flexDirection = 'column';
    as.alignItems = 'flex-end';
    as.gap = '8px';
    as.pointerEvents = 'none';

    const row1 = row([
      this.holdButton(t('touch.pickup'), Button.INTERACT),
      this.holdButton(t('touch.drop'), Button.DROP),
    ]);
    this.placeBtn = this.cmdButton(t('touch.place'), () => ({ c: 'click', button: 'left' }));
    this.placeBtn.style.display = 'none';
    const row2 = row([
      this.cmdButton(t('touch.build'), () => {
        this.buildMirror = !this.buildMirror;
        this.syncPlaceButton();
        return { c: 'toggleBuild' };
      }),
      this.placeBtn,
    ]);
    this.actions.append(row1, row2);
    this.layoutActions();

    const corner = document.createElement('div');
    const cs = corner.style;
    cs.position = 'absolute';
    // 미니맵이 이 줄 아래에서 시작하도록 같은 상수를 읽는다(visualConfig 주석 참고).
    cs.top = `calc(${TOUCH_TOPBAR.top}px + ${SAFE_TOP})`;
    cs.right = `calc(10px + ${SAFE_RIGHT})`;
    cs.display = 'flex';
    cs.gap = '8px';
    cs.pointerEvents = 'none';
    corner.append(
      this.cmdButton(t('touch.loot'), () => {
        // 씬이 전리품 안내판을 열 때 건설 팔레트를 닫으므로 거울도 같이 접는다.
        this.buildMirror = false;
        this.syncPlaceButton();
        return { c: 'toggleLoot' };
      }),
      this.cmdButton(t('touch.menu'), () => {
        // ESC는 열린 패널부터 닫는다 — 씬의 규칙과 같게 거울을 내린다.
        this.buildMirror = false;
        this.syncPlaceButton();
        return { c: 'escape' };
      }),
    );

    this.root.append(this.moveStick.root, this.aimStick.root, this.actions, corner);
    document.addEventListener('visibilitychange', this.onHide);
    // 미니맵 크기가 뷰포트를 따라 변하므로 화면이 바뀌면 다시 붙여야 한다.
    this.offViewport = onViewportChange(() => this.layoutActions());
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'block' : 'none';
    if (!visible) this.release();
  }

  destroy(): void {
    this.offViewport();
    document.removeEventListener('visibilitychange', this.onHide);
    this.moveStick.destroy();
    this.aimStick.destroy();
    this.root.remove();
  }

  // ── TouchSource ────────────────────────────────────────────────────────────

  move(): { mx: number; my: number } | null {
    const r = this.moveStick.read();
    if (r.x === 0 && r.y === 0) return null;
    return { mx: r.x, my: r.y };
  }

  aim(): number | null {
    const a = this.aimStick.read();
    // 오른쪽 스틱을 끌고 있으면 그 각도가 최우선이다.
    if (a.angle !== null) this.lastAim = a.angle;
    else {
      // 아니면 걸어가는 쪽을 본다 — 가는 길의 벽을 파게 되는 게 자연스럽다.
      // (오른쪽 스틱을 찍기만 하고 안 끌었을 때도 여기로 온다. 방향 없는 탭에
      //  0rad를 먹이면 엉뚱하게 오른쪽을 치기 때문이다.)
      const m = this.moveStick.read();
      if (m.x !== 0 || m.y !== 0) this.lastAim = Math.atan2(m.y, m.x);
    }
    return this.lastAim;
  }

  buttons(): number {
    const now = performance.now();
    let mask = 0;
    // 오른쪽 스틱은 닿아 있는 것 자체가 공격이다.
    if (this.aimStick.read().held) mask |= Button.PRIMARY;
    for (const bit of this.heldBits) mask |= bit;
    for (const [bit, at] of this.releasedAt) {
      if (now - at < TAP_LATCH_MS) mask |= bit;
      else this.releasedAt.delete(bit);
    }
    return mask;
  }

  drain(): UiCommand[] {
    if (this.commands.length === 0) return [];
    return this.commands.splice(0, this.commands.length);
  }

  release(): void {
    this.moveStick.release();
    this.aimStick.release();
    this.heldBits.clear();
    this.releasedAt.clear();
  }

  // ── 내부 ───────────────────────────────────────────────────────────────────

  private readonly onHide = (): void => {
    if (document.hidden) this.release();
  };

  /**
   * 액션 버튼 묶음을 미니맵 바로 아래에 붙인다.
   *
   * **화면 아래에서 띄우는 방식(bottom: 116px)을 쓰다가 실제로 미니맵을 덮었다.**
   * 767×360에서 미니맵은 y 52..174인데 버튼은 y 140..244로 내려앉아 34px이
   * 겹쳤다 — 버튼이 아래에서 재는 값과 미니맵이 위에서 재는 값이 서로를
   * 모르기 때문이고, 미니맵 한 변은 뷰포트에 따라 변하므로 상수로 맞출 수도 없다.
   *
   * 그래서 미니맵 사각형을 아는 유일한 곳(minimapLayout)의 bottom에서 시작하게
   * 둔다. 순위표(hud.ts)가 이미 같은 값을 읽고 있어, 셋이 한 출처를 본다.
   *
   * 좌표계가 미세하게 다른 것은 감수한다 — 미니맵은 캔버스(뷰포트 기준)가 그리고
   * 이 요소는 #ui(안전영역 패딩 안쪽) 기준이라, 노치가 있으면 버튼이 safe-top만큼
   * 더 내려간다. 겹치는 방향이 아니라 벌어지는 방향이고, 순위표도 같은 조건이다.
   */
  private layoutActions(): void {
    // 이 위젯은 터치 기기에서만 만들어지므로 touch는 항상 참이다.
    const box = minimapLayout(window.innerWidth, window.innerHeight, true);
    this.actions.style.top = `${box.bottom}px`;
  }

  private syncPlaceButton(): void {
    // 건설 모드에서만 좌클릭이 설치다. 아닐 때 보여 주면 눌러도 아무 일이 없다.
    this.placeBtn.style.display = this.buildMirror ? '' : 'none';
  }

  /** 누르고 있는 동안 비트가 서는 버튼. */
  private holdButton(label: string, bit: number): HTMLButtonElement {
    const btn = makeButton(label);
    btn.addEventListener('pointerdown', (e) => {
      btn.setPointerCapture(e.pointerId);
      this.heldBits.add(bit);
      this.releasedAt.delete(bit);
      e.preventDefault();
    });
    const up = (): void => {
      if (!this.heldBits.delete(bit)) return;
      this.releasedAt.set(bit, performance.now());
    };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    return btn;
  }

  /** 한 번 누르면 명령 하나를 보내는 버튼. */
  private cmdButton(label: string, make: () => UiCommand): HTMLButtonElement {
    const btn = makeButton(label);
    // click이 아니라 pointerdown에서 보낸다. 손가락을 끌면 click이 안 뜨는 데다,
    // 한 프레임이라도 빠른 쪽이 손에 붙는 느낌을 준다.
    btn.addEventListener('pointerdown', (e) => {
      this.commands.push(make());
      e.preventDefault();
    });
    return btn;
  }
}

const placeZone = (node: HTMLElement, side: 'left' | 'right'): void => {
  const s = node.style;
  s.bottom = '0';
  s.width = ZONE_W;
  s.height = ZONE_H;
  if (side === 'left') s.left = '0';
  else s.right = '0';
};

const row = (children: readonly HTMLElement[]): HTMLElement => {
  const node = document.createElement('div');
  node.style.display = 'flex';
  node.style.gap = '8px';
  node.style.pointerEvents = 'none';
  node.append(...children);
  return node;
};

const makeButton = (label: string): HTMLButtonElement => {
  const btn = document.createElement('button');
  btn.className = 'clickable';
  btn.textContent = label;
  const s = btn.style;
  s.minWidth = `${TAP_MIN_PX + 12}px`;
  s.height = `${TAP_MIN_PX}px`;
  s.padding = '0 10px';
  s.fontSize = '13px';
  s.background = 'rgba(16, 20, 28, 0.82)';
  s.pointerEvents = 'auto';
  s.touchAction = 'none';
  s.userSelect = 'none';
  s.setProperty('-webkit-tap-highlight-color', 'transparent');
  return btn;
};
