/**
 * 컴퓨터 난이도(쉬움·보통·어려움). 세 칸짜리 한 줄.
 *
 * 선택지가 셋뿐이고 서로 대등하지 않으므로(순서가 있다) 큰 선택 카드가 아니라
 * 나란히 붙은 버튼으로 둔다. 목록은 balance.ts의 BOT.difficulty에서 읽는다 —
 * 난이도를 하나 더 만들면 사전에 이름만 더하면 된다.
 */
import { BOT, type BotDifficulty } from '@gojijeon/shared';
import { t, type MsgKey } from '../../i18n';
import { el } from '../dom';

const LEVELS = Object.keys(BOT.difficulty) as BotDifficulty[];

export class DifficultyPicker {
  readonly root = el('div', { class: 'menu-col' });
  private readonly buttons = new Map<BotDifficulty, HTMLButtonElement>();

  constructor(onChange: (d: BotDifficulty) => void) {
    const row = el('div', { class: 'row center segmented' });
    for (const d of LEVELS) {
      const btn = el('button', { class: 'clickable', text: t(`difficulty.${d}` as MsgKey) });
      btn.addEventListener('click', () => onChange(d));
      this.buttons.set(d, btn);
      row.append(btn);
    }
    this.root.append(el('div', { class: 'hint center', text: t('difficulty.ask') }), row);
  }

  update(current: BotDifficulty, enabled: boolean): void {
    for (const [d, btn] of this.buttons) {
      btn.classList.toggle('on', d === current);
      btn.disabled = !enabled;
    }
  }
}
