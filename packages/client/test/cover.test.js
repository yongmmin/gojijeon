/**
 * 포털 커버의 순수 격자 규칙. 그림이 예쁜지는 /cover.html에서 눈으로 보고,
 * 여기서는 "어긋나면 반려되거나 깨져 보이는 것"만 잡는다.
 * tsc가 내보낸 dist-ts를 읽는다(npm run typecheck 뒤에 돈다).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fromRows } from '../dist-ts/render/pixel/grid.js';
import { filled, rotate, scale2x } from '../dist-ts/dev/cover/gridOps.js';
import { titleGrid } from '../dist-ts/dev/cover/titleFont.js';

const INK = '#000000';
const pal = { X: '#ff0000', E: INK };

test('Scale2x는 가로세로를 정확히 두 배로 하고, 꽉 찬 사각형은 바깥 모서리만 둥글린다', () => {
  const g = scale2x(fromRows(['XXX', 'XXX', 'XXX'], pal));
  assert.equal(g.w, 6);
  assert.equal(g.h, 6);
  assert.equal(filled(g), 36 - 4, '안쪽 칸이 비면 키운 캐릭터 몸에 구멍이 뚫린다');
});

test('Scale2x는 대각선 계단을 채워 둥글린다(그래서 4배로 키워도 깍두기가 아니다)', () => {
  const g = scale2x(fromRows(['X.', '.X'], pal));
  assert.equal(filled(g), 8 + 2);
});

test('먹색을 얼리면 먹색과 다른 색 사이 모서리는 그대로다 — 입과 눈이 이어져 눈에 꼬리가 달리지 않는다', () => {
  const face = fromRows(['XE', 'EX'], pal);
  // 왼쪽 위 X 칸의 오른쪽 아래 조각: 오른쪽·아래 이웃이 둘 다 먹색이다.
  assert.equal(scale2x(face).px[5], INK, '얼리지 않으면 대각선 먹색이 이어진다(전제)');
  assert.equal(scale2x(face, INK).px[5], pal.X, '얼렸는데 먹색이 번지면 눈과 입이 붙는다');
});

test('격자 회전은 칸을 잃지 않고, 기준점이 새 격자 안에 남는다', () => {
  const g = fromRows(['XXXXXXXX', 'XXXXXXXX'], pal);
  const r = rotate(g, -Math.PI / 2, [1, 1]);
  assert.equal(r.grid.w, 2);
  assert.equal(r.grid.h, 8);
  assert.equal(filled(r.grid), filled(g), '90° 회전에서 칸이 빠지면 무기에 구멍이 난다');
  assert.ok(r.pivot[0] >= 0 && r.pivot[0] <= r.grid.w && r.pivot[1] >= 0 && r.pivot[1] <= r.grid.h);
});

test('제목은 줄마다 가운데 맞춤되고, 글꼴에 없는 글자는 조용히 빠지지 않고 던진다', () => {
  const one = titleGrid(['HOLD THE HILL'], 2);
  const two = titleGrid(['HOLD', 'THE HILL'], 2);
  assert.ok(two.w < one.w, '두 줄 제목이 한 줄보다 넓으면 세로 커버에서 잘린다');
  assert.ok(two.h > one.h);
  assert.throws(() => titleGrid(['HOLD THE HILLS'], 2), /S/);
});
