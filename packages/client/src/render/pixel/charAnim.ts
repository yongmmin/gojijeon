/**
 * 캐릭터 애니메이션 — 순수 함수와 작은 기억 하나.
 *
 * **전부 시간(ms)으로 고른다.** 프레임 수로 세면 144Hz 모니터에서 2.4배 빨리 걷는다.
 * 같은 nowMs를 주면 같은 프레임이 나오므로 노드 테스트로 확인할 수 있다.
 */
import { CHAR_VIS, HIT_VIS, PIXEL, VIS } from '../visualConfig.js';
import { CHAR_H, type CharPose } from './character.js';

export interface CharFrame extends CharPose {
  /** 몸 전체를 띄우는 아트 픽셀 수(음수 = 위). */
  bob: number;
}

/** 걷기 네 박자: 왼발·섬·오른발·섬. 섬 박자에 몸이 한 칸 뜨고, 발 딛는 박자에 머리가 눌린다. */
const WALK: readonly CharFrame[] = [
  { legs: 1, headDy: 1, bob: 0 },
  { legs: 0, headDy: 0, bob: -1 },
  { legs: 2, headDy: 1, bob: 0 },
  { legs: 0, headDy: 0, bob: -1 },
];

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** @param phaseMs 사람마다 어긋내는 위상. 안 주면 여럿이 군무처럼 같이 숨 쉰다. */
export const charFrame = (moving: boolean, nowMs: number, phaseMs: number, stride?: number): CharFrame => {
  const t = nowMs + phaseMs;
  // 걸음은 시간이 아니라 **간 거리**로 센다. 시간으로 세면 단검(+15%)이든 방패(−22%)든
  // 다리가 같은 박자로 움직여, 무기마다 속도가 다르다는 것이 눈에 보이지 않았다.
  if (moving && stride !== undefined) return WALK[Math.floor(mod(stride / CHAR_VIS.stridePx, 4))];
  if (moving) return WALK[Math.floor(mod(t, CHAR_VIS.stepMs * 4) / CHAR_VIS.stepMs)];
  // 숨: 주기의 일부 동안만 머리가 한 칸 내려온다. 반반이면 떨리는 것처럼 보인다.
  const breathIn = mod(t, CHAR_VIS.breathMs) < CHAR_VIS.breathMs * CHAR_VIS.breathHold;
  return { legs: 0, headDy: breathIn ? 1 : 0, bob: 0 };
};

/**
 * 좌우 반전. 거의 위·아래를 겨눌 때는 직전 방향을 지킨다 —
 * 마우스가 1px 움직일 때마다 몸이 뒤집히면 정신이 없다.
 */
export const facingLeft = (aim: number, prevLeft: boolean): boolean => {
  const c = Math.cos(aim);
  if (c < -CHAR_VIS.faceDeadZone) return true;
  if (c > CHAR_VIS.faceDeadZone) return false;
  return prevLeft;
};

/** 부활 등장: 위에서 떨어져 내려앉으며 하얗게 빛이 빠진다. */
export const spawnLook = (sinceMs: number): { dy: number; flash: number } => {
  if (!(sinceMs >= 0) || sinceMs >= CHAR_VIS.spawnMs) return { dy: 0, flash: 0 };
  const t = sinceMs / CHAR_VIS.spawnMs;
  return { dy: -CHAR_VIS.spawnDropPx * (1 - t) ** 2, flash: 1 - t };
};

/**
 * 머리 위 쌓기. 히트박스 중심(0) 기준 y. 아래에서 위로:
 * 스프라이트 꼭대기 → 체력바 → 이름표 → 내 표식.
 *
 * 숫자를 여기 한 곳에서 계산하는 이유: 캐릭터가 커지면서 이름표가 머리에 박혔다.
 * 높이를 그리는 곳마다 따로 적으면 다음에 키를 바꿀 때 또 박힌다.
 */
export const overheadLayout = (): {
  spriteTop: number; hpY: number; nameBottom: number; markerTip: number;
} => {
  const spriteTop = CHAR_VIS.footY - CHAR_H * PIXEL.scale;
  // 걷기 바운스(한 칸)와 피격 시 굵어지는 체력바까지 감안해야 흔들릴 때도 안 겹친다.
  const bobPx = PIXEL.scale;
  const boostHalf = HIT_VIS.hpBarBoost / 2;
  const hpY = spriteTop - bobPx - CHAR_VIS.overheadGap - VIS.hpBarHeight - boostHalf;
  const nameBottom = hpY - boostHalf - CHAR_VIS.overheadGap;
  const markerTip = nameBottom - VIS.nameTag.height - CHAR_VIS.overheadGap - VIS.self.bobAmp;
  return { spriteTop, hpY, nameBottom, markerTip };
};

interface Track { x: number; y: number; t: number; speed: number; left: boolean; stride: number }

/**
 * 걷는 중인가·어느 쪽을 보는가. 스냅샷에 속도가 없으므로 그려진 위치의 변화로 잰다.
 * 속도는 시간 상수로 감쇠시킨다 — 보간 위치가 프레임마다 조금씩 떨려도 다리가 깜빡이지 않게.
 */
export class MotionTracker {
  private readonly tracks = new Map<number, Track>();

  observe(
    id: number, x: number, y: number, aim: number, nowMs: number,
  ): { moving: boolean; left: boolean; stride: number } {
    const tr = this.tracks.get(id);
    if (!tr) {
      const left = facingLeft(aim, false);
      this.tracks.set(id, { x, y, t: nowMs, speed: 0, left, stride: 0 });
      return { moving: false, left, stride: 0 };
    }
    const dt = nowMs - tr.t;
    if (dt > 0) {
      const moved = Math.hypot(x - tr.x, y - tr.y);
      // 부활·라운드 교체 같은 순간이동은 걸음으로 치지 않는다.
      if (moved < CHAR_VIS.stridePx * 2) tr.stride += moved;
      const inst = (moved * 1000) / dt;
      const k = 1 - Math.exp(-dt / CHAR_VIS.speedSmoothMs);
      tr.speed += (inst - tr.speed) * k;
      tr.x = x;
      tr.y = y;
      tr.t = nowMs;
    }
    tr.left = facingLeft(aim, tr.left);
    return { moving: tr.speed > CHAR_VIS.walkSpeedMin, left: tr.left, stride: tr.stride };
  }

  /** 이번 프레임에 안 보인 사람을 지운다. 판을 거듭할수록 새지 않게. */
  retain(ids: ReadonlySet<number>): void {
    for (const id of this.tracks.keys()) if (!ids.has(id)) this.tracks.delete(id);
  }
}
