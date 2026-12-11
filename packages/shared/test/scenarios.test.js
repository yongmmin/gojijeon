/**
 * 봇 상황 모음(tools/bot-scenarios.mjs)을 기본 가중치로 돌린다. 자동 조정이 내놓은
 * 가중치를 balance.ts에 옮겼을 때 "이기지만 멍청해 보이는" 봇이 섞이지 않았는지 지키는 울타리다.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../../../tools/bot-scenarios.mjs';
import { DEFAULT_WEIGHTS } from '@gojijeon/shared';

for (const s of SCENARIOS) {
  test(`봇 상황: ${s.name} — ${s.why}`, () => {
    for (let k = 0; k < 3; k++) assert.ok(s.run(DEFAULT_WEIGHTS, k), `${k + 1}번째 시도에서 실패했다`);
  });
}
