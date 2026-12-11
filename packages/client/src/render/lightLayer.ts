/**
 * 조명 — 땅굴을 조금 어둡게, 사람·화톳불·고지 주변만 밝게.
 *
 * **지형에만 건다.** 지형 바로 다음, 개체보다 먼저 그린다. 그래서 캐릭터·투사체·
 * 이름표는 어둠에 절대 묻히지 않는다 — 가독성을 해치면 조명을 빼라는 조건을
 * 구조로 지킨 것이다. 버린 안: 개체까지 덮고 빛 구멍으로 살리기 — 빛 밖에 선 적이
 * 어두워져 "안 보이는 적"이 생긴다. 그건 시야 규칙이지 조명이 아니다.
 *
 * 비용: 화면 절반 해상도 캔버스 하나를 어둠으로 채우고, 미리 구운 원형 그라데이션으로
 * 빛 자리를 지운 뒤(destination-out), 한 번 합성한다. 빛 하나 = drawImage 하나.
 * 절반 해상도는 아트 픽셀(2px)과 같은 크기라 어둠의 계단도 도트처럼 보인다.
 */
import { PLAYER, STRUCTURES, TILE, tileCenter, tileXOf, tileYOf } from '@gojijeon/shared';
import type { ClientWorld } from '../net/clientWorld';
import type { SampledWorld } from '../net/snapshotBuffer';
import type { Camera } from './camera';
import { glowCanvas } from './effectPool';
import { outpostColor } from './outpostLayer';
import { LIGHT_VIS as L } from './visualConfig';

interface Light {
  x: number;
  y: number;
  r: number;
  /** 있으면 그 색으로 은은하게 물들인다(화톳불·고지). */
  tint: string | null;
}

/** 가운데가 완전히 뚫리고 가장자리로 갈수록 어둠이 남는 구멍 한 장. */
const makeHole = (): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.75)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  return c;
};

export class LightLayer {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D | null = this.canvas.getContext('2d');
  private hole: HTMLCanvasElement | null = null;
  private readonly lights: Light[] = [];

  draw(ctx: CanvasRenderingContext2D, world: ClientWorld, sample: SampledWorld, cam: Camera, nowMs: number): void {
    const lc = this.ctx;
    if (!L.enabled || !lc) return;
    this.collect(world, sample, nowMs);

    const k = L.resolution;
    const w = Math.ceil(cam.viewW * k) + 2;
    const h = Math.ceil(cam.viewH * k) + 2;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const hole = (this.hole ??= makeHole());
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, w, h);
    lc.fillStyle = `rgba(4,5,12,${L.darkness})`;
    lc.fillRect(0, 0, w, h);
    lc.globalCompositeOperation = 'destination-out';
    for (const l of this.lights) {
      const r = l.r * k;
      lc.drawImage(hole, (l.x - cam.left) * k - r, (l.y - cam.top) * k - r, r * 2, r * 2);
    }
    ctx.drawImage(this.canvas, cam.left, cam.top, w / k, h / k);

    // 따뜻한 빛은 어둠을 지우는 것과 별개로 색을 한 겹 더한다. 화톳불이 "불"로 보이게.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of this.lights) {
      if (!l.tint) continue;
      ctx.globalAlpha = L.tintAlpha;
      ctx.drawImage(glowCanvas(l.tint), l.x - l.r * 0.8, l.y - l.r * 0.8, l.r * 1.6, l.r * 1.6);
    }
    ctx.restore();
  }

  private collect(world: ClientWorld, sample: SampledWorld, nowMs: number): void {
    this.lights.length = 0;
    const snap = world.snapshot;
    if (!snap) return;
    for (const p of snap.players) {
      if (!p.alive) continue;
      const pose = sample.players.get(p.id) ?? p;
      const r = p.id === world.youId ? L.selfR : L.playerR;
      this.lights.push({ x: pose.x, y: pose.y - PLAYER.radius, r, tint: null });
    }
    // 불꽃이 흔들리면 빛도 흔들린다. 같이 안 흔들리면 그림 같은 불이 된다.
    const flicker = 1 + Math.sin(nowMs / 90) * 0.04 + Math.sin(nowMs / 37) * 0.03;
    for (const st of world.structures.values()) {
      const def = STRUCTURES[st.type];
      if (!def.heal) continue;
      this.lights.push({
        x: tileCenter(tileXOf(st.tile)), y: tileCenter(tileYOf(st.tile)),
        r: Math.max(L.fireR, def.heal.radius) * flicker, tint: def.color,
      });
    }
    const o = snap.outpost;
    if (o) {
      this.lights.push({ x: tileCenter(o.tx), y: tileCenter(o.ty) - TILE, r: L.outpostR, tint: outpostColor(o) });
    }
  }
}
