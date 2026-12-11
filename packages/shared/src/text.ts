/**
 * 레지스트리에 사는 사람용 문장.
 *
 * 이름·설명을 클라 사전으로 빼지 않고 레지스트리 항목 옆에 두 언어를 함께 둔다.
 * 무기 하나를 추가하는 일이 "표에 항목 하나"로 끝나야 하기 때문이다 — 사전에
 * 따로 적게 하면 번역을 빠뜨려도 아무도 모른다. 여기 두면 빠진 언어는 컴파일 에러다.
 *
 * 어느 언어를 보일지는 클라가 고른다(서버는 언어를 모른다).
 */
export type Lang = 'ko' | 'en';

/** 믿을 수 없는 입력을 언어로. 모르면 영어 — 포털 사용자 대부분이 영어권이다. */
export const toLang = (v: unknown): Lang => (v === 'ko' ? 'ko' : 'en');

export interface LocalText {
  readonly ko: string;
  readonly en: string;
}
