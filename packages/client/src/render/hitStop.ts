/**
 * 피격 멈칫(hit-stop) — 맞은 몸의 **그리기 자세**만 잠깐 그 자리에 붙잡는다.
 *
 * 서버 시뮬레이션 시간을 멈추는 진짜 hit-stop은 버렸다: 서버가 유일한 권위라
 * 클라 하나가 시간을 멈출 수 없고, 8인 방에서 누군가 맞을 때마다 판 전체가 멈추면
 * 게임이 끊긴다. 화면 전체를 멈추는 것도 버렸다 — 내 조작까지 멈칫해 굼떠진다.
 *
 * 맞은 몸만 멈추면 풀리는 순간 보간이 서버 넉백 자리로 한 번에 따라가,
 * 넉백이 "밀렸다"가 아니라 "튕겨 나갔다"로 보인다. 휘두른 무기의 멈칫은
 * swingPose.ts(SWING.hitstopMs)가 따로 한다 — 둘이 같은 순간에 겹친다.
 */
import type { GameEvent } from '@gojijeon/shared';
import type { SampledWorld } from '../net/snapshotBuffer';
import { HIT_JUICE } from './visualConfig';

interface Hold {
  until: number;
  /** 처음 붙잡은 자세. 멈춘 첫 프레임에 집는다. */
  x: number | null;
  y: number;
}

export class HitStop {
  private readonly holds = new Map<number, Hold>();

  ingest(events: readonly GameEvent[], nowMs: number): void {
    for (const ev of events) {
      if (ev.t !== 'hit') continue;
      const cur = this.holds.get(ev.target);
      // 연타 중에는 이미 붙잡은 자세를 유지한 채 시간만 늘린다 — 새로 집으면 덜덜 떤다.
      if (cur && cur.until > nowMs) cur.until = nowMs + HIT_JUICE.victimStopMs;
      else this.holds.set(ev.target, { until: nowMs + HIT_JUICE.victimStopMs, x: null, y: 0 });
    }
  }

  /** 이번 프레임의 보간 결과를 고쳐 쓴다. sample의 자세 객체는 매 프레임 새로 만들어진다. */
  apply(sample: SampledWorld, nowMs: number): void {
    for (const [id, h] of this.holds) {
      const pose = sample.players.get(id);
      if (!pose || nowMs >= h.until) {
        this.holds.delete(id);
        continue;
      }
      if (h.x === null) {
        h.x = pose.x;
        h.y = pose.y;
      }
      sample.players.set(id, { ...pose, x: h.x, y: h.y });
    }
  }

  clear(): void {
    this.holds.clear();
  }
}
