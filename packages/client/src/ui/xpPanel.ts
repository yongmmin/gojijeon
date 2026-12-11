/**
 * 결과 화면 아래쪽의 경험치 정산: 어디서 얼마 벌었나 → 막대가 차오름 → LEVEL UP → 새 외형.
 *
 * 매치 끝에는 줄별 내역까지, 라운드 끝에는 합계와 막대만 보인다 — 라운드 사이 20초에
 * 내역까지 읽게 하면 정작 순위표를 못 본다.
 * 막대는 레벨 경계를 넘을 때 끝까지 찼다가 0부터 다시 찬다. 한 번에 목표 칸으로 점프하면
 * "레벨이 올랐다"는 순간이 안 보인다.
 */
import { loc, t } from '../i18n';
import { SKINS } from '../render/pixel/skins';
import { levelOf, skinsUnlockedBetween } from '../progress/level';
import type { Award } from '../progress/tracker';
import { drawSkin } from './menu/skinPicker';
import { el, setShown, setText } from './dom';

/** 막대가 차는 시간. 버는 양에 비례하되 너무 길면 다음 라운드 카운트다운을 잡아먹는다. */
const FILL_MS_MIN = 700;
const FILL_MS_MAX = 2200;
const FILL_MS_PER_XP = 5;
/** 해금 카드의 외형 크기. 메뉴와 같은 3 — 4로 키웠더니 907×510에서 카드가 결과 창 밖으로 밀려났다. */
const UNLOCK_SCALE = 3;

export class XpPanel {
  readonly root = el('div', { class: 'xp-panel hidden' });
  private readonly rows = el('div', { class: 'xp-rows' });
  private readonly lv = el('span', { class: 'lv-badge' });
  private readonly gain = el('span', { class: 'xp-gain mono' });
  private readonly fill = el('i');
  private readonly burst = el('span', { class: 'lvup hidden' });
  private readonly unlocks = el('div', { class: 'unlocks' });
  private shown: Award | null = null;
  private raf = 0;

  constructor() {
    setText(this.burst, t('progress.levelUp'));
    this.root.append(
      this.rows,
      el('div', { class: 'xp-line' }, [this.lv, el('div', { class: 'bar xp-bar' }, [this.fill]), this.gain, this.burst]),
      this.unlocks,
    );
  }

  /** 같은 정산이면 아무것도 안 한다 — 매 프레임 불려도 애니메이션이 처음부터 다시 돌지 않는다. */
  show(award: Award | null): void {
    if (award === this.shown) return;
    this.shown = award;
    cancelAnimationFrame(this.raf);
    setShown(this.root, award !== null);
    if (!award) return;

    const match = award.kind === 'match';
    this.rows.replaceChildren(...(match ? this.rowNodes(award) : []));
    setShown(this.rows, match);
    setText(this.gain, t('progress.gain', { xp: award.toXp - award.fromXp }));
    setShown(this.burst, false);
    this.unlocks.replaceChildren();
    this.animate(award);
  }

  private rowNodes(award: Award): HTMLElement[] {
    const row = (label: string, xp: number): HTMLElement =>
      el('span', { class: 'xp-row' }, [label, el('b', { class: 'mono', text: ` +${xp}` })]);
    const nodes = award.rows.map((r) =>
      row(r.stat === 'matches' || r.stat === 'matchWins' ? t(`xp.${r.stat}`) : `${t(`xp.${r.stat}`)} ×${r.amount}`, r.xp));
    if (award.missionXp > 0) nodes.push(row(t('xp.missions'), award.missionXp));
    return nodes;
  }

  private animate(award: Award): void {
    const from = award.fromXp;
    const to = award.toXp;
    const ms = Math.min(FILL_MS_MAX, Math.max(FILL_MS_MIN, (to - from) * FILL_MS_PER_XP));
    const start = performance.now();
    let lastLevel = levelOf(from).level;
    const frame = (now: number): void => {
      const k = Math.min(1, (now - start) / ms);
      // 끝에서 느려지게. 마지막 몇 칸이 천천히 차야 "여기까지 왔다"가 읽힌다.
      const info = levelOf(from + (to - from) * (1 - (1 - k) ** 3));
      this.fill.style.width = `${(info.into / info.need) * 100}%`;
      setText(this.lv, t('progress.level', { n: info.level }));
      if (info.level > lastLevel) {
        lastLevel = info.level;
        this.pop();
      }
      if (k < 1) this.raf = requestAnimationFrame(frame);
      else this.showUnlocks(levelOf(from).level, info.level);
    };
    this.raf = requestAnimationFrame(frame);
  }

  /** CSS 애니메이션을 처음부터 다시 돌린다. 두 레벨을 한 번에 넘어도 두 번 터진다. */
  private pop(): void {
    setShown(this.burst, true);
    this.burst.classList.remove('pop');
    void this.burst.offsetWidth;
    this.burst.classList.add('pop');
  }

  private showUnlocks(fromLevel: number, toLevel: number): void {
    const cards = skinsUnlockedBetween(fromLevel, toLevel).map((skin) => {
      const canvas = document.createElement('canvas');
      drawSkin(canvas, skin, UNLOCK_SCALE);
      return el('div', { class: 'unlock-card' }, [
        canvas,
        el('div', {}, [
          el('div', { class: 'unlock-title', text: t('progress.newSkin') }),
          el('div', { text: loc(SKINS[skin].name) }),
        ]),
      ]);
    });
    this.unlocks.replaceChildren(...cards);
  }
}
