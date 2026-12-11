/**
 * 가상 스틱 하나. 이동(왼쪽)과 조준(오른쪽)이 같은 코드를 공유한다.
 *
 * **고정 위치 조이스틱을 버렸다.** 화면에 그려 둔 원을 엄지로 정확히 짚으려면
 * 손가락을 봐야 하는데, 이 게임에서 화면에서 눈을 뗄 수 있는 순간은 없다.
 * 그래서 누른 자리를 중립으로 삼는다(floating) — 어디를 짚든 거기가 원의 중심이다.
 *
 * **Touch Events 대신 Pointer Events를 쓴다.** touchmove는 매번 `TouchList`를
 * 훑어 "내 손가락"을 다시 찾아야 하지만, pointer 이벤트는 `pointerId`가 이벤트에
 * 붙어 오고 `setPointerCapture`로 그 손가락을 이 요소에 묶을 수 있다. 두 스틱을
 * 동시에 굴리는 데 이 차이가 크다 — 캡처해 두면 엄지가 영역 밖으로 끌려 나가도
 * 이벤트가 계속 오고, 다른 스틱이 내 손가락을 가로채지 못한다.
 */

/** 스틱 반경은 짧은 변에 비례시킨다. 폰에서 너무 작거나 태블릿에서 접시만 해지지 않게 상·하한을 둔다. */
const RADIUS_RATIO = 0.16;
const RADIUS_MIN_PX = 44;
const RADIUS_MAX_PX = 76;

/** 손잡이 크기. 반경 대비 이 정도여야 엄지 밑으로 완전히 숨지 않는다. */
const KNOB_RATIO = 0.46;

/** 엄지를 가만히 둔다고 믿는 범위. 이보다 작은 흔들림은 이동 0으로 본다. */
const MOVE_DEADZONE = 0.16;

/**
 * 각도가 "생겼다"고 인정하는 최소 이동(px).
 * 톡 찍기만 한 손가락에는 방향이 없다 — 그때 0rad(오른쪽)를 쓰면 엉뚱한 곳을 친다.
 */
const ANGLE_MIN_PX = 10;

/**
 * 유휴 표시(점선 원)의 지름(px).
 *
 * 실제 스틱 반경(RADIUS_*)과 일부러 다른 값이다. 이건 **조준해서 짚을 과녁이 아니라
 * "여기가 스틱 자리"라는 표지**이고, 스틱 반경만큼 크게 그리면 오른쪽 아래에서
 * 액션 버튼 묶음과 겹친다. 뷰포트에 따라 키우지 않는 것도 같은 이유 — 커질수록
 * 겹칠 위험만 늘고 알려 주는 정보는 그대로다.
 */
const HINT_DIAMETER_PX = 44;

/** 화면 아래 끝에서 띄우는 높이(px). 홈 인디케이터 위에 얹히지 않을 만큼만. */
const HINT_BOTTOM_PX = 10;

/** 유휴 표시 불투명도. 눈에 걸리되 그 위의 지형·적을 읽는 데 방해가 되지 않는 선. */
const HINT_OPACITY = 0.2;

export interface StickReading {
  /** 손가락이 닿아 있는가. 오른쪽 스틱에서는 이것이 곧 "공격 중"이다. */
  held: boolean;
  /** 반경으로 정규화한 벡터(길이 ≤ 1). 데드존 안이면 0. */
  x: number;
  y: number;
  /** 손가락이 실제로 움직였을 때만 살아 있는 각도. 아니면 null. */
  angle: number | null;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export class TouchStick {
  /** 손가락을 받는 투명한 영역. 붙이는 쪽이 위치를 정한다. */
  readonly root = document.createElement('div');
  private readonly base = document.createElement('div');
  private readonly knob = document.createElement('div');
  /** 아직 이 스틱을 한 번도 안 잡은 사람에게만 보이는 유휴 표시. 첫 터치에 사라진다. */
  private readonly hint = document.createElement('div');

  /** 추적 중인 손가락. null이면 놓인 상태. */
  private pointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private dx = 0;
  private dy = 0;
  private radius = RADIUS_MIN_PX;
  /** 이번 터치에서 한 번이라도 ANGLE_MIN_PX를 넘었는가. 넘은 뒤로는 각도를 유지한다. */
  private hasAngle = false;

  /** @param hintLabel 유휴 표시에 적을 한 줄(예: `이동`). */
  constructor(hintLabel: string) {
    const s = this.root.style;
    s.position = 'absolute';
    s.pointerEvents = 'auto';
    // 이게 없으면 엄지를 끄는 순간 브라우저가 스크롤·확대로 가로채 간다.
    s.touchAction = 'none';
    s.userSelect = 'none';
    this.root.style.setProperty('-webkit-user-select', 'none');
    this.root.style.setProperty('-webkit-touch-callout', 'none');
    this.root.style.setProperty('-webkit-tap-highlight-color', 'transparent');

    for (const [node, alpha] of [[this.base, 0.1], [this.knob, 0.26]] as const) {
      const ns = node.style;
      ns.position = 'absolute';
      ns.borderRadius = '50%';
      ns.background = `rgba(255, 255, 255, ${alpha})`;
      ns.border = '1px solid rgba(255, 255, 255, 0.28)';
      ns.display = 'none';
      ns.pointerEvents = 'none';
    }
    this.buildHint(hintLabel);
    this.root.append(this.base, this.knob, this.hint);

    this.root.addEventListener('pointerdown', this.onDown);
    this.root.addEventListener('pointermove', this.onMove);
    this.root.addEventListener('pointerup', this.onUp);
    // 전화가 오거나 제어 센터가 내려오면 up이 오지 않는다. 놓지 않으면 벽으로 계속 걸어간다.
    this.root.addEventListener('pointercancel', this.onUp);
    // 캡처를 브라우저가 도로 가져가면(다른 창으로 포커스가 가는 등) pointerup이
    // 영영 안 올 수 있다. 그때 스틱이 잡힌 채로 남으면 캐릭터가 계속 걸어간다.
    this.root.addEventListener('lostpointercapture', this.onLost);
  }

  read(): StickReading {
    if (this.pointerId === null) return { held: false, x: 0, y: 0, angle: null };
    const len = Math.hypot(this.dx, this.dy);
    const n = len > this.radius ? this.radius / len : 1;
    const x = (this.dx * n) / this.radius;
    const y = (this.dy * n) / this.radius;
    const dead = Math.hypot(x, y) < MOVE_DEADZONE;
    return {
      held: true,
      x: dead ? 0 : x,
      y: dead ? 0 : y,
      angle: this.hasAngle ? Math.atan2(this.dy, this.dx) : null,
    };
  }

  /** 손가락을 강제로 놓는다. 탭 전환·포커스 상실처럼 up이 오지 않는 경우에 쓴다. */
  release(): void {
    if (this.pointerId !== null) {
      // 캡처가 이미 풀린 뒤일 수 있어 실패를 무시한다.
      try {
        this.root.releasePointerCapture(this.pointerId);
      } catch {
        /* 이미 풀림 */
      }
    }
    this.pointerId = null;
    this.dx = 0;
    this.dy = 0;
    this.hasAngle = false;
    this.base.style.display = 'none';
    this.knob.style.display = 'none';
  }

  destroy(): void {
    this.release();
    this.root.remove();
  }

  // ── 내부 ───────────────────────────────────────────────────────────────────

  /**
   * 유휴 표시를 만든다.
   *
   * 스틱은 누른 자리에 생기므로 평소 화면에는 아무것도 없다. 그 판단은 옳지만
   * (화면에서 눈을 뗄 수 없는 게임이라 고정 원을 짚게 하면 안 된다), 이 게임은
   * 링크 하나 받고 바로 들어오는 사람이 대부분이라 **조작법을 알 방법이 없다**.
   *
   * 그래서 "여기가 스틱"이라고만 흐리게 알려 주고, 한 번 잡으면 지운다 —
   * 배운 사람에게 계속 보일 이유가 없다. 상시 표시하는 안(투명도만 더 낮추기)은
   * 기각했다. 이 게임의 아래 절반은 지형과 적이 지나다니는 자리라, 아무리 흐려도
   * 영구히 얹힌 원은 판정이 어려운 순간에 정확히 방해가 된다.
   *
   * 실제로 뜨는 원과 헷갈리지 않게 **채움 없는 점선**으로 그린다(활성 원은
   * 채움 있는 실선). 손가락은 받지 않는다 — 스틱 구역은 어디를 눌러도 반응해야 한다.
   */
  private buildHint(label: string): void {
    const hs = this.hint.style;
    hs.position = 'absolute';
    // 구역 가로 한가운데, 바닥에 붙여 둔다. 액션 버튼 묶음이 쓰는 오른쪽 위를 피한다.
    hs.left = '50%';
    hs.bottom = `${HINT_BOTTOM_PX}px`;
    hs.transform = 'translateX(-50%)';
    hs.display = 'flex';
    hs.flexDirection = 'column';
    hs.alignItems = 'center';
    hs.gap = '4px';
    hs.opacity = String(HINT_OPACITY);
    hs.pointerEvents = 'none';

    const ring = document.createElement('div');
    const rs = ring.style;
    rs.width = `${HINT_DIAMETER_PX}px`;
    rs.height = `${HINT_DIAMETER_PX}px`;
    rs.borderRadius = '50%';
    rs.border = '2px dashed #fff';

    const text = document.createElement('div');
    text.textContent = label;
    const ts = text.style;
    ts.fontSize = '11px';
    ts.fontWeight = '600';
    ts.color = '#fff';
    ts.whiteSpace = 'nowrap';

    this.hint.append(ring, text);
  }

  private readonly onDown = (e: PointerEvent): void => {
    // 이미 다른 손가락이 이 스틱을 잡고 있으면 새 손가락은 무시한다.
    if (this.pointerId !== null) return;
    this.hint.remove();

    // 반경은 누를 때마다 다시 잰다. 화면이 돌아가도 따로 갱신할 일이 없어진다.
    const short = Math.min(window.innerWidth, window.innerHeight);
    this.radius = clamp(short * RADIUS_RATIO, RADIUS_MIN_PX, RADIUS_MAX_PX);

    const rect = this.root.getBoundingClientRect();
    this.originX = e.clientX - rect.left;
    this.originY = e.clientY - rect.top;
    this.dx = 0;
    this.dy = 0;
    this.hasAngle = false;
    this.pointerId = e.pointerId;

    const knobR = this.radius * KNOB_RATIO;
    place(this.base, this.originX, this.originY, this.radius);
    place(this.knob, this.originX, this.originY, knobR);

    /*
     * 캡처는 **맨 마지막에, 실패해도 그만인 것으로** 시도한다.
     *
     * setPointerCapture는 그 포인터가 더 이상 활성이 아니면 NotFoundError를 던진다.
     * 예전에는 이 호출이 맨 앞에 있어서, 던지는 순간 pointerId만 세팅되고
     * originX/originY는 0으로 남았다 — 스틱이 구역 좌상단을 중립으로 삼아
     * 캐릭터가 한 방향으로 전속력으로 걸어가고, pointerup이 와도 origin이 틀린
     * 채로만 풀리는 상태가 됐다(창 blur 전까지 빠져나올 수 없었다).
     *
     * 캡처는 편의일 뿐이다. 없으면 엄지가 구역 밖으로 나갔을 때 이벤트가 끊길 뿐,
     * 스틱 자체는 동작한다. 그래서 던지면 그냥 캡처 없이 간다.
     * 지우지 말 것 — try/catch가 없으면 위의 고착 상태가 그대로 돌아온다.
     */
    try {
      this.root.setPointerCapture(e.pointerId);
    } catch {
      /* 캡처 없이 진행 */
    }
    e.preventDefault();
  };

  private readonly onLost = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.release();
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    const rect = this.root.getBoundingClientRect();
    this.dx = e.clientX - rect.left - this.originX;
    this.dy = e.clientY - rect.top - this.originY;
    if (Math.hypot(this.dx, this.dy) >= ANGLE_MIN_PX) this.hasAngle = true;

    const len = Math.hypot(this.dx, this.dy);
    const n = len > this.radius ? this.radius / len : 1;
    const knobR = this.radius * KNOB_RATIO;
    place(this.knob, this.originX + this.dx * n, this.originY + this.dy * n, knobR);
    e.preventDefault();
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.release();
  };
}

/** 중심 좌표와 반경으로 원을 놓는다. */
const place = (node: HTMLElement, cx: number, cy: number, r: number): void => {
  const s = node.style;
  s.display = 'block';
  s.left = `${cx - r}px`;
  s.top = `${cy - r}px`;
  s.width = `${r * 2}px`;
  s.height = `${r * 2}px`;
};
