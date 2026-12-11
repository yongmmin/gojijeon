/**
 * 메뉴 화면 전체.
 *
 * 단계마다 화면에 하나만 보인다 — 한 화면에 결정 하나가 규칙이다. 다만 결정을
 * 하나로 줄여 놓고 **그게 무슨 결정인지 안 알려주면** 아무 소용이 없다. 그래서
 * 모든 선택지는 제목 + 설명이 붙은 큰 카드이고, 단계 머리(뒤로 + 제목)는 어느
 * 단계에서나 같은 자리에 있다.
 */
import { isRoomCode } from '@gojijeon/shared';
import { GAME_NAME, LANG_NAME, lang, loc, t, type Lang, type MsgKey } from '../../i18n';
import { el, setShown, setText } from '../dom';
import { BotStepper } from './botStepper';
import { DifficultyPicker } from './difficultyPicker';
import { SkinPicker } from './skinPicker';
import { progressCard } from './progressCard';
import { currentLevel } from '../../progress/store';
import { choiceCard, choiceGrid } from './choiceCard';
import { CodeEntry } from './codeEntry';
import { ModePicker } from './modePicker';
import { RoomPanel } from './roomPanel';
import { STEP_BACK, type MenuHandlers, type MenuModel, type MenuStep } from './menuTypes';
import { LANDSCAPE } from '../../dev/cover/layouts';
import { renderArt } from '../../dev/cover/scene';

/**
 * 첫 화면 배경 = 포털 커버와 같은 그림. 코드로 그리므로 이미지 파일이 늘지 않는다.
 *
 * 글자 제목 하나에 납작한 버튼만 있던 첫 화면이 '웹 양식'처럼 보였다(첫 심사 반려 뒤 점검).
 * 커버를 보고 들어온 사람이 같은 그림을 만나야 '그 게임'이라는 게 이어진다.
 * 그림은 무겁지 않지만 메뉴가 다시 만들어질 때마다 그릴 일은 아니라 한 번만 굽는다.
 */
let art: HTMLCanvasElement | null = null;
const menuArt = (): HTMLCanvasElement => {
  art ??= renderArt(LANDSCAPE);
  const c = document.createElement('canvas');
  c.width = art.width;
  c.height = art.height;
  c.getContext('2d')?.drawImage(art, 0, 0);
  c.className = 'menu-art';
  return c;
};

const PENDING_TEXT: Readonly<Record<MenuStep, MsgKey>> = {
  name: 'menu.pending.rejoin',
  single: 'menu.pending.creating',
  multi: 'menu.pending.wait',
  create: 'menu.pending.creating',
  join: 'menu.pending.joining',
  room: 'menu.pending.starting',
};

export class MenuView {
  readonly root = el('div', { class: 'screen' });

  private readonly nameInput = el('input') as HTMLInputElement;
  private readonly steps = new Map<MenuStep, HTMLElement>();
  private readonly noticeNode = el('div', { class: 'notice center' });
  private readonly pendingNode = el('div', { class: 'hint center' });
  /**
   * 언어 전환. 바꾸면 새로고침하므로 방에 묶여 있지 않은 첫 화면에서만 보인다 —
   * 방 안에서 새로고침하면 판이 끊긴다.
   */
  private readonly langBtn: HTMLButtonElement;
  /** 레벨·미션. 언어 버튼처럼 방에 묶이지 않은 첫 화면에서만 — 대기실에서는 자리를 다툰다. */
  private readonly progress = progressCard();
  private readonly singleMode: ModePicker;
  private readonly createMode: ModePicker;
  private readonly singleBots: BotStepper;
  private readonly difficulty: DifficultyPicker;
  private readonly skins: SkinPicker;
  private readonly codeEntry: CodeEntry;
  private readonly room: RoomPanel;
  /**
   * 대기실 밖에서도 방에 묶여 있을 수 있다(싱글 준비 중, 매치 종료 후 로비 복귀).
   * 그때 나갈 길이 없으면 새로고침 말고는 방법이 없어진다.
   */
  private readonly leaveRow = el('div', { class: 'row center' });
  /** 이름·코드가 채워져야 눌리는 버튼들. 조건 검사를 한 곳에 모아 둔다. */
  private readonly gated: Array<{ btn: HTMLButtonElement; gate: 'name' | 'code' }> = [];
  /** 단계가 바뀌는 순간에만 포커스를 옮긴다 — 매 프레임 옮기면 타이핑이 끊긴다. */
  private shownStep: MenuStep | null = null;

  /** @param multiplayer 같이 하기를 보일지. 서버 사정은 씬이 알고 뷰는 결과만 받는다. */
  constructor(private readonly handlers: MenuHandlers, private readonly multiplayer = true) {
    this.singleMode = new ModePicker(handlers.onMode);
    this.createMode = new ModePicker(handlers.onMode);
    this.singleBots = new BotStepper(1, handlers.onBots);
    this.difficulty = new DifficultyPicker(handlers.onDifficulty);
    this.skins = new SkinPicker(handlers.onSkin, currentLevel());
    this.codeEntry = new CodeEntry(handlers.onCodeChange, handlers.onJoin);
    this.room = new RoomPanel(handlers);

    this.steps.set('name', this.buildName());
    this.steps.set('single', this.buildSingle());
    this.steps.set('multi', this.buildMulti());
    this.steps.set('create', this.buildCreate());
    this.steps.set('join', this.buildJoin());
    this.steps.set('room', this.room.root);

    const leaveBtn = el('button', { class: 'clickable', text: t('menu.leave') });
    leaveBtn.addEventListener('click', () => handlers.onLeave());
    this.leaveRow.append(leaveBtn);

    const card = el('div', { class: 'panel menu-card' }, [
      ...this.steps.values(),
      this.pendingNode,
      this.noticeNode,
      this.leaveRow,
    ]);

    const other: Lang = lang() === 'ko' ? 'en' : 'ko';
    this.langBtn = el('button', { class: 'clickable', text: LANG_NAME[other] });
    this.langBtn.lang = other;
    Object.assign(this.langBtn.style, {
      position: 'absolute', top: '12px', right: '12px', padding: '5px 10px', fontSize: '12px',
    });
    this.langBtn.addEventListener('click', () => handlers.onLang(other));

    this.root.classList.add('with-art');
    this.root.append(
      menuArt(),
      // 그림 안에 제목이 있다. 글자 제목은 화면 읽기 도구를 위해서만 남긴다.
      el('h1', { class: 'sr-only', text: loc(GAME_NAME) }),
      // 부제는 게임 설명이다. 이름이 고지전인데 고지 얘기가 없으면 안 된다.
      el('div', { class: 'muted', text: t('menu.tagline') }),
      card,
      this.progress,
      this.langBtn,
    );
  }

  update(m: MenuModel): void {
    for (const [step, node] of this.steps) setShown(node, step === m.step);

    const live = !m.pending;
    if (this.nameInput.value !== m.name && document.activeElement !== this.nameInput) {
      this.nameInput.value = m.name;
    }
    this.nameInput.disabled = !live;
    this.singleMode.update(m.mode, live);
    this.createMode.update(m.mode, live);
    this.singleBots.update(m.bots, m.mode, live);
    this.difficulty.update(m.difficulty, live);
    this.skins.update(m.skin, live);
    this.codeEntry.update(m.code, live);
    if (m.step === 'room') this.room.update(m);

    for (const { btn, gate } of this.gated) {
      btn.disabled = !live || (gate === 'name' ? m.name.trim().length === 0 : !isRoomCode(m.code));
    }

    setShown(this.pendingNode, m.pending);
    // 방이 이미 잡혔다면 남은 것은 경기 시작뿐이다 — "만드는 중"이 아니다.
    setText(this.pendingNode, t(m.room ? PENDING_TEXT.room : PENDING_TEXT[m.step]));
    setShown(this.langBtn, m.step === 'name' && m.room === null && !m.pending);
    setShown(this.progress, m.step === 'name' && m.room === null);
    setShown(this.leaveRow, m.room !== null && m.step !== 'room');
    setShown(this.noticeNode, m.notice !== null);
    setText(this.noticeNode, m.notice ?? '');

    if (this.shownStep !== m.step) {
      this.shownStep = m.step;
      this.focusStep(m.step);
    }
  }

  private focusStep(step: MenuStep): void {
    if (step === 'name' && !this.nameInput.value) this.nameInput.focus();
    else if (step === 'join') this.codeEntry.focus();
  }

  // ── 단계 조립 ──────────────────────────────────────────────────────────────

  private buildName(): HTMLElement {
    this.nameInput.type = 'text';
    this.nameInput.className = 'clickable name-input';
    this.nameInput.placeholder = t('menu.namePlaceholder');
    this.nameInput.maxLength = 12;
    this.nameInput.addEventListener('input', () => this.handlers.onNameChange(this.nameInput.value));

    // 처음 온 사람은 규칙도 설정도 모른다. 한 번 눌러 바로 판에 들어가게 하는 버튼이
    // 맨 위에 하나 있어야 한다 — 포털(CrazyGames)도 게임까지 클릭 1번을 요구한다.
    // 아래 두 카드는 설정을 고르고 싶은 사람을 위한 길이라 대등하게 둔다.
    const quick = this.gateBtn(t('menu.quickPlay'), 'name', true, () => this.handlers.onQuickPlay());
    quick.classList.add('quick-play');
    const single = this.choice(t('menu.solo'), [t('menu.soloDesc')], 'single');
    const multi = this.choice(t('menu.multi'), [t('menu.multiDesc')], 'multi');

    return this.step(t('menu.playTitle'), null, [
      quick,
      el('div', { class: 'lead', text: t('menu.nameLead') }),
      el('div', { class: 'name-row' }, [this.skins.root, this.nameInput]),
      // 서버가 없는 빌드에서는 같이 하기 카드를 아예 두지 않는다(net/connection.ts).
      choiceGrid(this.multiplayer ? [single, multi] : [single]),
    ]);
  }

  private buildSingle(): HTMLElement {
    const start = this.gateBtn(t('menu.soloStart'), 'name', true, () => this.handlers.onCreate(true));
    return this.step(t('menu.solo'), 'single', [
      this.singleMode.root,
      this.singleBots.root,
      this.difficulty.root,
      el('div', { class: 'row center' }, [start]),
    ]);
  }

  private buildMulti(): HTMLElement {
    const create = this.choice(t('menu.create'), [t('menu.createDesc1'), t('menu.createDesc2')], 'create');
    const join = this.choice(t('menu.join'), [t('menu.joinDesc')], 'join');
    return this.step(t('menu.multi'), 'multi', [choiceGrid([create, join])]);
  }

  private buildCreate(): HTMLElement {
    const make = this.gateBtn(t('menu.create'), 'name', true, () => this.handlers.onCreate(false));
    return this.step(t('menu.create'), 'create', [
      this.createMode.root,
      el('div', {
        class: 'hint center',
        text: t('menu.createHint'),
      }),
      el('div', { class: 'row center' }, [make]),
    ]);
  }

  private buildJoin(): HTMLElement {
    const enter = this.gateBtn(t('menu.joinButton'), 'code', true, () => this.handlers.onJoin());
    return this.step(t('menu.join'), 'join', [
      el('div', { class: 'lead center', text: t('menu.joinLead') }),
      el('div', { class: 'row center' }, [this.codeEntry.root]),
      el('div', { class: 'row center' }, [enter]),
    ]);
  }

  /** 다음 단계로 넘어가는 큰 카드. 눌리려면 이름이 있어야 한다. */
  private choice(title: string, lines: readonly string[], to: MenuStep): ReturnType<typeof choiceCard> {
    const card = choiceCard(title, lines, () => this.handlers.onStep(to));
    this.gated.push({ btn: card.node, gate: 'name' });
    return card;
  }

  /** 이름이나 코드가 준비돼야 눌리는 버튼. 조건은 update가 한 곳에서 건다. */
  private gateBtn(text: string, gate: 'name' | 'code', primary: boolean, onClick: () => void): HTMLButtonElement {
    const btn = el('button', { class: `clickable${primary ? ' primary' : ''}`, text });
    btn.addEventListener('click', onClick);
    this.gated.push({ btn, gate });
    return btn;
  }

  /** 뒤로(좌) + 제목(중앙). 자리가 고정돼야 "어디로 돌아가는지"를 찾지 않는다. */
  private step(title: string, from: MenuStep | null, children: readonly HTMLElement[]): HTMLElement {
    const target = from ? STEP_BACK[from] : null;
    const head = el('div', { class: 'step-head' }, [
      target ? this.backBtn(target) : el('span'),
      el('div', { class: 'step-title', text: title }),
      el('span'),
    ]);
    return el('div', { class: 'menu-step' }, [head, ...children]);
  }

  private backBtn(target: MenuStep): HTMLButtonElement {
    const btn = el('button', { class: 'clickable btn-back', text: t('menu.back') });
    btn.addEventListener('click', () => this.handlers.onStep(target));
    return btn;
  }
}
