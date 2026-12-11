/**
 * 손맛 묶음 — 피격 멈칫, 처치 파편, 연속 처치, 고지 절정을 씬에 한 번에 꽂는 자리.
 *
 * 하나로 묶은 이유: 게임 씬(gameScene.ts)은 여러 사람이 동시에 고치는 파일이다.
 * 조각마다 씬에 줄을 꽂으면 씬이 연출 목록이 되고 충돌도 잦아진다. 씬은 이것 하나만
 * 알고, 무엇이 무엇을 그리는지는 여기와 각 파일이 안다. 통째로 빼도 게임은 그대로다.
 */
import type { GameEvent } from '@gojijeon/shared';
import type { CueId } from '../audio/cues';
import { t } from '../i18n';
import type { ClientWorld } from '../net/clientWorld';
import type { SampledWorld } from '../net/snapshotBuffer';
import { teamColor } from './colors';
import { HillClimax, type BannerVariant } from './hillClimax';
import { HitStop } from './hitStop';
import { spawnKillFx } from './killFx';
import { KillStreaks, streakKey } from './killStreak';
import { Particles } from './particles';
import { teamLabel } from './teamLabel';

export interface JuiceHooks {
  banner(title: string, sub: string, variant: BannerVariant): void;
  /** 남의 연속 처치 한 줄. */
  feed(text: string, color: string): void;
  /** 화면에 붙은 소리 하나(연속 처치처럼 서버 사건이 아닌 것). */
  cue(id: CueId, tone: number): void;
}

export class Juice {
  private readonly bits = new Particles();
  private readonly stop = new HitStop();
  private readonly streaks = new KillStreaks();
  private readonly climax: HillClimax;

  constructor(private readonly hooks: JuiceHooks) {
    this.climax = new HillClimax(this.bits, hooks);
  }

  ingest(events: readonly GameEvent[], world: ClientWorld, nowMs: number): void {
    const players = world.snapshot?.players ?? [];
    this.stop.ingest(events, nowMs);
    spawnKillFx(this.bits, events, players, world.youId);
    for (const ev of events) {
      if (ev.t !== 'death') continue;
      const killer = players.find((p) => p.id === ev.by);
      const victim = players.find((p) => p.id === ev.id);
      // 서버가 처치로 셈하는 조건과 같다(damage.ts killPlayer): 남이고, 다른 팀.
      if (!killer || !victim || killer.id === victim.id || killer.team === victim.team) {
        this.streaks.died(ev.id);
        continue;
      }
      const hit = this.streaks.kill(killer.id, victim.id, nowMs);
      if (!hit) continue;
      const word = t(`announce.streak.${streakKey(hit.level)}`);
      if (killer.id === world.youId) {
        this.hooks.banner(word, t('announce.streakSub', { n: hit.level }), 'gold');
        // 단계가 오를수록 한 음씩 높다(2단 = 0, 5단 이상 = 1).
        this.hooks.cue('streak', Math.min(1, (hit.level - 2) / 3));
      } else {
        this.hooks.feed(t('announce.streakFeed', { name: teamLabel(world, killer.team), word }), teamColor(killer.team));
      }
    }
    this.climax.ingest(events, world, nowMs);
  }

  /** 보간된 자세를 고친다(맞은 몸 멈칫). 카메라가 자세를 읽기 전에 불러야 한다. */
  pose(sample: SampledWorld, nowMs: number): void {
    this.stop.apply(sample, nowMs);
  }

  /** 카메라 줌 배율(1 = 평소). */
  zoom(nowMs: number): number {
    return this.climax.zoom(nowMs);
  }

  update(dtMs: number, nowMs: number): void {
    this.bits.update(dtMs);
    this.climax.update(nowMs);
  }

  drawWorld(ctx: CanvasRenderingContext2D, world: ClientWorld, nowMs: number): void {
    this.bits.render(ctx, nowMs);
    this.climax.drawWorld(ctx, world.snapshot?.outpost, nowMs);
  }

  drawScreen(ctx: CanvasRenderingContext2D, w: number, h: number, nowMs: number): void {
    this.climax.drawScreen(ctx, w, h, nowMs);
  }
}
