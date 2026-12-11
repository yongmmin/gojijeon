/**
 * 외형 고르기: ◀ 캐릭터 ▶.
 *
 * 그림은 게임 안에서 쓰는 것과 같은 도트 조립(render/pixel/character)으로 그린다 —
 * 메뉴에서 고른 얼굴과 판에서 보이는 얼굴이 다르면 고르는 의미가 없다.
 * 외형 목록은 SKINS 레지스트리를 그대로 돈다. 외형을 하나 더하면 여기는 고칠 게 없다.
 *
 * 잠긴 외형도 화살표로 넘겨 볼 수 있다 — "다음에 뭐가 열리는지" 보이는 게 다시 올 이유다.
 * 다만 고를 수는 없다. 보고 있는 것(shown)과 고른 것(chosen)을 따로 들고, 열린 것을 볼 때만 고른다.
 * 버린 안: 잠긴 외형을 목록에서 빼기 — 목표가 안 보이면 레벨이 숫자일 뿐이다.
 */
import { loc, t } from '../../i18n';
import { teamColor } from '../../render/colors';
import { composeCharacter } from '../../render/pixel/character';
import { SKINS } from '../../render/pixel/skins';
import { gridCanvas } from '../../render/spriteCache';
import { skinUnlocked, unlockLevel } from '../../progress/level';
import { el, setText } from '../dom';

/** 아트 1칸을 메뉴에서 몇 px로 그리나. 정수여야 도트가 고르다. */
const SCALE = 3;
/** 미리보기 색. 판에 들어가면 팀색으로 바뀌므로 여기서는 1팀 색을 대표로 쓴다. */
const PREVIEW_TEAM = 0;

/** 외형 하나를 도트 그대로 캔버스에 그린다. 결과 화면의 해금 카드도 같은 그림을 쓴다. */
export const drawSkin = (canvas: HTMLCanvasElement, skin: number, scale = SCALE): void => {
  const art = gridCanvas(composeCharacter(skin, teamColor(PREVIEW_TEAM), { legs: 0, headDy: 0 }));
  canvas.width = art.width * scale;
  canvas.height = art.height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, 0, 0, canvas.width, canvas.height);
};

export class SkinPicker {
  readonly root = el('div', { class: 'skin-picker' });
  private readonly canvas = document.createElement('canvas');
  private readonly label = el('div', { class: 'skin-name' });
  private readonly prev = el('button', { class: 'clickable skin-arrow', text: '◀' });
  private readonly next = el('button', { class: 'clickable skin-arrow', text: '▶' });
  private chosen = -1;
  private shown = -1;

  /** @param level 지금 레벨. 메뉴가 열릴 때마다 새로 만들어지므로 판에서 오른 레벨이 그대로 반영된다. */
  constructor(private readonly onChange: (skin: number) => void, private readonly level: number) {
    this.prev.addEventListener('click', () => this.step(-1));
    this.next.addEventListener('click', () => this.step(1));
    this.prev.setAttribute('aria-label', '◀');
    this.next.setAttribute('aria-label', '▶');
    const face = el('div', { class: 'skin-face' }, [this.canvas, this.label]);
    this.root.append(this.prev, face, this.next);
  }

  update(skin: number, enabled: boolean): void {
    this.prev.disabled = !enabled;
    this.next.disabled = !enabled;
    if (skin === this.chosen) return;
    this.chosen = skin;
    this.show(skin);
  }

  private step(d: number): void {
    const skin = (this.shown + d + SKINS.length) % SKINS.length;
    if (skinUnlocked(skin, this.level)) this.onChange(skin);
    // 잠긴 것은 고르지 않고 보여 주기만 한다. 판에는 마지막으로 고른 열린 외형으로 들어간다.
    this.show(skin);
  }

  private show(skin: number): void {
    if (skin === this.shown) return;
    this.shown = skin;
    drawSkin(this.canvas, skin);
    const locked = !skinUnlocked(skin, this.level);
    this.root.classList.toggle('locked', locked);
    setText(this.label, locked ? t('skin.locked', { n: unlockLevel(skin) }) : loc(SKINS[skin].name));
  }
}
