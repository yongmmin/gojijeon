/**
 * CrazyGames SDK v3 연결.
 *
 * SDK 문서: https://docs.crazygames.com/sdk/intro/
 * 쓰는 것만 타입으로 적었다. SDK 전체 타입을 들이면 외부 의존성이 생기고,
 * 우리가 부르지도 않는 API 변경에 빌드가 깨진다.
 *
 * SDK는 로드·초기화에 실패할 수 있다(차단기, 오프라인, CrazyGames 밖 도메인).
 * 그때 SDK 메서드는 throw 한다. 포털 연동이 깨졌다고 게임까지 멈추면 안 되므로
 * 모든 호출을 call()로 감싸 실패를 삼킨다.
 */
import type { DeviceType, Platform } from './platform';

const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

/**
 * SDK가 답하지 않을 때 기다리는 한도. 화면은 SDK init과 사용자 이름을 받은 뒤에야
 * 그려지므로, 둘 중 하나가 멈추면 게임이 빈 화면으로 남는다 — 첫 심사 QA 미리보기에서
 * 실제로 Relaunch 전까지 빈 화면이었다. 한도가 지나면 SDK 없이 그냥 시작한다.
 */
const SDK_WAIT_MS = 4000;

const within = <T>(p: Promise<T>, fallback: T): Promise<T> =>
  Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), SDK_WAIT_MS))]);

interface AdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (e: { code: string; message: string }) => void;
}

interface CrazySdk {
  init(): Promise<void>;
  environment: 'uninitialized' | 'local' | 'crazygames' | 'disabled';
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    inviteLink(params: Record<string, string>): string;
    getInviteParam(key: string): string | null;
    settings: { muteAudio: boolean };
    addSettingsChangeListener(fn: (s: { muteAudio: boolean }) => void): void;
  };
  ad: { requestAd(kind: 'midgame' | 'rewarded', cb: AdCallbacks): void };
  user: {
    systemInfo: { device: { type: DeviceType }; locale: string };
    getUser(): Promise<{ username: string } | null>;
  };
}

declare global {
  interface Window {
    CrazyGames?: { SDK: CrazySdk };
  }
}

const loadScript = (src: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`failed to load ${src}`));
    document.head.append(s);
  });

/** 초대 링크의 방 코드 파라미터 이름. */
const INVITE_KEY = 'room';

class CrazyGamesPlatform implements Platform {
  readonly id = 'crazygames' as const;
  private sdk: CrazySdk | null = null;
  private playing = false;
  private mutedNow = false;
  private readonly mutedListeners: Array<(m: boolean) => void> = [];

  async init(): Promise<void> {
    try {
      if (!(await within(loadScript(SDK_URL).then(() => true), false))) return;
      const sdk = window.CrazyGames?.SDK;
      if (!sdk) return;
      if (!(await within(sdk.init().then(() => true), false))) return;
      // 'disabled'면 CrazyGames 밖이다. 이후 SDK 호출이 전부 throw 하므로 없는 셈 친다.
      if (sdk.environment === 'disabled') return;
      this.sdk = sdk;
      this.call((s) => s.game.loadingStart());
      this.mutedNow = this.call((s) => s.game.settings.muteAudio) ?? false;
      this.call((s) =>
        s.game.addSettingsChangeListener((next) => {
          this.mutedNow = next.muteAudio;
          for (const fn of this.mutedListeners) fn(next.muteAudio);
        }),
      );
    } catch {
      this.sdk = null;
    }
  }

  loadingDone(): void {
    this.call((s) => s.game.loadingStop());
  }

  setPlaying(playing: boolean): void {
    // SDK는 짝이 맞지 않는 호출(시작-시작)을 경고로 센다. 상태가 바뀔 때만 부른다.
    if (playing === this.playing) return;
    this.playing = playing;
    this.call((s) => (playing ? s.game.gameplayStart() : s.game.gameplayStop()));
  }

  celebrate(): void {
    this.call((s) => s.game.happytime());
  }

  breakForAd(onStart: () => void): Promise<void> {
    const sdk = this.sdk;
    if (!sdk) return Promise.resolve();
    return new Promise((resolve) => {
      try {
        // adError를 반드시 넘긴다 — 빠뜨리면 SDK가 실패를 adFinished로 바꿔 부른다.
        sdk.ad.requestAd('midgame', {
          adStarted: onStart,
          adFinished: () => resolve(),
          adError: () => resolve(),
        });
      } catch {
        resolve();
      }
    });
  }

  get device(): DeviceType | null {
    return this.call((s) => s.user.systemInfo.device.type) ?? null;
  }

  get locale(): string | null {
    return this.call((s) => s.user.systemInfo.locale) ?? null;
  }

  async userName(): Promise<string | null> {
    if (!this.sdk) return null;
    try {
      const user = await within(this.sdk.user.getUser(), null);
      return user?.username ?? null;
    } catch {
      return null;
    }
  }

  get muted(): boolean {
    return this.mutedNow;
  }

  onMutedChange(fn: (muted: boolean) => void): void {
    this.mutedListeners.push(fn);
  }

  inviteUrl(code: string): string {
    return this.call((s) => s.game.inviteLink({ [INVITE_KEY]: code })) ?? code;
  }

  inviteCode(): string | null {
    return this.call((s) => s.game.getInviteParam(INVITE_KEY)) ?? null;
  }

  private call<T>(fn: (sdk: CrazySdk) => T): T | undefined {
    if (!this.sdk) return undefined;
    try {
      return fn(this.sdk);
    } catch {
      return undefined;
    }
  }
}

export const crazyGamesPlatform: Platform = new CrazyGamesPlatform();
