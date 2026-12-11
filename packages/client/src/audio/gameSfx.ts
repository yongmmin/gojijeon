/**
 * 게임 씬 → 소리. 씬 하나에 하나.
 *
 * 서버 사건(events)만으로는 부족하다. 휘두르기와 고지 진행은 사건으로 오지 않고
 * 스냅샷 상태로만 온다. 그래서 직전 스냅샷을 기억해 두고 "바뀐 순간"을 잡는다 —
 * render/swingPose.ts의 SwingAnim이 후딜 모션을 잡는 것과 같은 방식이다.
 * SwingAnim을 같이 쓰지 않은 이유: 그건 그리기 단계에서 보간된 샘플을 보고,
 * 이건 최신 스냅샷을 본다. 둘을 엮으면 한쪽 사정으로 다른 쪽이 흔들린다.
 */
import {
  MINING, TILE, TILES, tileCenter,
  type GameEvent, type PlayerId, type Snapshot, type TeamId, type TileId,
} from '@gojijeon/shared';
import type { ClientWorld } from '../net/clientWorld';
import { eventCue, strikeCue, type Cue, type CueContext, type CueId } from './cues.js';
import { audio } from './engine.js';
import { mergeFrame, place, type Placed } from './mix.js';
import { SOUND } from './soundConfig.js';

export class GameSfx {
  private lastTick = -1;
  private readonly prevSwing = new Map<PlayerId, number>();
  private captureStep = -1;
  private ownerBefore: TeamId | null = null;

  /**
   * @param lx,ly 듣는 위치. 화면 중앙(카메라)을 넘긴다.
   * @returns 이번 프레임에 엔진에 넘긴 소리. 테스트가 소리 없이 판정을 확인하는 창구다.
   */
  update(events: readonly GameEvent[], world: ClientWorld, lx: number, ly: number): Placed[] {
    const snap = world.snapshot;
    if (!snap) return [];
    const me = world.me;
    const myTeam = me && !me.spectating ? me.team : null;
    const ctx: CueContext = {
      youId: world.youId,
      myTeam,
      ownerBefore: this.ownerBefore,
      pos: (id) => snap.players.find((p) => p.id === id) ?? null,
      corePos: (team) => {
        const c = snap.cores.find((k) => k.team === team);
        return c ? { x: tileCenter(c.tx), y: tileCenter(c.ty) } : null;
      },
    };

    const cues: Cue[] = [];
    for (const ev of events) {
      const c = eventCue(ev, ctx);
      if (c) cues.push(c);
    }
    // 스냅샷은 20Hz, 프레임은 60Hz. 같은 스냅샷을 세 번 보면 바뀐 순간을 세 번 잡는다.
    if (snap.tick !== this.lastTick) {
      this.lastTick = snap.tick;
      this.observe(snap, world, myTeam, cues);
    }

    const placed: Placed[] = [];
    for (const c of cues) {
      const p = place(c, lx, ly, SOUND.space);
      if (p) placed.push(p);
    }
    const merged = mergeFrame(placed, SOUND.mix.mergeBoost);
    for (const p of merged) audio.play(p);
    return merged;
  }

  /** 서버 사건이 아닌 화면 사건(연속 처치 등)의 소리. 내 귀에 붙어서 난다. */
  cue(id: CueId, tone: number): void {
    const p = place({ id, x: null, y: null, tone }, 0, 0, SOUND.space);
    if (p) audio.play(p);
  }

  private observe(snap: Snapshot, world: ClientWorld, myTeam: TeamId | null, out: Cue[]): void {
    const seen = new Set<PlayerId>();
    for (const p of snap.players) {
      seen.add(p.id);
      const prev = this.prevSwing.get(p.id) ?? 0;
      this.prevSwing.set(p.id, p.swing);
      // 판정 순간: 남은 틱이 0이 됐거나, 후딜 없이 다음 선딜로 바로 넘어가 늘어났거나.
      if (!p.alive || prev <= 0 || (p.swing !== 0 && p.swing <= prev)) continue;
      const mined = p.mining >= 0 ? (world.tiles[p.mining] as TileId) : null;
      out.push(strikeCue(p, mined, mined === null ? aheadSolid(world, p.x, p.y, p.aim) : null));
    }
    // 나간 사람의 기록까지 들고 있으면 판을 거듭할수록 샌다.
    for (const id of this.prevSwing.keys()) if (!seen.has(id)) this.prevSwing.delete(id);

    // 고지 진행음. 막혀(contested) 멈췄거나 아무도 안 잡고 있으면 끊는다.
    const o = snap.outpost;
    const step = o.capturing === null || o.contested ? -1 : Math.floor(o.progress * SOUND.captureSteps);
    // 끝 칸(점령 완료)은 capture 사건이 따로 울린다. 주인이 서 있을 때도 progress는 1로 머문다.
    if (step > this.captureStep && step > 0 && step < SOUND.captureSteps) {
      const mine = myTeam !== null && o.capturing === myTeam;
      out.push({ id: mine ? 'captureTick' : 'captureTickEnemy', x: null, y: null, tone: o.progress });
      if (step >= SOUND.captureSteps - SOUND.heartbeatSteps) out.push({ id: 'heartbeat', x: null, y: null, tone: o.progress });
    }
    this.captureStep = step;
    this.ownerBefore = o.owner;
  }
}

/**
 * 조준선 앞 곡괭이 거리 안의 첫 단단한 타일.
 *
 * shortcut: 서버의 traceTargetTile을 흉내 낸 근사다(코어 노드를 건너뛰는 규칙 등은 없다).
 * 소리만 쓰므로 틀려도 판정은 그대로다. 못 파는 벽 소리가 엉뚱하게 나면 서버가
 * 맞은 타일을 사건으로 보내게 바꾼다.
 */
const aheadSolid = (world: ClientWorld, x: number, y: number, aim: number): TileId | null => {
  const step = TILE * 0.3;
  const cx = Math.cos(aim), cy = Math.sin(aim);
  for (let d = step; d <= MINING.range; d += step) {
    const id = world.tileAt(Math.floor((x + cx * d) / TILE), Math.floor((y + cy * d) / TILE));
    if (TILES[id].solid) return id;
  }
  return null;
};
