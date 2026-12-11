/**
 * 휘두르기 모션.
 *
 * **타이밍은 전부 서버 값에서 나온다** — windupTicks/recoverTicks와 스냅샷의
 * `swing`. 클라가 제 마음대로 속도를 정하면 "맞았는데 아직 안 휘두른" 화면이
 * 나온다. 여기서 정하는 것은 모양(각도·거리)뿐이다.
 *
 * 한 번의 공격은 세 국면이다.
 *  1. 선딜 — `swing > 0`. 뒤로 젖히며 당긴다. 선딜이 긴 무기일수록 오래 젖힌다.
 *  2. 타격 — `swing`이 0이 되는 순간부터 짧게. 앞으로 터져 나가고 궤적이 남는다.
 *  3. 후딜 — 나머지 시간 동안 원래 자세로 돌아온다.
 *
 * `swing`은 판정 순간 0이 되고 후딜은 스냅샷에 없다. 그래서 "방금 때렸다"를
 * 클라가 기억해야 한다(SwingAnim).
 *
 * 순수 함수다 — DOM도 캔버스도 모른다. 그래서 노드에서 위상별 값을 찍어
 * 검증할 수 있다.
 */
import { TICK_MS, type GameEvent, type NetPlayer, type PlayerId, type WeaponDef } from '@gojijeon/shared';
import { SWING } from './visualConfig.js';

export type SwingPhase = 'idle' | 'windup' | 'strike' | 'recover';

export interface SwingPose {
  readonly phase: SwingPhase;
  /** aim에 더할 상대 각(rad). 음수면 뒤로 젖힌 상태. */
  readonly angle: number;
  /** 손에서 앞으로 밀어낸 거리(px). 음수면 몸쪽으로 당김. */
  readonly reach: number;
  /** 궤적 잔상의 진하기 0..1. 0이면 안 그린다. */
  readonly trail: number;
  /** 잔상이 시작되는 상대 각(rad). angle까지 훑은 것으로 그린다. */
  readonly trailFrom: number;
  /** 무기 변형(활 시위 당김) 0..1. */
  readonly pull: number;
  /** 선딜 진행도 0..1. 부채꼴 예고의 진하기로 쓴다. */
  readonly charge: number;
  /** 몸이 조준 방향으로 움직인 거리(px). 음수면 뒤로 젖힘. */
  readonly lean: number;
  /** 타격 직후 실제 판정 범위를 보여 줄 진하기 0..1. 근접만. */
  readonly flash: number;
  /** 이번 타격이 누군가를 맞혔는가. 판정 범위를 밝게/점선으로 가른다. */
  readonly connected: boolean;
}

const IDLE: SwingPose = {
  phase: 'idle', angle: 0, reach: 0, trail: 0, trailFrom: 0, pull: 0, charge: 0,
  lean: 0, flash: 0, connected: false,
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * 부채꼴이 좁을수록 "찌르기"로 읽는다. 창은 앞뒤 직선 이동이 크고 회전이 작으며,
 * 단검은 반대다. 무기 id로 분기하지 않고 레지스트리 수치만으로 갈린다.
 */
const stabWeight = (def: WeaponDef): number =>
  clamp01(1 - def.halfArc / (Math.PI / 4)) * 0.85;

const arcSpan = (def: WeaponDef): number =>
  Math.min(SWING.arcMax, Math.max(SWING.arcMin, def.halfArc * 2.4));

/** 선딜은 길수록 크게 젖힌다 — 창의 큰 동작이 "지금 피해라"가 된다. */
const windupScale = (def: WeaponDef): number =>
  // 하한을 0.55에서 0.8로 올렸다. 선딜이 짧은 곡괭이·단검이 거의 안 젖혀서 "들었다
  // 내려친다"가 안 보였다. 긴 무기와의 차이는 여전히 남는다.
  clamp01(0.8 + (def.windupTicks * TICK_MS) / 1500);

/**
 * 0이면 겨눠서 쏘는 것(활), 1에 가까우면 손목으로 뿌리는 것(표창).
 * 겨눌 시간이 있느냐 없느냐가 그대로 자세가 된다.
 */
const flick = (def: WeaponDef): number =>
  clamp01(1 - def.windupTicks / SWING.flickWindupTicks);

/**
 * 평소 자세의 각. 근접 무기는 위로 치켜들고(음수 = 화면 위쪽으로 — 오른쪽을 볼 때 기준,
 * 왼쪽은 그리는 쪽에서 좌우 대칭으로 뒤집는다), 나머지는 조준 방향 그대로다.
 * 휘두르기의 모든 각은 이 자세에서 출발해 이 자세로 돌아온다.
 */
const restAngle = (def: WeaponDef): number =>
  def.kind === 'melee' ? -SWING.carry * (1 - stabWeight(def)) : 0;

const restPose = (def: WeaponDef): SwingPose => ({ ...IDLE, angle: restAngle(def) });

/**
 * 가장 높이 젖힌 각. 치켜든 자세(rest)에서 **한 번 더** 뒤로 넘긴다 — 처음에는 rest와
 * 거의 같은 각까지만 젖혀서 "들었다가 내려친다"가 보이지 않았다. 머리 뒤로 넘어가
 * 반대쪽으로 꺾여 보이지 않게 반 바퀴 조금 안에서 멈춘다.
 */
const topAngle = (def: WeaponDef): number => {
  const stab = stabWeight(def);
  return Math.max(-Math.PI * 0.85, restAngle(def) - arcSpan(def) * SWING.backRatio * (1 - stab * 0.6));
};

/**
 * @param swing 판정까지 남은 틱. 0이면 대기.
 * @param sinceHitMs 마지막 타격으로부터 지난 시간(ms). 타격 기록이 없으면 Infinity.
 * @param connected 그 타격이 누군가를 맞혔는가.
 */
export const swingPose = (
  def: WeaponDef, swing: number, sinceHitMs: number, connected = false,
): SwingPose => {
  if (swing > 0) return windupPose(def, clamp01(1 - swing / Math.max(1, def.windupTicks)));

  const recoverMs = Math.max(1, def.recoverTicks * TICK_MS);
  const flash = def.kind === 'melee' && sinceHitMs >= 0 && sinceHitMs < SWING.strikeFlashMs
    ? 1 - sinceHitMs / SWING.strikeFlashMs
    : 0;
  const r = hitstopped(sinceHitMs, recoverMs, connected) / recoverMs;
  if ((r >= 1 || r < 0) && flash === 0) return restPose(def);
  const pose = r >= 1 || r < 0 ? restPose(def) : afterHitPose(def, r);
  return { ...pose, flash, connected };
};

/**
 * 히트스톱: 맞혔다면 베기 한가운데서 잠깐 멈춘다. 시간을 그만큼 늦춰 읽는 것으로 구현한다 —
 * 후딜 전체 길이는 늘어나지 않고 끝부분만 압축된다(서버 판정 타이밍과 어긋나지 않게).
 */
const hitstopped = (sinceMs: number, recoverMs: number, connected: boolean): number => {
  if (!connected) return sinceMs;
  const stopAt = recoverMs * SWING.strikeRatio * 0.55;
  if (sinceMs < stopAt) return sinceMs;
  if (sinceMs < stopAt + SWING.hitstopMs) return stopAt;
  // 멈춘 만큼을 남은 구간에 고르게 나눠 갚는다 — 끝 시각은 원래와 같다.
  const left = recoverMs - stopAt;
  const after = sinceMs - stopAt - SWING.hitstopMs;
  const span = Math.max(1, left - SWING.hitstopMs);
  return stopAt + Math.min(left, (after / span) * left);
};

const windupPose = (def: WeaponDef, p: number): SwingPose => {
  const e = easeOut(p) * windupScale(def);
  const charge = p;
  switch (def.kind) {
    case 'ranged': {
      // 당기는 쪽은 뒤로 물러나기만 하고, 뿌리는 쪽은 손목을 크게 젖힌다.
      const f = flick(def);
      return {
        phase: 'windup',
        angle: -(0.14 + 1.05 * f) * e,
        reach: -(3 + 3 * f) * e,
        trail: 0, trailFrom: 0, pull: easeOut(p), charge,
        lean: -SWING.leanBack * 0.5 * e, flash: 0, connected: false,
      };
    }
    case 'throwable':
      return {
        phase: 'windup', angle: -1.15 * e, reach: -4 * e, trail: 0, trailFrom: 0, pull: 0, charge,
        lean: -SWING.leanBack * e, flash: 0, connected: false,
      };
    case 'shield':
      return {
        phase: 'windup', angle: 0, reach: -3 * e, trail: 0, trailFrom: 0, pull: 0, charge,
        lean: -SWING.leanBack * 0.5 * e, flash: 0, connected: false,
      };
    default: {
      const stab = stabWeight(def);
      return {
        phase: 'windup',
        angle: lerp(restAngle(def), topAngle(def), e),
        reach: -def.range * SWING.thrustRatio * SWING.windupPull * e,
        trail: 0, trailFrom: 0, pull: 0, charge,
        // 선딜이 긴 무기일수록 몸까지 크게 젖힌다 — 상대에게는 "지금 피해라"다.
        lean: -SWING.leanBack * e, flash: 0, connected: false,
      };
    }
  }
};

const afterHitPose = (def: WeaponDef, r: number): SwingPose => {
  const striking = r < SWING.strikeRatio;
  const phase: SwingPhase = striking ? 'strike' : 'recover';
  const s = clamp01(r / SWING.strikeRatio);

  switch (def.kind) {
    // 당긴 쪽은 반동으로 뒤로 밀리고, 뿌린 쪽은 손이 앞으로 따라 나간다.
    // 시위는 이미 풀렸으므로 pull은 어느 쪽이든 0이다.
    case 'ranged': {
      const f = flick(def);
      const decay = (1 - r) ** 2;
      return {
        phase,
        angle: (0.12 + 0.75 * f) * decay,
        reach: -SWING.bowRecoil * (1 - f) * decay + SWING.throwPush * 0.55 * f * decay,
        trail: f * 0.35 * decay, trailFrom: -0.9, pull: 0, charge: 0,
        lean: (f * SWING.leanForward * 0.5 - (1 - f) * SWING.leanBack) * decay, flash: 0, connected: false,
      };
    }
    // 던지는 팔이 앞으로 뻗었다가 돌아온다. 무기는 이미 손을 떠났을 수 있다.
    case 'throwable':
      return {
        // 던지기 잔상은 팔이 지나간 흔적일 뿐이다. 베기만큼 진하면 폭발처럼 보인다.
        phase, angle: 0.7 * (1 - r) ** 1.5, reach: SWING.throwPush * (1 - r) ** 1.5,
        trail: (1 - r) ** 2 * 0.22, trailFrom: -0.6, pull: 0, charge: 0,
        lean: SWING.leanForward * (1 - r) ** 2, flash: 0, connected: false,
      };
    case 'shield':
      return {
        phase, angle: 0, reach: SWING.shieldPush * (1 - r) ** 2,
        trail: 0, trailFrom: 0, pull: 0, charge: 0,
        lean: SWING.leanForward * (1 - r) ** 2, flash: 0, connected: false,
      };
    default: {
      const span = arcSpan(def);
      // 젖힌 꼭대기에서 출발해 조준선을 지나 반대편까지 내려친다.
      const back = topAngle(def);
      const fwd = span * (1 - SWING.backRatio);
      const stab = stabWeight(def);
      const rot = 1 - stab * 0.7;
      const thrust = def.range * SWING.thrustRatio * (0.4 + 0.6 * stab);
      if (striking) {
        const k = easeOutCubic(s);
        return {
          phase, angle: lerp(back, fwd * rot, k),
          reach: thrust * Math.sin(Math.PI * s ** 0.7),
          trail: (1 - s) ** SWING.trailFade, trailFrom: back,
          pull: 0, charge: 0,
          // 무게가 실린 쪽으로 몸이 내딛는다. 베기가 끝나도 바로 돌아오지 않고 후딜에 천천히.
          lean: SWING.leanForward * easeOutCubic(s), flash: 0, connected: false,
        };
      }
      // 후딜: 앞으로 나간 자세에서 천천히 치켜든 자세로.
      const back01 = clamp01((r - SWING.strikeRatio) / (1 - SWING.strikeRatio));
      return {
        phase, angle: lerp(fwd * rot, restAngle(def), easeOut(back01)), reach: 0,
        trail: 0, trailFrom: 0, pull: 0, charge: 0,
        lean: SWING.leanForward * (1 - easeOut(back01)), flash: 0, connected: false,
      };
    }
  }
};

/**
 * 플레이어별 "방금 때렸다" 기억.
 *
 * 스냅샷에는 후딜 정보가 없다. swing이 양수였다가 0이 되는 순간을 붙잡아
 * 시각을 적어 두는 것이 후딜 애니메이션의 유일한 근거다.
 */
export class SwingAnim {
  private readonly hitAt = new Map<PlayerId, number>();
  private readonly prevSwing = new Map<PlayerId, number>();
  /** 이 사람이 마지막으로 누군가를 맞힌 시각. 타격 시각과 가까우면 "맞힌 타격"이다. */
  private readonly landedAt = new Map<PlayerId, number>();

  /** 스냅샷 이벤트에서 누가 맞혔는지를 받아 둔다. */
  ingest(events: readonly GameEvent[], nowMs: number): void {
    for (const e of events) if (e.t === 'hit') this.landedAt.set(e.by, nowMs);
  }

  /** 매 프레임 스냅샷을 훑어 타격 순간을 붙잡는다. */
  observe(players: readonly NetPlayer[], nowMs: number): void {
    const seen = new Set<PlayerId>();
    for (const p of players) {
      seen.add(p.id);
      const prev = this.prevSwing.get(p.id) ?? 0;
      if (prev > 0 && p.swing === 0) this.hitAt.set(p.id, nowMs);
      this.prevSwing.set(p.id, p.swing);
    }
    // 나간 사람의 기록까지 들고 있으면 판을 거듭할수록 샌다.
    for (const id of this.prevSwing.keys()) {
      if (!seen.has(id)) {
        this.prevSwing.delete(id);
        this.hitAt.delete(id);
        this.landedAt.delete(id);
      }
    }
  }

  poseOf(p: NetPlayer, def: WeaponDef, nowMs: number): SwingPose {
    const at = this.hitAt.get(p.id);
    if (at === undefined) return swingPose(def, p.swing, Number.POSITIVE_INFINITY);
    const landed = this.landedAt.get(p.id);
    // 이벤트와 swing→0은 같은 스냅샷에 오지만 처리 순서가 프레임마다 다를 수 있다. 양쪽으로 본다.
    const connected = landed !== undefined && Math.abs(landed - at) <= SWING.connectWindowMs;
    return swingPose(def, p.swing, nowMs - at, connected);
  }

  /** 마지막 타격으로부터 지난 시간. 죽는 연출이 방향을 잡을 때 쓴다. */
  sinceHit(id: PlayerId, nowMs: number): number {
    const at = this.hitAt.get(id);
    return at === undefined ? Number.POSITIVE_INFINITY : nowMs - at;
  }

  clear(): void {
    this.hitAt.clear();
    this.prevSwing.clear();
    this.landedAt.clear();
  }
}
