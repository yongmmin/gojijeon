/**
 * 지금 빌드가 쓰는 포털. 부팅 전에는 webPlatform이고, bootPlatform() 뒤에 확정된다.
 *
 * 포털 구현은 동적 import로만 들인다. VITE_PLATFORM은 빌드 때 상수로 접히므로
 * 다른 포털용 코드는 결과물에 아예 실리지 않는다 — CrazyGames 빌드에 다른 광고
 * 코드가 한 줄이라도 섞이면 안 되기 때문이다.
 */
import type { Platform } from './platform';
import { webPlatform } from './web';

export type { DeviceType, Platform } from './platform';

// ES 모듈 live binding: 다른 모듈은 import한 이 이름으로 바뀐 값을 그대로 본다.
export let platform: Platform = webPlatform;

export const bootPlatform = async (): Promise<Platform> => {
  if (import.meta.env.VITE_PLATFORM === 'crazygames') {
    platform = (await import('./crazygames')).crazyGamesPlatform;
  }
  await platform.init();
  return platform;
};
