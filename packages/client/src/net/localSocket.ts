/**
 * 혼자 하기 전용 "서버". 브라우저 메모리 안에서 Room을 돌린다.
 *
 * 혼자 하는 판까지 서버를 거치면 서버가 죽을 때 혼자 하기도 같이 죽고, 인터넷
 * 지연이 그대로 조작감이 된다. 포털(CrazyGames)에서 처음 들어온 사람은 거의
 * 전부 혼자 하기부터 누른다 — 그 첫 판이 서버 상태에 달려 있으면 안 된다.
 *
 * Connection이 쓰는 WebSocket의 모양(readyState·send·close·on*)만 흉내 내서,
 * 연결 코드는 소켓을 바꿔 끼우는 것 말고는 달라지지 않는다. 방 규칙은 서버와
 * 똑같은 Room(shared/host)이 돈다. 메시지도 실제처럼 문자열로 오간다 — 직렬화를
 * 건너뛰면 서버에서만 터지는 버그가 혼자 하기에서는 숨는다.
 */
import {
  FALLBACK_NAME, Room, decodeClient, encodeServer, toDifficulty, toLang, toSkin,
  type PlayerId, type RoomSocket, type ServerMessage,
} from '@gojijeon/shared';

/**
 * 혼자 하기 방 코드. 방 코드 알파벳에 없는 글자(O)를 일부러 넣었다 — 새로고침 뒤
 * "마지막 방으로 복귀"가 이 코드를 진짜 서버에 들고 가지 않게(isRoomCode가 거른다).
 */
const LOCAL_CODE = 'SOLO';
const NAME_MAX = 12;

const OPEN = 1;
const CLOSED = 3;

export class LocalSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;

  private room: Room | null = null;
  private you: PlayerId = -1;
  /** 방이 클라에게 말하는 통로. 받은 문자열을 다음 마이크로태스크에 onmessage로 넘긴다. */
  private readonly peer: RoomSocket = {
    readyState: OPEN,
    // 방은 send 안에서 다시 우리를 부를 수 있다(welcome → 곧바로 입력). 같은 호출 스택에서
    // 되돌아 들어가지 않도록 한 박자 미룬다 — 실제 네트워크도 그렇다.
    send: (data) => queueMicrotask(() => this.deliver(data)),
    close: () => {},
    // 탭이 숨으면 입력이 끊겨 방이 시간 초과로 끊으려 한다. 혼자 하기에서는 끊을 상대가 없다.
    terminate: () => {},
  };

  /** @param autopilot 내 자리를 봇이 조종한다(개발용 촬영 모드). */
  constructor(private readonly autopilot = false) {
    queueMicrotask(() => {
      if (this.readyState !== 0) return;
      this.readyState = OPEN;
      this.onopen?.();
    });
  }

  send(raw: string): void {
    if (this.readyState !== OPEN) return;
    const m = decodeClient(raw);
    if (!m) return;
    switch (m.t) {
      case 'create':
        this.create(m);
        return;
      case 'join':
        this.reply({ t: 'denied', reason: 'noRoom', params: { code: m.code } });
        return;
      case 'leave':
        this.leave();
        this.reply({ t: 'left', reason: null });
        return;
      case 'pause':
        if (m.paused) this.room?.stop();
        else this.room?.start();
        return;
      default:
        if (this.room) this.room.handle(this.you, m as { t: string } & Record<string, unknown>);
    }
  }

  close(): void {
    if (this.readyState === CLOSED) return;
    this.leave();
    this.readyState = CLOSED;
    queueMicrotask(() => this.onclose?.());
  }

  private create(m: Extract<ReturnType<typeof decodeClient>, { t: 'create' }>): void {
    if (this.room) return;
    const room = new Room({
      code: LOCAL_CODE, mode: m.mode, single: true,
      lang: toLang(m.lang), difficulty: toDifficulty(m.difficulty),
    });
    const name = typeof m.name === 'string' ? m.name.trim().slice(0, NAME_MAX) : '';
    const id = room.addHuman(this.peer, name || FALLBACK_NAME, 'local', toSkin(m.skin));
    if (id === null) {
      this.reply({ t: 'denied', reason: 'createFailed' });
      return;
    }
    this.room = room;
    this.you = id;
    // 서버(manager.create)와 같은 순서: 사람 → 봇(최소 1) → 바로 시작.
    room.setBots(Math.max(1, Math.floor(Number(m.bots) || 0)));
    if (this.autopilot) room.addAutopilot(id);
    room.beginMatch();
    room.start();
  }

  private leave(): void {
    this.room?.stop();
    this.room = null;
    this.you = -1;
  }

  private reply(m: ServerMessage): void {
    this.peer.send(encodeServer(m));
  }

  private deliver(data: string): void {
    if (this.readyState === OPEN) this.onmessage?.({ data });
  }
}
