/**
 * 포털 미리보기 영상 촬영 — 개발 전용(`npm run dev` 후 `/?showcase=landscape|portrait`).
 *
 * 포털 규격(https://docs.crazygames.com/requirements/game-covers/): 15~20초, 소리 없음,
 * 가로 1080p(16:9)와 세로 1080p(2:3), 첫 프레임은 정지 커버, 마우스 커서·문구·검은 띠 금지.
 *
 * 그래서 **게임 캔버스만** 녹화한다. HUD·커서는 DOM이라 애초에 안 찍힌다. 내 자리는
 * 봇이 조종하고(어려움, 팀전 4대4), 내가 고지에 닿아 싸움이 붙는 순간부터 찍는다
 * (HILL_TILES 참고). 녹화용 캔버스를 따로 두는 이유는 정확한 출력 해상도와 첫 프레임 커버다.
 *
 * 상태는 document.title로 알린다(자동화가 끝났는지 읽을 수 있게).
 */
import { ModeId, Phase, TILE } from '@gojijeon/shared';
import type { Connection } from '../net/connection';
import type { ClientWorld } from '../net/clientWorld';
import { lang } from '../i18n';
import { saveLang } from '../net/session';

const FORMATS = {
  landscape: { w: 1920, h: 1080, cover: 'cover-1920x1080.png' },
  portrait: { w: 1080, h: 1620, cover: 'cover-800x1200.png' },
} as const;
type Format = keyof typeof FORMATS;

/** 커버 정지 화면 길이. 너무 짧으면 첫 프레임만 커버이고 바로 게임으로 튄다. */
const COVER_MS = 1200;
/**
 * 언제부터 찍나: 내가 고지 근처(HILL_TILES 안)에 있고, 고지가 점령·경합 중이거나 다른
 * 사람이 가까이 있을 때. 처음에는 "전투 시작 직전"부터 찍었는데, 봇 조종은 무기부터 캐러
 * 가서 19초 내내 입구에서 땅만 팠다. 고지 싸움이 이 게임의 얼굴이다.
 */
const HILL_TILES = 6;
const CROWD_TILES = 9;
/** 그런 순간이 이만큼 안 오면 그냥 찍는다(멈춰 버리지 않게). */
const GIVE_UP_MS = 120_000;

export interface ShowcaseDeps {
  conn: Connection;
  world: ClientWorld;
  canvas: HTMLCanvasElement;
  name: string;
}

const status = (s: string): void => {
  document.title = `showcase: ${s}`;
};

const loadImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

/** 녹화 형식. 포털이 형식을 밝히지 않아 mp4(H.264)를 먼저, 안 되면 webm. */
const pickMime = (): { mime: string; ext: 'mp4' | 'webm' } => {
  for (const mime of ['video/mp4;codecs=avc1.640028', 'video/mp4']) {
    if (MediaRecorder.isTypeSupported(mime)) return { mime, ext: 'mp4' };
  }
  return { mime: 'video/webm;codecs=vp9', ext: 'webm' };
};

/** 원본을 비율을 지키며 꽉 채우고 넘치는 쪽을 잘라 낸다(검은 띠 금지). */
const drawCover = (
  ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, w: number, h: number,
): void => {
  const k = Math.max(w / sw, h / sh);
  const dw = sw * k;
  const dh = sh * k;
  ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
};

export const runShowcase = async ({ conn, world, canvas, name }: ShowcaseDeps): Promise<void> => {
  const format: Format = new URLSearchParams(location.search).get('showcase') === 'portrait' ? 'portrait' : 'landscape';
  // 포털은 20초를 넘기면 자른다. 커버 정지 화면을 포함해 넉넉히 안쪽으로.
  const secs = Number(new URLSearchParams(location.search).get('secs')) || 18.5;
  // 포털 이용자 대부분이 영어권이다. 이름표·캔버스 글자를 영어로 찍는다.
  if (lang() !== 'en') {
    saveLang('en');
    location.reload();
    return;
  }
  const { w, h, cover: coverName } = FORMATS[format];
  const cover = await loadImage(`/__marketing/${coverName}`);
  status(`starting ${format}${cover ? '' : ' (no cover)'}`);

  conn.autopilot = true;
  conn.createRoom({ name, mode: ModeId.TEAM, single: true, bots: 7, difficulty: 'hard' });

  // 고지 싸움이 벌어지는 순간까지 기다린다.
  let combatSince = 0;
  await new Promise<void>((resolve) => {
    const check = (): void => {
      const s = world.snapshot;
      const me = world.me;
      if (s && s.phase === Phase.COMBAT) {
        if (combatSince === 0) combatSince = performance.now();
        const hx = (s.outpost.tx + 0.5) * TILE;
        const hy = (s.outpost.ty + 0.5) * TILE;
        const near = (p: { x: number; y: number }, tiles: number): boolean =>
          Math.hypot(p.x - hx, p.y - hy) < tiles * TILE;
        const atHill = me !== null && me.alive && near(me, HILL_TILES);
        const crowd = s.players.filter((p) => p.alive && p.id !== world.youId && near(p, CROWD_TILES)).length;
        const action = s.outpost.capturing !== null || s.outpost.contested || crowd > 0;
        status(`waiting — ${atHill ? 'at hill' : 'travelling'}, crowd ${crowd}`);
        if ((atHill && action) || performance.now() - combatSince > GIVE_UP_MS) {
          resolve();
          return;
        }
      }
      requestAnimationFrame(check);
    };
    check();
  });

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  if (!octx) throw new Error('2D canvas unavailable');
  octx.imageSmoothingEnabled = false;

  const { mime, ext } = pickMime();
  // 문서에 붙지 않은 캔버스는 captureStream(30)으로 두면 첫 프레임만 찍혔다(실측: 19초 녹화가
  // 프레임 1장). 그릴 때마다 requestFrame으로 직접 밀어 넣는다.
  const stream = out.captureStream(0);
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  const done = new Promise<void>((resolve) => { rec.onstop = () => resolve(); });

  const start = performance.now();
  const paint = (): void => {
    const t = performance.now() - start;
    if (t < COVER_MS && cover) drawCover(octx, cover, cover.naturalWidth, cover.naturalHeight, w, h);
    else drawCover(octx, canvas, canvas.width, canvas.height, w, h);
    track.requestFrame();
    if (rec.state === 'recording') requestAnimationFrame(paint);
  };
  // 조각(timeslice)으로 나눠 받으면 mp4의 길이 정보가 첫 조각 기준으로 남았다. 한 번에 받는다.
  rec.start();
  paint();
  status(`recording ${format} ${secs}s (${ext})`);
  window.setTimeout(() => rec.stop(), secs * 1000);
  await done;

  const blob = new Blob(chunks, { type: mime });
  const file = `preview-${format}.${ext}`;
  const res = await fetch(`/__save?name=${file}`, { method: 'POST', body: blob });
  status(res.ok ? `saved ${file} ${(blob.size / 1e6).toFixed(1)}MB` : `save failed ${res.status}`);
};
