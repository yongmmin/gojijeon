/**
 * 고지 점령의 절정 — 이 게임의 이름이 걸린 순간을 화면 전체가 받아 준다.
 *
 * 두 구간이 있다.
 *  1) **마지막 3초**(스냅샷 상태): 고지 위에 3·2·1이 크게 뜨고, 반경 링이 게이지까지
 *     조여든다. 서 있는 사람도, 막으러 뛰어오는 사람도 "지금 막아야 한다"를 읽는다.
 *  2) **점령 순간**(capture 사건): 카메라 줌 펀치 + 화면 번쩍임 + 폭죽·꽃가루 +
 *     왕관이 떨어진다 + 배너. 빼앗긴 사람에게는 붉은 번쩍임과 다른 배너.
 *
 * effects.ts의 capture(빛 폭발·링·흔들림)는 그대로 두고 그 위에 얹는다 — 그쪽은
 * 고지 자리의 "터짐", 여기는 화면 전체의 "절정"이다.
 *
 * 점령 진행 자체를 서버에 새 사건으로 달라고 하지 않았다. 진행도·경합·주인이
 * 이미 스냅샷에 실려 오므로 카운트다운은 그것만으로 계산된다.
 */
import {
  ModeId, tileCenter,
  type GameEvent, type NetOutpost, type TeamId,
} from '@gojijeon/shared';
import type { ClientWorld } from '../net/clientWorld';
import { t } from '../i18n';
import { teamColor, withAlpha } from './colors';
import { darken } from './pixel/color';
import { CAPTURE_SEC, captureCountdown, captureKind, type CaptureKind } from './pixel/fx';
import { textGrid } from './pixel/pixelFont';
import type { PropArt } from './pixel/propPixels';
import type { Particles } from './particles';
import { propSprite } from './propSprite';
import { drawSprite, gridCanvas } from './spriteCache';
import { teamLabel } from './teamLabel';
import { CLIMAX as C, OUTPOST_VIS } from './visualConfig';

export type BannerVariant = 'gold' | 'lost' | 'plain';

/** 점령 순간 하나. 그 뒤 몇 초 동안 그림이 이것을 본다. */
interface Moment {
  at: number;
  x: number;
  y: number;
  kind: CaptureKind;
  color: string;
}

/** 금관. 별도 도트 파일에 두지 않았다 — 이 연출에서만 쓰는 한 장이다. */
const CROWN: PropArt = {
  rows: [
    'K....K....K',
    'C...CHC...C',
    'CC.CCCCC.CC',
    'CCCCCRCCCCC',
    'CHCCCCCCCHC',
    'ccccccccccc',
  ],
  grip: [5.5, 6],
};

const digits = new Map<string, HTMLCanvasElement>();
const digitCanvas = (n: number, color: string): HTMLCanvasElement => {
  const key = `${n}|${color}`;
  let c = digits.get(key);
  if (!c) {
    c = gridCanvas(textGrid(String(n), color, darken(color, 0.3), '#0b0d12'));
    digits.set(key, c);
  }
  return c;
};

export interface ClimaxHooks {
  banner(title: string, sub: string, variant: BannerVariant): void;
}

export class HillClimax {
  private moment: Moment | null = null;
  /** 직전 프레임의 고지 주인. capture 사건이 온 프레임의 스냅샷엔 이미 새 주인이 있다. */
  private ownerBefore: TeamId | null = null;
  /** 이번에 보이는 숫자와 바뀐 시각(숫자가 바뀌는 순간 튀어 오르게). */
  private count: number | null = null;
  private countAt = 0;
  /** 진행도가 마지막으로 바뀔 때 올랐는가(되돌아가는 중엔 세지 않는다). */
  private lastProgress = 0;
  private rising = false;
  /** 시차를 두고 터질 폭죽. */
  private readonly fireworks: Array<{ at: number; x: number; y: number; color: string }> = [];

  constructor(private readonly bits: Particles, private readonly hooks: ClimaxHooks) {}

  ingest(events: readonly GameEvent[], world: ClientWorld, nowMs: number): void {
    const me = world.me;
    const myTeam = me && !me.spectating ? me.team : null;
    for (const ev of events) {
      if (ev.t !== 'capture') continue;
      const kind = captureKind(ev.team, this.ownerBefore, myTeam);
      this.start(ev.x, ev.y, ev.team, kind, nowMs);
      this.announce(world, ev.team, kind);
      this.ownerBefore = ev.team;
    }
    const o = world.snapshot?.outpost;
    if (!o) return;
    this.ownerBefore = o.owner;
    if (o.progress !== this.lastProgress) {
      this.rising = o.progress > this.lastProgress;
      this.lastProgress = o.progress;
    }
    const n = captureCountdown(o, this.rising);
    if (n !== this.count) {
      this.count = n;
      this.countAt = nowMs;
    }
  }

  private start(x: number, y: number, team: TeamId, kind: CaptureKind, nowMs: number): void {
    const color = kind === 'lost' ? C.lost : kind === 'mine' ? C.gold : teamColor(team);
    this.moment = { at: nowMs, x, y, kind, color };
    const confetti = [C.gold, '#ffffff', teamColor(team), '#f472b6', '#4ade80', '#60a5fa'];
    const per = Math.ceil(C.confettiCount / confetti.length);
    for (const c of confetti) {
      this.bits.burst(x, y - 30, per, C.confettiSpeed, {
        life: C.confettiLifeMs, size: 4, color: c, gravity: 160, flutter: 0.012,
      }, 220);
    }
    for (let i = 0; i < C.fireworks; i++) {
      const a = (i / C.fireworks) * Math.PI * 2 + Math.random() * 0.6;
      const r = OUTPOST_VIS.gaugeRadius * 2.5 + Math.random() * 40;
      this.fireworks.push({
        at: nowMs + (i + 1) * C.fireworkGapMs,
        x: x + Math.cos(a) * r,
        y: y - 50 + Math.sin(a) * r * 0.5,
        color: i % 2 === 0 ? C.gold : teamColor(team),
      });
    }
  }

  private announce(world: ClientWorld, team: TeamId, kind: CaptureKind): void {
    const name = teamLabel(world, team);
    if (kind === 'mine') {
      const title = world.mode === ModeId.TEAM ? t('announce.hillTeam') : t('announce.hillYou');
      this.hooks.banner(title, t('announce.hillYouSub'), 'gold');
    } else if (kind === 'lost') {
      this.hooks.banner(t('announce.hillLost'), t('announce.hillTaken', { name }), 'lost');
    } else {
      this.hooks.banner(t('announce.hillTaken', { name }), '', 'plain');
    }
  }

  update(nowMs: number): void {
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const f = this.fireworks[i];
      if (f.at > nowMs) continue;
      this.fireworks.splice(i, 1);
      this.bits.burst(f.x, f.y, C.fireworkSparks, C.confettiSpeed * 0.8, {
        life: C.confettiLifeMs * 0.5, size: 2, color: f.color, gravity: 90,
      });
      this.bits.burst(f.x, f.y, 6, C.confettiSpeed * 0.3, {
        life: C.confettiLifeMs * 0.35, size: 4, color: '#ffffff', gravity: 40,
      });
    }
  }

  /** 카메라 줌 배율(1 = 평소). 당기는 건 빠르게, 놓는 건 천천히. */
  zoom(nowMs: number): number {
    const m = this.moment;
    if (!m) return 1;
    const age = nowMs - m.at;
    const amp = C.punchAmp * (m.kind === 'other' ? C.otherScale : 1);
    if (age < C.punchInMs) return 1 + amp * Math.sin((age / C.punchInMs) * Math.PI / 2);
    const out = (age - C.punchInMs) / C.punchOutMs;
    return out >= 1 ? 1 : 1 + amp * (1 - out) ** 2;
  }

  /** 카메라 안(월드 좌표). 조여드는 링 → 왕관 → 카운트다운 숫자. */
  drawWorld(ctx: CanvasRenderingContext2D, o: NetOutpost | undefined, nowMs: number): void {
    if (!o) return;
    const cx = tileCenter(o.tx);
    const cy = tileCenter(o.ty);
    if (this.count !== null && o.capturing !== null) this.drawCountdown(ctx, o, cx, cy, nowMs);
    this.drawCrown(ctx, cx, cy, nowMs);
  }

  private drawCountdown(ctx: CanvasRenderingContext2D, o: NetOutpost, cx: number, cy: number, nowMs: number): void {
    const color = teamColor(o.capturing ?? 0);
    const left = Math.max(0, (1 - o.progress) * CAPTURE_SEC);
    // 반경 → 게이지 링까지 남은 시간만큼 조여든다. 숫자가 바뀔 때마다 한 번 굵어진다(맥박).
    const f = Math.min(1, left / C.countdownSec);
    const r = OUTPOST_VIS.gaugeRadius + (o.radius - OUTPOST_VIS.gaugeRadius) * f;
    const since = nowMs - this.countAt;
    const beat = Math.max(0, 1 - since / C.ringBeatMs) ** 3;
    ctx.save();
    ctx.lineWidth = C.ringWidth * (1 + 1.5 * beat);
    ctx.strokeStyle = withAlpha(color, 0.55 + 0.45 * beat);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = withAlpha('#ffffff', 0.5 * beat);
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const c = digitCanvas(this.count ?? 0, this.count === 1 ? '#ffffff' : color);
    // 바뀐 순간 한 단 크게 튀었다가 제자리로. 도트 칸 단위(정수)로만 키운다 — 번지지 않게.
    const k = C.countdownPx + (since < C.countdownPopMs ? 3 : 0);
    const w = c.width * k;
    const h = c.height * k;
    ctx.drawImage(c, Math.round(cx - w / 2), Math.round(cy - C.countdownLift - h / 2), w, h);
  }

  private drawCrown(ctx: CanvasRenderingContext2D, cx: number, cy: number, nowMs: number): void {
    const m = this.moment;
    if (!m || m.kind === 'lost') return;
    const age = nowMs - m.at;
    const end = C.crownDropMs + C.crownHoldMs + C.crownFadeMs;
    if (age >= end) return;
    // 떨어져서 한 번 튀고 앉는다(바운스 이징). 상징물 꼭대기 위.
    const p = Math.min(1, age / C.crownDropMs);
    const fall = 1 - bounce(p);
    const restY = cy - OUTPOST_VIS.monumentH - 14;
    const y = restY - fall * C.crownDropPx;
    const fade = age > C.crownDropMs + C.crownHoldMs
      ? 1 - (age - C.crownDropMs - C.crownHoldMs) / C.crownFadeMs
      : 1;
    drawSprite(ctx, propSprite('crown', CROWN, C.gold), cx, y, 0, { scale: C.crownScale, alpha: fade });
  }

  /** 카메라 밖(화면 고정). 점령 순간의 전면 번쩍임. */
  drawScreen(ctx: CanvasRenderingContext2D, w: number, h: number, nowMs: number): void {
    const m = this.moment;
    if (!m) return;
    const t = (nowMs - m.at) / C.flashMs;
    if (t >= 1) return;
    const a = C.flashAlpha * (m.kind === 'other' ? C.otherScale : 1) * (1 - t) ** 2;
    ctx.fillStyle = withAlpha(m.color, a);
    ctx.fillRect(0, 0, w, h);
  }

  clear(): void {
    this.moment = null;
    this.count = null;
    this.fireworks.length = 0;
  }
}

/** 바닥에 닿아 한 번 튀는 이징(0→1). */
const bounce = (p: number): number => {
  if (p < 0.7) return (p / 0.7) ** 2;
  const q = (p - 0.85) / 0.15;
  return 1 - 0.12 * (1 - q * q);
};
