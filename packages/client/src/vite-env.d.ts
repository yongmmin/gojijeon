/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 게임 서버 소켓 주소(예: wss://play.example.com/ws). 비우면 페이지와 같은 호스트의 /ws. */
  readonly VITE_SERVER_URL?: string;
  /** 어느 포털용 빌드인가. 'crazygames'면 그 SDK를 붙이고, 비우면 아무것도 붙이지 않는다. */
  readonly VITE_PLATFORM?: string;
}
