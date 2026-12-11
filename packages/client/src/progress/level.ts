/**
 * 경험치 → 레벨, 레벨 → 열린 외형. 저장하는 것은 누적 경험치 하나뿐이고 레벨은 늘 계산한다 —
 * 레벨을 따로 저장하면 곡선을 고칠 때 둘이 어긋난다.
 */
import { SKINS } from '../render/pixel/skins.js';
import { LEVEL, SKIN_UNLOCK } from './config.js';

/** 레벨 L에서 다음 레벨까지 드는 경험치. */
export const levelCost = (level: number): number => LEVEL.first + LEVEL.step * (level - 1);

export interface LevelInfo {
  level: number;
  /** 지금 레벨 안에서 쌓은 경험치. */
  into: number;
  /** 지금 레벨에서 다음 레벨까지 필요한 전체. */
  need: number;
}

export const levelOf = (xp: number): LevelInfo => {
  let level = 1;
  let rest = Math.max(0, Math.floor(xp));
  while (rest >= levelCost(level)) {
    rest -= levelCost(level);
    level++;
  }
  return { level, into: rest, need: levelCost(level) };
};

export const unlockLevel = (skin: number): number => SKIN_UNLOCK[SKINS[skin]?.id ?? ''] ?? 1;

export const skinUnlocked = (skin: number, level: number): boolean => unlockLevel(skin) <= level;

/**
 * 저장된 외형이 잠겨 있으면 열린 것 중 하나로. 레벨 표를 바꿔 이미 고른 외형이 잠길 수도 있고,
 * 첫 방문의 무작위 외형이 잠긴 것일 수도 있다. 열린 것 중 하나를 번호로 고르는 이유:
 * 늘 0번으로 떨어뜨리면 처음 온 사람이 전부 같은 얼굴이 된다.
 */
export const usableSkin = (skin: number, level: number): number => {
  if (skinUnlocked(skin, level)) return skin;
  const open = SKINS.map((_, i) => i).filter((i) => skinUnlocked(i, level));
  return open[skin % open.length] ?? 0;
};

/** fromLevel 초과 ~ toLevel 이하에서 열리는 외형. 레벨 업 화면의 "새 외형" 카드용. */
export const skinsUnlockedBetween = (fromLevel: number, toLevel: number): number[] =>
  SKINS.map((_, i) => i).filter((i) => unlockLevel(i) > fromLevel && unlockLevel(i) <= toLevel);

/** 다음에 열릴 외형과 그 레벨. 다 열렸으면 null. 메뉴에 "다음 목표"를 보여 주는 데 쓴다. */
export const nextUnlock = (level: number): { skin: number; level: number } | null => {
  let best: { skin: number; level: number } | null = null;
  SKINS.forEach((_, skin) => {
    const at = unlockLevel(skin);
    if (at > level && (best === null || at < best.level)) best = { skin, level: at };
  });
  return best;
};
