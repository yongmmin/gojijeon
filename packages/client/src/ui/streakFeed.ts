/**
 * 남의 연속 처치 한 줄 알림(화면 왼쪽 위 아래쪽).
 *
 * 내 연속 처치는 화면 한가운데 큰 배너(Announce)다. 남의 것까지 한가운데 띄우면
 * 봇 여럿이 싸우는 판에서 배너가 계속 내 시야를 가린다 — 그래서 남의 것은 작게, 옆에.
 * 그래도 알려야 하는 이유: "저 사람이 지금 무섭다"는 정보는 고지로 갈지 말지를 바꾼다.
 *
 * 조작을 막지 않는다(pointer-events 없음, #ui가 이미 통과시킨다).
 */
import { STREAK } from '../render/visualConfig';
import { el } from './dom';

export class StreakFeed {
  readonly root = el('div', { class: 'streak-feed' });
  private readonly lines: Array<{ node: HTMLElement; at: number }> = [];

  push(text: string, color: string, nowMs: number): void {
    const node = el('div', { class: 'streak-line', text });
    node.style.color = color;
    this.root.append(node);
    this.lines.push({ node, at: nowMs });
    while (this.lines.length > STREAK.feedMax) this.lines.shift()?.node.remove();
  }

  update(nowMs: number): void {
    while (this.lines.length > 0 && nowMs - this.lines[0].at > STREAK.feedLifeMs) {
      this.lines.shift()?.node.remove();
    }
    // 마지막 0.5초에 옅어진다. 툭 사라지면 "뭐가 떴었나"가 된다.
    for (const l of this.lines) {
      const left = STREAK.feedLifeMs - (nowMs - l.at);
      l.node.style.opacity = left < 500 ? (left / 500).toFixed(2) : '1';
    }
  }

  clear(): void {
    for (const l of this.lines) l.node.remove();
    this.lines.length = 0;
  }
}
