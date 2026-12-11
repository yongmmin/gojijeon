/**
 * 판 위에 잠깐 뜨는 작은 알림(미션 완료).
 *
 * 화면 가운데 알림(announce.ts)을 쓰지 않은 이유: 그건 "전투 시작"처럼 모두가 봐야 하는
 * 순간용이고, 미션 완료는 싸우는 도중에 나만 아는 소식이다. 가운데를 가리면 방해가 된다.
 * 사라지는 건 CSS 애니메이션이 맡는다 — 매 프레임 불투명도를 만질 일이 없다.
 */
import { el } from './dom';

/** 한꺼번에 여러 개가 끝나도(라운드 끝에 '라운드 3번'과 '1승') 겹쳐 쌓일 뿐 서로 지우지 않는다. */
export class Toasts {
  readonly root = el('div', { class: 'toasts' });

  show(text: string): void {
    const node = el('div', { class: 'toast', text });
    node.addEventListener('animationend', () => node.remove());
    this.root.append(node);
  }
}
