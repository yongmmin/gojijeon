/**
 * 혼자 하기 방(브라우저 메모리 안의 Room)이 서버 방과 같은 약속을 지키는가.
 * tsc가 내보낸 dist-ts를 읽는다(npm run typecheck 뒤에 돈다).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeServer, encodeClient } from '@gojijeon/shared';
import { LocalSocket } from '../dist-ts/net/localSocket.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const opened = [];
test.afterEach(() => {
  while (opened.length) opened.pop().close();
});

const open = async () => {
  const ws = new LocalSocket();
  opened.push(ws);
  const got = [];
  ws.onmessage = (ev) => got.push(decodeServer(ev.data));
  await new Promise((r) => { ws.onopen = r; });
  return { ws, got };
};

const lastTick = (got) => {
  const snaps = got.filter((m) => m?.t === 'snapshot');
  return snaps.length ? snaps[snaps.length - 1].s.tick : -1;
};

test('혼자 하기 방은 서버 없이 만들자마자 판이 시작되고, 나가면 left로 답한다', async () => {
  const { ws, got } = await open();
  ws.send(encodeClient({ t: 'create', name: '테스터', token: null, mode: 'ffa', single: true, bots: 2, skin: 3, lang: 'en', difficulty: 'easy' }));
  await wait(200);

  const welcome = got.find((m) => m?.t === 'welcome');
  assert.ok(welcome, 'welcome이 오지 않았다 — 메뉴에서 게임으로 넘어가지 못한다');
  const me = welcome.snapshot.players.find((p) => p.id === welcome.you);
  assert.equal(me.skin, 3, '고른 외형이 방에 전달되지 않았다');
  // welcome은 봇을 넣기 전에 나간다(서버와 같은 순서). 봇은 그다음 스냅샷부터 보인다.
  const snaps = got.filter((m) => m?.t === 'snapshot');
  assert.equal(snaps[snaps.length - 1].s.players.filter((p) => p.bot).length, 2, '요청한 봇 수와 다르다');
  assert.ok(lastTick(got) > welcome.snapshot.tick, '틱이 흐르지 않는다');

  ws.send(encodeClient({ t: 'leave' }));
  await wait(20);
  assert.ok(got.some((m) => m?.t === 'left'), '나가기에 답이 없으면 메뉴로 돌아가지 못한다');
  ws.close();
});

test('혼자 하기는 멈추면 정말 멈춘다 — 메뉴를 연 사이에 맞아 죽지 않는다', async () => {
  const { ws, got } = await open();
  ws.send(encodeClient({ t: 'create', name: 'p', token: null, mode: 'team', single: true, bots: 1 }));
  await wait(150);
  ws.send(encodeClient({ t: 'pause', paused: true }));
  await wait(20);
  const frozen = lastTick(got);
  await wait(200);
  assert.equal(lastTick(got), frozen, '멈춘 동안에도 틱이 흘렀다');

  ws.send(encodeClient({ t: 'pause', paused: false }));
  await wait(150);
  assert.ok(lastTick(got) > frozen, '다시 이어지지 않는다');
  ws.close();
});

test('혼자 하기에서 코드로 남의 방에 들어갈 수는 없다', async () => {
  const { ws, got } = await open();
  ws.send(encodeClient({ t: 'join', name: 'p', token: null, code: 'ABCD' }));
  await wait(20);
  const denied = got.find((m) => m?.t === 'denied');
  assert.equal(denied?.reason, 'noRoom');
  ws.close();
});

test('촬영용 자동 조종을 켜면 입력을 보내지 않아도 내 캐릭터가 움직인다', async () => {
  const ws = new LocalSocket(true);
  opened.push(ws);
  const got = [];
  ws.onmessage = (ev) => got.push(decodeServer(ev.data));
  await new Promise((r) => { ws.onopen = r; });
  ws.send(encodeClient({ t: 'create', name: 'p', token: null, mode: 'team', single: true, bots: 1, difficulty: 'hard' }));
  await wait(150);
  const you = got.find((m) => m?.t === 'welcome').you;
  const pos = () => {
    const s = got.filter((m) => m?.t === 'snapshot').pop().s.players.find((p) => p.id === you);
    return [s.x, s.y];
  };
  const a = pos();
  await wait(1500);
  const b = pos();
  assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) > 5, '자동 조종인데 제자리에 서 있다 — 영상이 정지 화면이 된다');
});
