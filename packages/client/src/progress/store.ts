/**
 * 성장 기록을 한 번 읽어 두고 같은 객체를 돌려쓴다. 메뉴와 판이 같은 기록을 봐야
 * 판에서 오른 레벨이 메뉴로 돌아왔을 때 그대로 보인다.
 *
 * 저장은 localStorage(net/session.ts)뿐이다.
 * shortcut: CrazyGames 계정 동기화(SDK data 모듈)는 안 쓴다 — 기기를 바꾸면 기록이 안 따라간다.
 * 포털 지표에서 재방문이 기기 간 이동으로 새는 게 보이면 Platform에 저장 두 개를 더해 그쪽을 먼저 읽는다.
 */
import { loadProgress, loadSkin, saveProgress, saveSkin } from '../net/session';
import { levelOf, usableSkin } from './level.js';
import { dayKey } from './missions.js';
import { parseProfile, rollover, type Profile } from './profile.js';

export const today = (): string => dayKey(new Date());

let cached: Profile | null = null;

export const profile = (): Profile => {
  cached ??= parseProfile(loadProgress(), today());
  rollover(cached, today());
  return cached;
};

export const saveProfile = (p: Profile): void => saveProgress(JSON.stringify(p));

export const currentLevel = (): number => levelOf(profile().xp).level;

/** 저장된 외형이 지금 레벨에서 잠겨 있으면 열린 것으로 바꿔 저장한다. 접속 메시지도 저장값을 읽는다. */
export const loadUsableSkin = (): number => {
  const saved = loadSkin();
  const skin = usableSkin(saved, currentLevel());
  if (skin !== saved) saveSkin(skin);
  return skin;
};
