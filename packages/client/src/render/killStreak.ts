/**
 * 연속 처치(멀티킬) 판정 — 순수 계산. 서버에는 없는 개념이라 클라가 처치 사건으로 센다.
 *
 * 서버에 넣지 않은 이유: 점수·승패에 아무 영향이 없는 "말"일 뿐이다. 규칙이 아닌 것을
 * sim/에 넣으면 테스트할 상태만 늘어난다. 그래서 클라가 death 사건만 보고 센다 —
 * 관전자·늦게 들어온 사람은 그 전 처치를 모르지만, 그건 알림이 하나 덜 뜰 뿐이다.
 *
 * Web Audio도 DOM도 모른다. 시각은 인자로 받아 테스트가 시계를 쥔다.
 */
import { STREAK } from './visualConfig.js';

export interface StreakHit {
  killer: number;
  /** 2 = 더블, 3 = 트리플, 4 = 광란, 5 이상 = 막을 수 없음. */
  level: number;
}

/** 단계 → 사전 키 꼬리. 5 이상은 전부 같은 말 — 더 올리면 숫자 놀음이 된다. */
export const streakKey = (level: number): 'double' | 'triple' | 'rampage' | 'unstoppable' =>
  level <= 2 ? 'double' : level === 3 ? 'triple' : level === 4 ? 'rampage' : 'unstoppable';

export class KillStreaks {
  private readonly chains = new Map<number, { level: number; at: number }>();

  /**
   * 처치 하나. 알릴 단계에 올랐으면 그 단계를 돌려준다.
   * 자살·구역사·같은 팀은 부르는 쪽이 걸러서 넘긴다(팀은 스냅샷이 안다).
   */
  kill(killer: number, victim: number, nowMs: number): StreakHit | null {
    // 죽은 사람의 사슬은 끊긴다. 살아나서 다시 죽여도 처음부터다.
    this.chains.delete(victim);
    const prev = this.chains.get(killer);
    const level = prev && nowMs - prev.at <= STREAK.windowMs ? prev.level + 1 : 1;
    this.chains.set(killer, { level, at: nowMs });
    return level >= STREAK.minLevel ? { killer, level } : null;
  }

  /** 처치 없이 죽은 경우(구역·자폭)도 사슬을 끊는다. */
  died(id: number): void {
    this.chains.delete(id);
  }

  clear(): void {
    this.chains.clear();
  }
}
