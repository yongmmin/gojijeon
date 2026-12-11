/**
 * 커버 한 장 = 레이아웃 하나. 세 겹(뒤: 하늘·고지·빛기둥 / 중간: 먼 땅·중경 캐릭터 /
 * 앞: 큰 흙 단면·주인공)을 아트 해상도 캔버스에 쌓고, 마지막에 정수 배로 늘린다.
 *
 * 세 장의 차이는 이 파일이 아니라 layouts.ts의 숫자다 — 같은 장면 문법이라 세 장이
 * 같은 비주얼·분위기를 유지한다(포털 요구).
 */
import { teamColor } from '../../render/colors';
import { actorCanvas, type ActorSpec } from './actors';
import {
  blit, paintBeam, paintDebris, paintField, paintFog, paintGlow, paintBeacon, paintGround, paintHillBase, paintHole,
  paintShadow, paintSky, paintSparks, paintVignette, type Ctx,
} from './backdrop';
import { paintArrow, paintBomb, paintClash, paintExplosion, paintPulseRings, paintShuriken } from './fx';
import { lighten } from '../../render/pixel/color';
import { titleGrid } from './titleFont';

/** 장면에 박힌 순간들. 전부 게임의 사건(폭발·투사체·막기)이다. */
export type CoverFx =
  | { kind: 'explosion'; x: number; y: number; r: number }
  | { kind: 'shuriken' | 'bomb'; x: number; y: number; dir: number; up: number }
  | { kind: 'arrow'; x: number; y: number; dir: number; team: number; up: number }
  | { kind: 'clash'; x: number; y: number; r: number };

const paintFx = (c: Ctx, f: CoverFx, seed: number): void => {
  switch (f.kind) {
    case 'explosion': return paintExplosion(c, f.x, f.y, f.r, seed);
    case 'shuriken': return paintShuriken(c, f.x, f.y, f.dir, f.up);
    case 'bomb': return paintBomb(c, f.x, f.y, f.dir, f.up);
    case 'arrow': return paintArrow(c, f.x, f.y, f.dir, f.team, f.up);
    case 'clash': return paintClash(c, f.x, f.y, f.r, seed);
  }
};

export interface CoverLayout {
  /** 저장 파일 이름. */
  name: string;
  /** 출력 픽셀 크기와 아트 1칸당 출력 픽셀(정수). */
  W: number;
  H: number;
  P: number;
  title: { lines: string[]; cell: number; y: number };
  /** 고지 단상 윗면 아래 가장자리 가운데, 그리고 Scale2x 횟수. */
  hill: { x: number; y: number; up: number };
  /** 고지 주인 팀. 빛기둥·깃발·후광이 이 색이다. */
  owner: number;
  horizon: number;
  ground: { top: number; up: number };
  /** 주인공이 튀어나오는 땅굴 입구(앞 땅 위). */
  holes: Array<{ x: number; y: number; rx: number }>;
  /** 뒤 → 앞 순서. 뒤에 오는 사람이 앞에 그려진다. */
  mids: ActorSpec[];
  /** hover: 땅에서 떠 있는 높이(뛰어드는 순간). 떠 있으면 발밑에 흙이 튄다. */
  heroes: Array<ActorSpec & { hover?: number }>;
  /** 중경 사람들 위(앞 땅 아래)와, 주인공 위에 얹는 순간들. */
  midFx: CoverFx[];
  frontFx: CoverFx[];
  seed: number;
}

const drawActor = (c: Ctx, a: ActorSpec, ground: number, light: { x: number; color: string }): void => {
  paintShadow(c, a.x, ground, 7 * 2 ** a.up);
  const { canvas, fx, fy } = actorCanvas({ ...a, rim: { dx: Math.sign(light.x - a.x) || 1, color: light.color } });
  c.drawImage(canvas, Math.round(a.x - fx), Math.round(a.y - fy));
};

export const renderArt = (L: CoverLayout): HTMLCanvasElement => {
  const w = Math.ceil(L.W / L.P);
  const h = Math.ceil(L.H / L.P);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('2D canvas unavailable');
  c.imageSmoothingEnabled = false;
  const owner = teamColor(L.owner);

  // 뒤
  paintSky(c, w, L.horizon, L.seed);
  paintField(c, w, L.horizon, h, L.hill.x, L.seed + 1);
  paintFog(c, w, L.horizon, h, 0.5);
  paintHillBase(c, L.hill.x, L.hill.y, L.hill.up);
  // 후광은 단상 위에 가산으로 — 앞면까지 금빛으로 물들어야 "빛나는 곳"이다.
  paintGlow(c, L.hill.x, L.hill.y, Math.round(w * 0.42), owner);
  const { crystalY } = paintBeacon(c, L.hill.x, L.hill.y, L.hill.up, owner);
  paintBeam(c, L.hill.x, crystalY, 22, owner);
  paintGlow(c, L.hill.x, crystalY, 22, '#ffffff');
  paintGlow(c, L.hill.x, crystalY, 60, owner);
  paintPulseRings(c, L.hill.x, L.hill.y - 14, Math.round(w * 0.2), owner);
  paintSparks(c, L.hill.x, L.hill.y - 10, Math.round(w * 0.3), owner, Math.round(w / 2), L.seed + 2);

  // 중간
  const light = { x: L.hill.x, color: lighten(owner, 0.55) };
  for (const a of L.mids) drawActor(c, a, a.y, light);
  L.midFx.forEach((f, i) => paintFx(c, f, L.seed + 10 + i));

  // 앞
  paintGround(c, w, L.ground.top, h, L.ground.up, L.seed + 3);
  for (const hole of L.holes) paintHole(c, hole.x, hole.y, hole.rx, Math.round(hole.rx * 0.38));
  for (const a of L.heroes) {
    const lift = a.hover ?? 0;
    drawActor(c, { ...a, y: a.y - lift }, a.y, light);
    if (lift) paintDebris(c, a.x, a.y, 28 + lift * 2, 16, 1, L.seed + a.x);
  }
  L.frontFx.forEach((f, i) => paintFx(c, f, L.seed + 20 + i));
  paintVignette(c, w, h);

  const title = titleGrid(L.title.lines, L.title.cell);
  blit(c, title, Math.round((w - title.w) / 2), L.title.y);
  return canvas;
};

/** 아트 캔버스 → 출력 크기. 정수 배로만 늘리고, 넘친 몇 px는 가운데 기준으로 잘라낸다. */
export const renderCover = (L: CoverLayout): HTMLCanvasElement => {
  const art = renderArt(L);
  const out = document.createElement('canvas');
  out.width = L.W;
  out.height = L.H;
  const c = out.getContext('2d');
  if (!c) throw new Error('2D canvas unavailable');
  c.imageSmoothingEnabled = false;
  const ox = Math.floor((art.width * L.P - L.W) / 2);
  const oy = Math.floor((art.height * L.P - L.H) / 2);
  c.drawImage(art, -ox, -oy, art.width * L.P, art.height * L.P);
  return out;
};
