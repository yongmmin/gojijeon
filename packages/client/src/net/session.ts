/**
 * 재접속용 세션 기억.
 *
 * 프라이빗 모드나 스토리지 차단 환경에서는 localStorage 접근 자체가 throw 하므로
 * 읽기·쓰기를 전부 감싼다. 실패해도 게임은 그냥 새 슬롯으로 시작하면 된다.
 *
 * 토큰과 방 코드는 한 쌍이다. 토큰만 있고 어느 방 것인지 모르면 복귀할 수 없으므로
 * 항상 같이 저장하고 같이 버린다.
 */
import { randomSkin, toSkin } from '@gojijeon/shared';

const KEY_TOKEN = 'burrow.token';
const KEY_NAME = 'burrow.name';
const KEY_CODE = 'burrow.code';
const KEY_SKIN = 'burrow.skin';
const KEY_LANG = 'burrow.lang';
const KEY_PLAYED = 'burrow.played';
const KEY_PROGRESS = 'burrow.progress';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 저장 못 해도 이번 판은 정상 동작한다. */
  }
};

const drop = (key: string): void => {
  try {
    localStorage.removeItem(key);
  } catch {
    /* 지우지 못해도 다음 join이 실패하면 어차피 메뉴로 돌아간다. */
  }
};

export const loadToken = (): string | null => read(KEY_TOKEN);
export const saveToken = (token: string): void => write(KEY_TOKEN, token);

export const loadName = (): string | null => read(KEY_NAME);
export const saveName = (name: string): void => write(KEY_NAME, name);

/** 고른 외형. 처음이면 무작위로 하나 골라 저장한다 — 모두가 0번이면 다 똑같아 보인다. */
export const loadSkin = (): number => {
  const saved = Number(read(KEY_SKIN));
  if (read(KEY_SKIN) !== null && toSkin(saved) === saved) return saved;
  const skin = randomSkin();
  write(KEY_SKIN, String(skin));
  return skin;
};
export const saveSkin = (skin: number): void => write(KEY_SKIN, String(toSkin(skin)));

/** 사용자가 직접 고른 언어. 고른 적이 없으면 null — 그때는 포털·브라우저 언어를 따른다. */
/** 한 판이라도 시작해 봤는가. 처음 온 사람만 메뉴를 건너뛰고 바로 판에 들어간다. */
export const hasPlayed = (): boolean => read(KEY_PLAYED) === '1';
export const markPlayed = (): void => write(KEY_PLAYED, '1');

/** 성장 기록(JSON). 모양 검사는 progress/profile.ts가 한다 — 여기는 문자열만 나른다. */
export const loadProgress = (): string | null => read(KEY_PROGRESS);
export const saveProgress = (json: string): void => write(KEY_PROGRESS, json);

export const loadLang = (): string | null => read(KEY_LANG);
export const saveLang = (lang: string): void => write(KEY_LANG, lang);

export const loadRoomCode =(): string | null => read(KEY_CODE);
export const saveRoomCode = (code: string): void => write(KEY_CODE, code);

/** 방을 떠났다. 토큰까지 같이 버려야 다음 방에서 남의 자리를 요구하지 않는다. */
export const clearRoom = (): void => {
  drop(KEY_CODE);
  drop(KEY_TOKEN);
};
