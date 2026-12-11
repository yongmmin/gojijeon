/**
 * 중력을 받는 도트 조각 — 처치 파편, 금빛 반짝이, 점령 꽃가루·폭죽.
 *
 * EffectPool(effectPool.ts)과 따로 둔 이유: 그쪽 파티클은 마찰로 멎기만 하고 떨어지지
 * 않는다(위에서 내려다보는 흙먼지). 부서진 몸과 꽃가루는 **떨어져야** 무게가 산다.
 * 그쪽에 중력 옵션을 붙이면 모든 흙먼지가 매 프레임 분기를 탄다.
 *
 * 풀링: 객체를 상한(PARTICLE_CAP)만큼 처음에 만들어 두고 돌려 쓴다. 죽은 조각은
 * 맨 끝 산 조각과 자리를 바꿔 지운다 — 매 프레임 filter로 새 배열을 만들지 않는다.
 * 상한에 닿으면 새 조각을 버린다(오래된 걸 지우면 막 터진 폭죽이 구멍 난다).
 */
import { PARTICLE_CAP } from './visualConfig';

interface Bit {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; color: string;
  /** px/s². 0이면 떠다닌다(반짝이). 음수면 떠오른다. */
  gravity: number;
  /** 꽃가루처럼 뒤집히며 깜빡이는가. 가로폭이 cos로 줄었다 늘었다 한다. */
  flutter: number;
}

export interface BitOpts {
  vx: number; vy: number; life: number; size: number; color: string;
  gravity?: number; flutter?: number;
}

export class Particles {
  private readonly pool: Bit[] = [];
  private n = 0;

  get count(): number {
    return this.n;
  }

  spawn(x: number, y: number, o: BitOpts): void {
    if (this.n >= PARTICLE_CAP) return;
    let b = this.pool[this.n];
    if (!b) {
      b = { x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: '', gravity: 0, flutter: 0 };
      this.pool.push(b);
    }
    b.x = x; b.y = y; b.vx = o.vx; b.vy = o.vy;
    b.life = o.life; b.max = o.life; b.size = o.size; b.color = o.color;
    b.gravity = o.gravity ?? 0; b.flutter = o.flutter ?? 0;
    this.n++;
  }

  /** 사방으로 튀는 한 줌. `up`은 위로 더 튀게 하는 초속(px/s) — 폭발이 아니라 "솟는" 느낌. */
  burst(x: number, y: number, count: number, speed: number, base: Omit<BitOpts, 'vx' | 'vy'>, up = 0): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.65);
      this.spawn(x, y, {
        ...base,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - up,
        life: base.life * (0.7 + Math.random() * 0.3),
      });
    }
  }

  update(dtMs: number): void {
    const dt = dtMs / 1000;
    let i = 0;
    while (i < this.n) {
      const b = this.pool[i];
      b.life -= dtMs;
      if (b.life <= 0) {
        // 맨 끝 산 조각과 자리를 바꾼다. 순서는 그림에 상관없다.
        this.n--;
        this.pool[i] = this.pool[this.n];
        this.pool[this.n] = b;
        continue;
      }
      b.vy += b.gravity * dt;
      b.vx *= 0.985;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      i++;
    }
  }

  render(ctx: CanvasRenderingContext2D, nowMs: number): void {
    for (let i = 0; i < this.n; i++) {
      const b = this.pool[i];
      const t = b.life / b.max;
      // 끝 30%에서만 옅어진다 — 처음부터 옅어지면 조각이 "연기"처럼 보인다.
      ctx.globalAlpha = t < 0.3 ? t / 0.3 : 1;
      ctx.fillStyle = b.color;
      const s = Math.round(b.size);
      const w = b.flutter > 0 ? Math.max(1, Math.round(s * Math.abs(Math.cos(nowMs * b.flutter + i)))) : s;
      ctx.fillRect(Math.round(b.x - w / 2), Math.round(b.y - s / 2), w, s);
    }
    ctx.globalAlpha = 1;
  }

  clear(): void {
    this.n = 0;
  }
}
