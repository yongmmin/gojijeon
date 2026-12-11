/**
 * 어디서 얼마나 크게 들리는가 + 너무 많이 울리지 않게.
 *
 * 순수 계산만 둔다. 시각(ms)도 인자로 받는다 — 그래야 테스트가 시계를 쥔다.
 * 수치는 호출자가 soundConfig에서 넘긴다. 여기서 설정을 직접 읽으면
 * 테스트가 튜닝값이 바뀔 때마다 깨진다.
 */
import { clamp } from '@gojijeon/shared';
import type { Cue, CueId } from './cues.js';

/** 위치가 풀린 소리. 이제 엔진에 넘기기만 하면 된다. */
export interface Placed {
  id: CueId;
  /** 거리 감쇠까지 반영한 0..1. 소리별 기본 볼륨은 엔진이 곱한다. */
  gain: number;
  /** -1(왼쪽)..1(오른쪽). */
  pan: number;
  tone: number;
}

export interface SpaceConfig {
  nearPx: number;
  farPx: number;
  cullPx: number;
  panWidthPx: number;
  panMax: number;
}

/**
 * 듣는 사람(카메라 중앙)에서 본 소리의 크기와 방향.
 * 화면이 보여 주는 곳이 곧 귀가 있는 곳이다 — 관전 중에도 그대로 맞는다.
 *
 * 감쇠는 제곱으로 떨어뜨린다. 선형이면 화면 끝 소리가 반이나 남아 멀다는 느낌이 없다.
 * 아주 먼 소리는 null — 합성 자체를 건너뛴다.
 */
export const place = (cue: Cue, lx: number, ly: number, s: SpaceConfig): Placed | null => {
  if (cue.x === null || cue.y === null) return { id: cue.id, gain: 1, pan: 0, tone: cue.tone };
  const dx = cue.x - lx;
  const d = Math.hypot(dx, cue.y - ly);
  if (d > s.cullPx) return null;
  const lin = 1 - clamp((d - s.nearPx) / Math.max(1, s.farPx - s.nearPx), 0, 1);
  const gain = lin * lin;
  if (gain <= 0) return null;
  return { id: cue.id, gain, pan: clamp(dx / s.panWidthPx, -1, 1) * s.panMax, tone: cue.tone };
};

/**
 * 한 프레임에 같은 소리가 여럿이면 가장 큰 것 하나로 합친다.
 *
 * 폭탄 하나가 벽 아홉 칸을 부수면 tileBroken이 아홉 번 온다. 아홉 번 겹쳐 울리면
 * 위상이 쌓여 귀가 아프고 클리핑까지 난다. 하나만 내되 개수만큼(log2) 살짝 키워
 * "많이 무너졌다"는 정보는 남긴다.
 */
export const mergeFrame = (placed: readonly Placed[], boost: number): Placed[] => {
  const best = new Map<CueId, { p: Placed; n: number }>();
  for (const p of placed) {
    const cur = best.get(p.id);
    if (!cur) best.set(p.id, { p, n: 1 });
    else best.set(p.id, { p: p.gain > cur.p.gain ? p : cur.p, n: cur.n + 1 });
  }
  return [...best.values()].map(({ p, n }) => ({
    ...p,
    gain: Math.min(1, p.gain * (1 + boost * Math.log2(n))),
  }));
};

/**
 * 프레임을 넘어서는 제한. 같은 소리의 최소 간격과 전체 동시 발음 수.
 *
 * mergeFrame은 한 프레임 안만 본다. 봇 여덟이 서로 다른 프레임에 곡괭이를 내리치면
 * 그건 못 막는다. 그래서 여기서 한 번 더 거른다.
 */
export class VoiceGate {
  private readonly lastAt = new Map<CueId, number>();
  private active = 0;

  constructor(private readonly minGapMs: number, private readonly maxVoices: number) {}

  /** 지금 이 소리를 내도 되는가. 된다면 자리를 잡는다 — 끝나면 release를 불러야 한다. */
  admit(id: CueId, nowMs: number): boolean {
    if (this.active >= this.maxVoices) return false;
    const last = this.lastAt.get(id);
    if (last !== undefined && nowMs - last < this.minGapMs) return false;
    this.lastAt.set(id, nowMs);
    this.active++;
    return true;
  }

  release(): void {
    this.active = Math.max(0, this.active - 1);
  }

  get voices(): number {
    return this.active;
  }
}
