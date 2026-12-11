/**
 * 화면 효과의 순수한 계산 — 흔들림, 고지 장식 세기, 연출 곡선.
 *
 * 그리는 코드와 떼어 둔 이유: "흔들림이 정해진 시간 안에 멎는가", "고지 근처에서
 * 싸우면 장식이 정말 줄어드는가"는 눈으로 보면 놓치기 쉽고 숫자로 보면 1초다.
 */
import { FX_VIS } from '../visualConfig.js';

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
