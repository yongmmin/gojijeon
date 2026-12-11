/**
 * 화면 효과의 순수한 계산 — 흔들림, 고지 장식 세기, 연출 곡선.
 *
 * 그리는 코드와 떼어 둔 이유: "흔들림이 정해진 시간 안에 멎는가", "고지 근처에서
 * 싸우면 장식이 정말 줄어드는가"는 눈으로 보면 놓치기 쉽고 숫자로 보면 1초다.
 */
import { OUTPOST, TICK_HZ, type NetOutpost, type TeamId } from '@gojijeon/shared';
import { CLIMAX, FX_VIS, HIT_JUICE } from '../visualConfig.js';

/**
 * 화면 흔들림. 여러 사건이 겹치면 **가장 센 것 하나만** 산다 — 더하면 폭탄 두 개에
 * 화면이 날아가 조준이 불가능해진다. 진폭은 남은 시간의 제곱으로 줄어 끝이 부드럽다.
 * 시간은 dt(ms)로만 흐른다: 144Hz와 60Hz에서 같은 길이로 흔들린다.
 */
export class Shake {
  private amp = 0;
  private life = 1;
  private left = 0;
  private seed = 0;

  /** 지금 흔들림보다 세면 갈아 끼운다. */
  kick(px: number, lifeMs: number): void {
    if (px <= this.current()) return;
    this.amp = px;
    this.life = Math.max(1, lifeMs);
    this.left = this.life;
  }

  update(dtMs: number): void {
    this.left = Math.max(0, this.left - dtMs);
    this.seed += dtMs * 0.09;
  }

  current(): number {
    const t = this.left / this.life;
    return this.amp * t * t;
  }

  /** 정수 px로 — 도트 화면이 반 픽셀씩 흔들리면 흐려 보인다. */
  offset(): { x: number; y: number } {
    const a = this.current();
    if (a < 0.5) return { x: 0, y: 0 };
    return { x: Math.round(Math.cos(this.seed) * a), y: Math.round(Math.sin(this.seed * 1.7) * a) };
  }

  clear(): void {
    this.left = 0;
  }
}

/**
 * 고지 장식(빛기둥·파티클·맥동 링)의 세기 0..1.
 *
 * 고지는 화면에서 제일 화려해야 하지만, 그 위에서 싸울 때 칼과 화살을 덮으면 안 된다.
 * 가장 가까운 사람이 가까울수록 부드럽게 낮춘다 — 경계에서 툭 끊으면 한 발짝마다 깜빡인다.
 */
export const outpostDeco = (nearestDist: number, radius: number): number => {
  const { decoMin, decoNear, decoFar } = FX_VIS;
  const t = (nearestDist - radius * decoNear) / (radius * (decoFar - decoNear));
  return decoMin + (1 - decoMin) * Math.max(0, Math.min(1, t));
};

/** 폭발 흔들림: 내 위치에서 멀수록 약하게. 맵 반대편 폭탄에 내 조준이 흔들리면 억울하다. */
export const blastShake = (dist: number, radius: number): number => {
  const { blastShakePx, blastShakeReach } = FX_VIS;
  const reach = radius * blastShakeReach;
  return dist >= reach ? 0 : blastShakePx * (1 - dist / reach);
};

/** 피격 흔들림(px): 기본 + 피해 × 계수, 상한까지. 상한이 없으면 폭탄 한 방에 조준이 날아간다. */
export const hitShake = (dmg: number, base: number, perDmg: number): number =>
  Math.min(HIT_JUICE.shakeMaxPx, base + Math.max(0, dmg) * perDmg);

/** 점령 사건이 나에게 무슨 뜻인가. 소리(audio/cues.ts)와 같은 갈래다. */
export type CaptureKind = 'mine' | 'lost' | 'other';

export const CAPTURE_SEC = OUTPOST.captureTicks / TICK_HZ;

/**
 * 점령까지 남은 정수 초(3·2·1). 셀 때가 아니면 null.
 * 주인이 서 있거나(진행 1 고정), 경합으로 멈췄거나, 아무도 안 잡고 있으면 세지 않는다 —
 * 멈춘 시계 위에 숫자가 떠 있으면 "곧 끝난다"로 잘못 읽힌다.
 *
 * @param rising 진행도가 마지막으로 바뀔 때 올랐는가. 점령하던 사람이 내려가면
 *   capturing은 그대로인 채 진행도만 줄어든다(되돌아감) — 스냅샷에 그 구분이 없다.
 */
export const captureCountdown = (o: NetOutpost, rising: boolean): number | null => {
  if (!rising || o.capturing === null || o.capturing === o.owner || o.contested || o.progress >= 1) return null;
  const left = (1 - o.progress) * CAPTURE_SEC;
  return left <= CLIMAX.countdownSec ? Math.max(1, Math.ceil(left - 1e-6)) : null;
};

/** 점령 사건 한 개의 의미. 직전 주인과 내 팀을 알아야 "빼앗겼다"가 갈린다. */
export const captureKind = (team: TeamId, ownerBefore: TeamId | null, myTeam: TeamId | null): CaptureKind => {
  if (myTeam !== null && team === myTeam) return 'mine';
  if (myTeam !== null && ownerBefore === myTeam) return 'lost';
  return 'other';
};
