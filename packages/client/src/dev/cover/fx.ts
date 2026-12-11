/**
 * 커버의 "순간" 효과들 — 전부 게임에 있는 사건의 정지 화면이다.
 *
 * 폭발: effects.ts의 explosion(주황 번쩍 → 노랑·주황 불티 → 회색 연기 → 반경 링)과 같은 색.
 * 방패 막기: 게임은 파란 테(#93c5fd)를 울린다. 커버는 거기에 쇳불꽃을 얹는다.
 * 표창은 돌며 날고, 화살은 곧게 난다(projectileArt와 같은 구분).
 * 폭발은 고지보다 어둡게 둔다 — 가장 밝은 점은 언제나 고지 수정이어야 한다(커버 요구).
 */
import { WEAPONS, WeaponId } from '@gojijeon/shared';
import { teamColor } from '../../render/colors';
import { lighten } from '../../render/pixel/color';
import { fromRows, outline, type Grid } from '../../render/pixel/grid';
import { ARROW, PROP_OUTLINE, propPalette } from '../../render/pixel/propPixels';
import { WEAPON_OUTLINE } from '../../render/pixel/weaponPixels';
import { weaponGrid } from './actors';
import { DIRT, ORE, STONE, bandFill, blit, rng, tile, type Ctx } from './backdrop';
import { rotate, upscale } from './gridOps';

/** 기준점을 (x, y)에 두고 돌려 찍는다. */
const stamp = (c: Ctx, g: Grid, pivot: readonly [number, number], x: number, y: number, angle: number, alpha = 1): void => {
  const r = rotate(g, angle, pivot);
  blit(c, r.grid, x - r.pivot[0], y - r.pivot[1], alpha);
};

/** 꽉 찬 원판. 아래쪽 1/3은 그늘색 — 연기 덩이가 공이 아니라 뭉게구름으로 보인다. */
const disc = (c: Ctx, x: number, y: number, r: number, color: string, shade: string): void => {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      c.fillStyle = dy > r * 0.35 ? shade : color;
      c.fillRect(x + dx, y + dy, 1, 1);
    }
  }
};

export const paintExplosion = (c: Ctx, x: number, y: number, r: number, seed: number): void => {
  const rnd = rng(seed);
  // 연기는 불 뒤로, 위쪽으로 솟는다.
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (rnd() - 0.5) * 2.4;
    const d = r * (0.75 + rnd() * 0.6);
    const s = Math.round(r * (0.4 + rnd() * 0.25));
    disc(c, Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.8), s + 1, '#1c1917', '#1c1917');
    disc(c, Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.8), s, '#78716c', '#57534e');
  }
  // 반경 링: "여기까지 맞았다".
  bandFill(c, [x - r * 2, y - r, x + r * 2, y + r], '#fb923c', [0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0.35],
    (px, py) => Math.hypot(px - x, (py - y) * 2) / (r * 1.7));
  // 불덩이: 각도마다 반지름을 흔들어 별 모양 가장자리.
  const lobes = Array.from({ length: 9 }, () => 0.75 + rnd() * 0.45);
  const shape = (px: number, py: number): number => {
    const a = Math.atan2(py - y, px - x);
    const k = lobes[Math.floor(((a + Math.PI) / (Math.PI * 2)) * lobes.length) % lobes.length];
    return Math.hypot(px - x, py - y) / (r * k);
  };
  c.save();
  bandFill(c, [x - r * 2, y - r * 2, x + r * 2, y + r * 2], '#f97316', [1, 1, 1, 1, 1], shape);
  bandFill(c, [x - r, y - r, x + r, y + r], '#fb923c', [1, 1, 1], shape);
  bandFill(c, [x - r, y - r, x + r, y + r], '#fde68a', [1, 1], (px, py) => shape(px, py) * 1.6);
  c.restore();
  // 날아가는 블록과 불티.
  const blocks = [DIRT, ORE, STONE, DIRT];
  blocks.forEach((def, i) => {
    const a = -Math.PI / 2 + (i - 1.5) * 0.75 + (rnd() - 0.5) * 0.3;
    const d = r * (1.3 + rnd() * 0.5);
    const size = i % 2 ? 10 : 8;
    const g = outline(cropTile(tile(def, i, 0), size), PROP_OUTLINE);
    stamp(c, g, [g.w / 2, g.h / 2], x + Math.cos(a) * d, y + Math.sin(a) * d, rnd() * 1.4 - 0.7);
  });
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const d = r * (0.9 + rnd() * 0.9);
    c.fillStyle = i % 3 ? '#fde68a' : '#f97316';
    const len = 1 + Math.round(rnd() * 3);
    for (let k = 0; k < len; k++) {
      c.fillRect(Math.round(x + Math.cos(a) * (d + k)), Math.round(y + Math.sin(a) * (d + k) * 0.8), 1, 1);
    }
  }
};

const cropTile = (g: Grid, n: number): Grid => ({
  w: n,
  h: n,
  px: Array.from({ length: n * n }, (_, i) => g.px[Math.floor(i / n) * g.w + (i % n)]),
});

/** 날아가는 무기(표창·폭탄)와 그 뒤 잔상. `spin`이 있으면 잔상마다 돌려 회전이 보인다. */
const flying = (
  c: Ctx, id: WeaponId, x: number, y: number, dir: number, up: number, spin: number, ghosts: number,
): void => {
  const w = weaponGrid(id, false);
  if (!w) return;
  const g = upscale(w.grid, up, WEAPON_OUTLINE);
  const pivot: [number, number] = [g.w / 2, g.h / 2];
  const gap = g.w * 0.7;
  for (let i = ghosts; i >= 1; i--) {
    stamp(c, g, pivot, x - Math.cos(dir) * gap * i, y - Math.sin(dir) * gap * i, -spin * i, 0.5 / (i + 0.5));
  }
  stamp(c, g, pivot, x, y, 0);
};

export const paintShuriken = (c: Ctx, x: number, y: number, dir: number, up: number): void => {
  speedLines(c, x, y, dir, 46 * up, WEAPONS[WeaponId.SHURIKEN].color);
  flying(c, WeaponId.SHURIKEN, x, y, dir, up, 0.6, 3);
};

/** 던져진 폭탄 + 심지 불꽃. */
export const paintBomb = (c: Ctx, x: number, y: number, dir: number, up: number): void => {
  speedLines(c, x, y, dir, 30 * up, '#fde68a');
  flying(c, WeaponId.BOMB, x, y, dir, up, 0.35, 2);
  const k = 2 ** up;
  // 심지 끝(그림 오른쪽 위)에서 튀는 불티 — 십자 모양 반짝임.
  const sx = x + 4 * k;
  const sy = y - 4 * k;
  c.fillStyle = '#ffffff';
  c.fillRect(sx, sy, 1, 1);
  c.fillStyle = '#fde68a';
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, -2]]) c.fillRect(sx + dx, sy + dy, 1, 1);
};

export const paintArrow = (c: Ctx, x: number, y: number, dir: number, team: number, up: number): void => {
  speedLines(c, x, y, dir, 40 * up, '#e5e7eb');
  const g = upscale(outline(fromRows(ARROW.rows, propPalette(teamColor(team))), PROP_OUTLINE), up);
  stamp(c, g, [g.w / 2, g.h / 2], x, y, dir);
};

/** 진행 방향 뒤로 끌리는 가는 선 몇 줄. 끝으로 갈수록 옅다. */
const speedLines = (c: Ctx, x: number, y: number, dir: number, len: number, color: string): void => {
  const nx = -Math.sin(dir);
  const ny = Math.cos(dir);
  [-3, 0, 3].forEach((off, j) => {
    const l = len * (j === 1 ? 1 : 0.65);
    for (let t = 4; t < l; t++) {
      c.globalAlpha = 0.7 * (1 - t / l);
      c.fillStyle = color;
      c.fillRect(Math.round(x - Math.cos(dir) * t + nx * off), Math.round(y - Math.sin(dir) * t + ny * off), 1, 1);
    }
  });
  c.globalAlpha = 1;
};

/** 방패에 막힌 순간: 게임의 파란 테 + 사방으로 튀는 쇳불꽃. */
export const paintClash = (c: Ctx, x: number, y: number, r: number, seed: number): void => {
  const rnd = rng(seed);
  bandFill(c, [x - r - 2, y - r - 2, x + r + 3, y + r + 3], '#93c5fd', [0, 0, 0, 0, 0, 0.9, 0.5],
    (px, py) => Math.hypot(px - x, py - y) / (r * 1.15));
  for (let i = 0; i < 12; i++) {
    const a = rnd() * Math.PI * 2;
    const len = 3 + Math.round(rnd() * r * 0.8);
    for (let t = 1; t < len; t++) {
      c.fillStyle = t < 2 ? '#ffffff' : i % 2 ? '#fde68a' : '#e0f2fe';
      c.fillRect(Math.round(x + Math.cos(a) * t), Math.round(y + Math.sin(a) * t), 1, 1);
    }
  }
  c.fillStyle = '#ffffff';
  c.fillRect(x - 1, y - 1, 3, 3);
};

/** 고지의 맥동 링 두 겹(outpostLayer.drawPulseRings의 정지 화면). 바닥에 깔린 타원이다. */
export const paintPulseRings = (c: Ctx, x: number, y: number, rx: number, color: string): void => {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [k, a] of [[0.62, 0.55], [1, 0.3]] as const) {
    const ring = (px: number, py: number): number => Math.abs(Math.hypot((px - x) / (rx * k), (py - y) / (rx * k * 0.32)) - 1) * 28;
    bandFill(c, [x - rx - 2, y - rx * 0.4, x + rx + 2, y + rx * 0.4], lighten(color, 0.2), [a, a * 0.5], ring);
  }
  c.restore();
};
