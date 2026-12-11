/**
 * 포털 없이 직접 호스팅한 페이지. 포털이 해 주던 일은 전부 아무것도 안 하는 것으로 둔다.
 */
import type { Platform } from './platform';

const codeFromUrl = (): string | null => {
  try {
    return new URLSearchParams(location.search).get('code');
  } catch {
    return null;
  }
};

export const webPlatform: Platform = {
  id: 'web',
  init: async () => {},
  loadingDone: () => {},
  setPlaying: () => {},
  celebrate: () => {},
  breakForAd: async () => {},
  device: null,
  locale: typeof navigator === 'undefined' ? null : navigator.language,
  userName: async () => null,
  muted: false,
  onMutedChange: () => {},
  inviteUrl: (code) => `${location.origin}${location.pathname}?code=${code}`,
  inviteCode: codeFromUrl,
};
