/**
 * 게임을 올린 포털과의 경계.
 *
 * 포털마다 SDK가 다르지만 게임이 포털에 묻는 것은 몇 가지뿐이다 — 지금 놀고
 * 있는지 알리기, 광고 틈 요청, 기기·언어·이름 묻기, 초대 링크 만들기. 그 질문들만
 * 이 인터페이스로 고정하고, 어느 구현을 쓸지는 **빌드할 때** 정한다
 * (VITE_PLATFORM). 런타임에 도메인을 보고 고르지 않는 이유: CrazyGames 빌드에
 * 다른 광고 코드가 섞여 들어가면 그 자체로 수익 자격을 잃는다.
 */
export type DeviceType = 'desktop' | 'tablet' | 'mobile';

export interface Platform {
  readonly id: 'web' | 'crazygames';
  /** 부팅 때 한 번. 실패해도 게임은 돌아야 하므로 절대 reject 하지 않는다. */
  init(): Promise<void>;
  /** 로딩이 끝나 첫 화면을 보여 줄 수 있다. */
  loadingDone(): void;
  /** 실제로 조작 중인가. 메뉴·라운드 사이·일시정지는 false. 같은 값 반복 호출은 무시된다. */
  setPlaying(playing: boolean): void;
  /** 승리처럼 드문 순간. 남발하면 포털이 무시한다. */
  celebrate(): void;
  /**
   * 라운드 사이 광고 틈. 광고가 시작되면 onStart(소리 끄기), 끝나거나 실패하면
   * 끝난 것으로 resolve. 광고가 안 나와도(쿨다운·차단기) 게임은 그냥 이어진다.
   */
  breakForAd(onStart: () => void): Promise<void>;
  /** 포털이 알려 주는 기기 종류. 모르면 null — 그때는 브라우저 감지를 쓴다. */
  readonly device: DeviceType | null;
  /** 'en-US' 같은 사용자 언어. 모르면 null. */
  readonly locale: string | null;
  /** 포털 계정 이름. 로그인 안 했거나 없으면 null. */
  userName(): Promise<string | null>;
  /** 포털이 소리를 꺼 두라고 하는가. 게임 안 음소거 토글보다 우선한다. */
  readonly muted: boolean;
  onMutedChange(fn: (muted: boolean) => void): void;
  /** 방 코드를 남에게 줄 링크로. */
  inviteUrl(code: string): string;
  /** 초대 링크로 들어왔다면 그 방 코드. */
  inviteCode(): string | null;
}
