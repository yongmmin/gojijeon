/**
 * 순간 효과의 알맹이 — 파티클·링·글자·튕겨 나간 무기.
 *
 * 무엇 때문에 생겼는지는 모른다. 수명이 지나면 스스로 사라지고, 게임 판정과는
 * 무관하다 — 전부 사라져도 규칙은 그대로다. "어떤 이벤트가 무엇을 만드는가"는
 * effects.ts가 알고, 여기는 만들어진 것을 굴리고 그리기만 한다.
 */
import type { WeaponId } from '@gojijeon/shared';
import { shadeAlpha } from './colors';
import { darken } from './pixel/color';
import { isPixelText, textGrid } from './pixel/pixelFont';
import { gridCanvas } from './spriteCache';
import { VIS } from './visualConfig';
import { drawWeaponSprite } from './weaponSprites';

/** `grow`는 초당 커지는 px(연기), `lift`는 초당 떠오르는 px. 둘 다 0이면 그냥 튀는 조각이다. */
interface Particle {
  x: number; y: number; vx: number; vy: number; life: number; max: number;
  size: number; color: string; grow: number; lift: number;
}
/** 가산 합성으로 번지는 빛. 폭발·점령 순간의 "번쩍"이다. */
interface Flash { x: number; y: number; r: number; life: number; max: number; color: string }
interface Ring { x: number; y: number; from: number; to: number; life: number; max: number; color: string; width: number }
/** 떠오르는 글자. 피격 방향으로 튀어 나가야 어디서 맞았는지가 같이 읽힌다. */
interface FloatText {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; color: string; text: string; font: string;
  /** 도트 숫자로 그릴 때 글꼴 한 칸의 px. 0이면 시스템 글꼴. */
  pixel: number;
}
/** 죽으면서 손에서 튀어나가는 무기. 드롭으로 바뀌는 규칙을 설명 없이 보여준다. */
interface Toss { x: number; y: number; vx: number; vy: number; spin: number; spinV: number; life: number; max: number; weapon: WeaponId }

export interface TextOpts {
  font?: string;
  life?: number;
  vx?: number;
  vy?: number;
  /** 숫자·부호뿐이면 이 크기(글꼴 한 칸 px)의 도트 숫자로 그린다. */
  pixel?: number;
}

/** 도트 숫자 캐시. 데미지 숫자는 종류가 적어(1~40 × 색 몇 개) 금방 다 구워진다. */
const digits = new Map<string, HTMLCanvasElement>();
const digitCanvas = (text: string, color: string): HTMLCanvasElement => {
  const key = `${text}|${color}`;
  let c = digits.get(key);
  if (!c) {
    // 혹시 모를 무한 증가를 막는 안전판. 정상 플레이로는 닿지 않는다.
    if (digits.size > 400) digits.clear();
    c = gridCanvas(textGrid(text, color, darken(color, 0.3), '#0b0d12'));
    digits.set(key, c);
  }
  return c;
};

/** 색별 방사형 빛 한 장. 매 프레임 그라데이션을 만들지 않으려고 구워 둔다. */
const glows = new Map<string, HTMLCanvasElement>();
export const glowCanvas = (color: string): HTMLCanvasElement => {
  let c = glows.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, shadeAlpha(color, 1.2, 0.85));
    grad.addColorStop(1, shadeAlpha(color, 1, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  glows.set(color, c);
  return c;
};

/** 무기가 튀어나가는 연출 길이(ms). 서버가 만든 드롭이 이미 그 자리에 있으므로 짧게. */
const TOSS_LIFE_MS = 520;

export class EffectPool {
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private texts: FloatText[] = [];
  private tosses: Toss[] = [];
  private flashes: Flash[] = [];

  clear(): void {
    this.flashes = [];
    this.particles = [];
    this.rings = [];
    this.texts = [];
    this.tosses = [];
  }

  /** `dir`이 있으면 그 방향으로 몰아서 튄다 — 맞은 방향을 읽히게 하는 것이 목적이다. */
  burst(
    x: number, y: number, color: string, count: number,
    life: number = VIS.particleLifeMs, dir: number | null = null,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = dir === null ? Math.random() * Math.PI * 2 : dir + (Math.random() - 0.5) * 1.5;
      const sp = VIS.burstSpeed * (0.4 + Math.random() * 0.8) * (dir === null ? 1 : 1.6);
      // 크기는 2 또는 4px — 도트 화면에서 3.3px짜리 조각은 번져 보인다.
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life, max: life, size: Math.random() < 0.6 ? 2 : 4, color, grow: 0, lift: 0,
      });
    }
  }

  /** 부풀며 떠오르는 연기. 사망·폭발 뒤에 남아 "여기서 무슨 일이 있었다"를 잠깐 말한다. */
  puff(x: number, y: number, color: string, count: number, life: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 20 + Math.random() * 40;
      this.particles.push({
        x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5,
        life: life * (0.7 + Math.random() * 0.3), max: life, size: 4 + Math.floor(Math.random() * 2) * 2,
        color, grow: 10 + Math.random() * 8, lift: 26,
      });
    }
  }

  /**
   * 천천히 떠오르며 꺼지는 반짝이. 동전·보석이 "반짝" 하는 순간이다 —
   * burst는 사방으로 튀고 멈춰서 파편으로 읽히고, puff는 부풀어서 연기로 읽힌다.
   */
  sparkle(x: number, y: number, color: string, count: number, life: number, spread = 10): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * spread * 2, y: y + (Math.random() - 0.5) * spread,
        vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30,
        life: life * (0.6 + Math.random() * 0.4), max: life, size: 2, color, grow: 0, lift: 34,
      });
    }
  }

  flash(x: number, y: number, r: number, color: string, life: number): void {
    this.flashes.push({ x, y, r, life, max: life, color });
  }

  ring(x: number, y: number, from: number, to: number, color: string, width: number): void {
    this.rings.push({ x, y, from, to, life: VIS.ringLifeMs, max: VIS.ringLifeMs, color, width });
  }

  text(x: number, y: number, text: string, color: string, opts: TextOpts = {}): void {
    const life = opts.life ?? VIS.damageTextLifeMs;
    this.texts.push({
      x, y, vx: opts.vx ?? 0, vy: opts.vy ?? 0,
      life, max: life, color, text, font: opts.font ?? VIS.damageFont,
      pixel: opts.pixel !== undefined && isPixelText(text) ? opts.pixel : 0,
    });
  }

  toss(x: number, y: number, weapon: WeaponId): void {
    const a = Math.random() * Math.PI * 2;
    this.tosses.push({
      x, y,
      vx: Math.cos(a) * 130, vy: Math.sin(a) * 130,
      spin: a, spinV: (Math.random() < 0.5 ? -1 : 1) * 9,
      life: TOSS_LIFE_MS, max: TOSS_LIFE_MS, weapon,
    });
  }

  update(dtMs: number): void {
    const dt = dtMs / 1000;
    this.particles = this.particles.filter((p) => {
      p.life -= dtMs;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.y -= p.lift * dt;
      p.size += p.grow * dt;
      return p.life > 0;
    });
    this.flashes = this.flashes.filter((f) => (f.life -= dtMs) > 0);
    this.rings = this.rings.filter((r) => (r.life -= dtMs) > 0);
    this.texts = this.texts.filter((t) => {
      t.life -= dtMs;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      // 위로는 계속 떠오르되 옆으로 튄 기세는 빠르게 죽는다.
      t.vx *= 0.9;
      t.vy = t.vy * 0.9 - dt * 26;
      return t.life > 0;
    });
    this.tosses = this.tosses.filter((t) => {
      t.life -= dtMs;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.vx *= 0.9;
      t.vy *= 0.9;
      t.spin += t.spinV * dt;
      return t.life > 0;
    });
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.flashes.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const f of this.flashes) {
        const t = 1 - f.life / f.max;
        // 빨리 커지고 천천히 꺼진다 — 반대면 "번쩍"이 아니라 "스르륵"이 된다.
        const r = f.r * (0.45 + 0.55 * Math.sqrt(t));
        ctx.globalAlpha = (1 - t) ** 1.5;
        ctx.drawImage(glowCanvas(f.color), f.x - r, f.y - r, r * 2, r * 2);
      }
      ctx.restore();
    }

    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max) * (p.grow > 0 ? 0.55 : 1);
      ctx.fillStyle = p.color;
      const s = Math.round(p.size);
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
    }
    ctx.globalAlpha = 1;

    for (const r of this.rings) {
      const t = 1 - r.life / r.max;
      ctx.globalAlpha = Math.max(0, r.life / r.max);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.from + (r.to - r.from) * t, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const t of this.tosses) {
      drawWeaponSprite(ctx, t.weapon, t.x, t.y, t.spin, { alpha: Math.max(0, t.life / t.max) });
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.max(0, t.life / t.max);
      if (t.pixel > 0) {
        const c = digitCanvas(t.text, t.color);
        // 처음 몇 프레임만 한 칸 크게 — 숫자가 "튀어나오는" 느낌.
        const k = t.pixel + (t.life / t.max > 0.85 ? 1 : 0);
        ctx.drawImage(c, Math.round(t.x - (c.width * k) / 2), Math.round(t.y - (c.height * k) / 2), c.width * k, c.height * k);
        continue;
      }
      ctx.font = t.font;
      ctx.fillStyle = t.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
