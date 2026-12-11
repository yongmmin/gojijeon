/**
 * 판에서 일어난 일 중 "나"에 관한 것만 세어 경험치·미션으로 옮긴다.
 *
 * 서버 권위 원칙과 부딪히지 않는다: 판의 상태는 바꾸지 않고, 서버가 보내 준 사건을
 * 구경하며 내 기록만 쓴다. 그래서 서버·프로토콜을 고치지 않았다. 대가로 클라 기록이라
 * 손으로 고칠 수 있지만, 바뀌는 건 내 외형 자물쇠뿐이라 막을 이유가 없다.
 *
 * 경험치는 라운드가 끝날 때 저장한다 — 판 중간에 창을 닫아도 끝난 라운드 몫은 남는다.
 * 미션은 끝나는 그 순간 저장하고 알린다(판 안 토스트).
 */
import { TICK_HZ, type GameEvent, type PlayerId, type TeamId } from '@gojijeon/shared';
import type { ClientWorld } from '../net/clientWorld';
import { DIG_CREDIT_PX, STATS, XP_PER, type MissionDef, type Stat } from './config.js';
import { advanceMissions, type Profile } from './profile.js';

export interface Self {
  id: PlayerId;
  team: TeamId;
  x: number;
  y: number;
  /** 내 팀의 이번 라운드 누적 점령(틱). 팀전이면 팀 몫이다 — 고지는 팀이 함께 든다. */
  hold: number;
}

export type Tally = Record<Stat, number>;

export interface AwardRow {
  stat: Stat;
  amount: number;
  xp: number;
}

/** 결과 화면에 보여 줄 한 번의 정산. 레벨·해금은 fromXp/toXp에서 화면이 계산한다. */
export interface Award {
  kind: 'round' | 'match';
  rows: AwardRow[];
  missionXp: number;
  fromXp: number;
  toXp: number;
}

export interface Observed {
  /** 이번 프레임에 막 끝난 미션. */
  completed: MissionDef[];
  /** 라운드·매치가 이번 프레임에 끝났다면 그 정산. */
  award: Award | null;
}

export const zeroTally = (): Tally => ({
  rounds: 0, matches: 0, kills: 0, holdSec: 0, digs: 0, captures: 0, roundWins: 0, matchWins: 0,
});

/** 세어 둔 것 → 줄별 경험치. 점령 시간의 소수점은 버린다(1초 단위로 준다). */
export const rowsOf = (t: Tally): AwardRow[] =>
  STATS.map((stat) => ({ stat, amount: Math.floor(t[stat]), xp: Math.floor(t[stat]) * XP_PER[stat] }))
    .filter((r) => r.xp > 0);

export const selfOf = (world: ClientWorld): Self | null => {
  const me = world.me;
  if (!me) return null;
  return { id: me.id, team: me.team, x: me.x, y: me.y, hold: world.snapshot?.outpost.hold[String(me.team)] ?? 0 };
};

export class ProgressTracker {
  private round = zeroTally();
  /** 매치 전체 줄. 라운드 줄을 더해 가므로 라운드 정산 합과 정확히 같다. */
  private readonly matchRows = new Map<Stat, AwardRow>();
  private roundMissionXp = 0;
  private matchMissionXp = 0;
  private roundStartXp: number;
  private readonly matchStartXp: number;
  /** 직전 프레임의 팀 점령 틱. null = 아직 못 봤다(중간 합류분을 내 몫으로 치지 않는다). */
  private lastHold: number | null = null;

  constructor(
    private readonly profile: Profile,
    private readonly save: (p: Profile) => void,
    private readonly today: () => string,
  ) {
    this.roundStartXp = profile.xp;
    this.matchStartXp = profile.xp;
  }

  observe(events: readonly GameEvent[], self: Self | null): Observed {
    const out: Observed = { completed: [], award: null };
    if (!self) return out;

    // 라운드가 바뀌면 서버의 점령 틱이 0부터 다시 센다 — 줄었으면 새 라운드다.
    if (this.lastHold !== null) {
      const d = self.hold >= this.lastHold ? self.hold - this.lastHold : self.hold;
      this.add('holdSec', d / TICK_HZ, out);
    }
    this.lastHold = self.hold;

    for (const ev of events) {
      switch (ev.t) {
        case 'death':
          if (ev.by === self.id && ev.id !== self.id) this.add('kills', 1, out);
          break;
        case 'capture':
          if (ev.team === self.team) this.add('captures', 1, out);
          break;
        case 'loot':
          if (Math.hypot(ev.x - self.x, ev.y - self.y) <= DIG_CREDIT_PX) this.add('digs', 1, out);
          break;
        case 'roundEnd':
          this.add('rounds', 1, out);
          if (ev.winner === self.team) this.add('roundWins', 1, out);
          out.award = this.commit('round');
          break;
        case 'matchEnd':
          this.add('matches', 1, out);
          if (ev.winner === self.team) this.add('matchWins', 1, out);
          out.award = this.commit('match');
          break;
        default:
          break;
      }
    }
    return out;
  }

  private add(stat: Stat, amount: number, out: Observed): void {
    if (amount <= 0) return;
    this.round[stat] += amount;
    const before = this.profile.xp;
    const done = advanceMissions(this.profile, stat, amount, this.today());
    if (done.length === 0) return;
    this.roundMissionXp += this.profile.xp - before;
    out.completed.push(...done);
    this.save(this.profile);
  }

  /** 지금까지 센 것을 경험치로 바꿔 저장하고 정산을 돌려준다. 매치 정산은 매치 전체를 보여 준다. */
  private commit(kind: Award['kind']): Award {
    const rows = rowsOf(this.round);
    for (const r of rows) {
      const m = this.matchRows.get(r.stat);
      this.matchRows.set(r.stat, m ? { ...m, amount: m.amount + r.amount, xp: m.xp + r.xp } : { ...r });
      this.profile.xp += r.xp;
    }
    this.matchMissionXp += this.roundMissionXp;
    this.save(this.profile);

    const award: Award = kind === 'round'
      ? { kind, rows, missionXp: this.roundMissionXp, fromXp: this.roundStartXp, toXp: this.profile.xp }
      : {
        kind,
        rows: STATS.flatMap((s) => this.matchRows.get(s) ?? []),
        missionXp: this.matchMissionXp,
        fromXp: this.matchStartXp,
        toXp: this.profile.xp,
      };
    this.round = zeroTally();
    this.roundMissionXp = 0;
    this.roundStartXp = this.profile.xp;
    return award;
  }
}
