/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 게임 서버 소켓 주소(예: wss://play.example.com/ws). 비우면 페이지와 같은 호스트의 /ws. */
  readonly VITE_SERVER_URL?: string;
  /**
   * 어느 포털용 빌드인가. 'crazygames'면 그 SDK를 붙인다. 'itch'처럼 SDK가 없는 포털도 값은 준다 —
   * 비어 있으면 자체 호스팅으로 보고 같은 호스트의 서버로 같이 하기를 연다.
   */
  readonly VITE_PLATFORM?: string;
  /** 포털이 언어를 알려 주지 않을 때 브라우저 언어보다 앞서 쓸 언어('en'|'ko'). 사용자가 고른 언어가 늘 먼저다. */
  readonly VITE_LANG?: string;
}
