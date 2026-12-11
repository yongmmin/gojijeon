/**
 * 외형 고르기: ◀ 캐릭터 ▶.
 *
 * 그림은 게임 안에서 쓰는 것과 같은 도트 조립(render/pixel/character)으로 그린다 —
 * 메뉴에서 고른 얼굴과 판에서 보이는 얼굴이 다르면 고르는 의미가 없다.
 * 외형 목록은 SKINS 레지스트리를 그대로 돈다. 외형을 하나 더하면 여기는 고칠 게 없다.
 */
import { loc } from '../../i18n';
import { teamColor } from '../../render/colors';
import { composeCharacter } from '../../render/pixel/character';
import { SKINS } from '../../render/pixel/skins';
import { gridCanvas } from '../../render/spriteCache';
import { el, setText } from '../dom';

/** 아트 1칸을 메뉴에서 몇 px로 그리나. 정수여야 도트가 고르다. */
const SCALE = 3;
/** 미리보기 색. 판에 들어가면 팀색으로 바뀌므로 여기서는 1팀 색을 대표로 쓴다. */
const PREVIEW_TEAM = 0;

export class SkinPicker {
  readonly root = el('div', { class: 'skin-picker' });
  private readonly canvas = document.createElement('canvas');
  private readonly label = el('div', { class: 'skin-name' });
  private readonly prev = el('button', { class: 'clickable skin-arrow', text: '◀' });
  private readonly next = el('button', { class: 'clickable skin-arrow', text: '▶' });
  private shown = -1;

  constructor(onChange: (skin: number) => void) {
    const step = (d: number): void => onChange((this.shown + d + SKINS.length) % SKINS.length);
    this.prev.addEventListener('click', () => step(-1));
    this.next.addEventListener('click', () => step(1));
    this.prev.setAttribute('aria-label', '◀');
    this.next.setAttribute('aria-label', '▶');
    const face = el('div', { class: 'skin-face' }, [this.canvas, this.label]);
    this.root.append(this.prev, face, this.next);
  }

  update(skin: number, enabled: boolean): void {
    this.prev.disabled = !enabled;
    this.next.disabled = !enabled;
    if (skin === this.shown) return;
    this.shown = skin;
    const art = gridCanvas(composeCharacter(skin, teamColor(PREVIEW_TEAM), { legs: 0, headDy: 0 }));
    this.canvas.width = art.width * SCALE;
    this.canvas.height = art.height * SCALE;
    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(art, 0, 0, this.canvas.width, this.canvas.height);
    }
    setText(this.label, loc(SKINS[skin].name));
  }
}
