/**
 * 화면 문장 번역.
 *
 * - UI 문장은 `t('키', { 치환 })` — 사전은 ko.ts / en.ts.
 * - 레지스트리(무기·타일·건물·모드)의 이름·설명은 레지스트리 안에 두 언어가 같이
 *   있다. 그건 `loc(def.name)`으로 꺼낸다.
 *
 * 언어는 부팅 때 한 번 정하고 바꾸지 않는다. 바꾸려면 저장하고 새로고침한다 —
 * 이미 그려진 DOM 문장을 전부 다시 쓰게 만드는 구독 체계를 들이는 것보다
 * 단순하고, 메뉴 첫 화면에서만 바꿀 수 있으니 잃을 것도 없다.
 *
 * **모듈 최상위에서 t()를 부르지 않는다.** import 시점에는 포털 SDK가 아직 안 떠서
 * 언어가 정해지기 전이다. 상수가 필요하면 함수로 감싼다.
 */
import type { LocalText, TextParams } from '@gojijeon/shared';
import { loadLang } from '../net/session';
import { en } from './en';
import { ko } from './ko';

export type Lang = keyof LocalText;
export type MsgKey = keyof typeof ko;

const DICT: Readonly<Record<Lang, Readonly<Record<MsgKey, string>>>> = { ko, en };

/** 게임 이름. 영어 이름은 임시다 — 바꿀 때 여기 한 곳만 고친다. */
export const GAME_NAME: LocalText = { ko: '고지전', en: 'Hold the Hill' };

/** 언어 전환 버튼에 쓰는 각 언어의 자기 이름. */
export const LANG_NAME: LocalText = { ko: '한국어', en: 'EN' };

let current: Lang = 'en';

export const lang = (): Lang => current;

const pick = (tag: string | null | undefined): Lang | null => {
  if (!tag) return null;
  return tag.toLowerCase().startsWith('ko') ? 'ko' : 'en';
};

const isLang = (v: string | null): v is Lang => v === 'ko' || v === 'en';

/**
 * 부팅 때 한 번, 포털 SDK가 뜬 뒤에 부른다.
 * 순서: 사용자가 직접 고른 것 → 포털이 알려 준 언어 → 브라우저 언어 → 영어.
 * 포털의 언어가 브라우저보다 앞인 이유: CrazyGames는 사이트 언어 설정을 따로 두고,
 * 그쪽이 사용자가 실제로 보고 있는 언어다.
 */
export const initLang = (portalLocale: string | null): Lang => {
  const saved = loadLang();
  current =
    (isLang(saved) ? saved : null) ??
    pick(portalLocale) ??
    pick(typeof navigator === 'undefined' ? null : navigator.language) ??
    'en';
  return current;
};

/**
 * 사전 문장. `{name}`은 params.name으로 바뀐다.
 *
 * 영어 복수형: 문장에 `|`가 있으면 params.n이 1일 때 앞쪽, 아니면 뒤쪽을 쓴다
 * ('{n} bot|{n} bots'). 한국어는 복수형이 없어 `|`를 쓰지 않는다. ICU 같은 형식을
 * 들이지 않은 건, 복수형 말고는 필요한 게 없어서다.
 */
export const t = (key: MsgKey, params?: TextParams): string => {
  let text = DICT[current][key];
  if (text.includes('|')) {
    const [one, other] = text.split('|');
    text = params?.n === 1 ? one : other;
  }
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
};

/** 레지스트리 문장을 지금 언어로. */
export const loc = (text: LocalText): string => text[current];
