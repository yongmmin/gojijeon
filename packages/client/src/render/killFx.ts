/**
 * 처치의 순간 — 몸이 도트 조각으로 부서지고, 금빛 동전이 튄다.
 *
 * effects.ts의 death(팀색 먼지 + 연기 + 무기 튕김)는 그대로 두고 그 위에 얹는다.
 * 먼지만으로는 "사라졌다"이지 "부쉈다"가 아니었다. 조각은 그 사람의 실제 도트 색
 * (팀색·피부·옷)이라 누가 부서졌는지가 조각에서도 읽힌다.
 *
 * 금빛은 처치 보상(광석·조각)이 실제로 있다는 것을 말한다. 내가 죽였으면 두 배.
 */
import type { GameEvent, NetPlayer } from '@gojijeon/shared';
import { teamColor } from './colors';
import { characterPalette } from './pixel/character';
import type { Particles } from './particles';
import { KILL_VIS as K } from './visualConfig';

/** 조각 무게. 위에서 내려다보는 화면이라 "바닥에 흩어지는" 정도로만 떨어뜨린다. */
const SHARD_GRAVITY = 520;

export const spawnKillFx = (
  bits: Particles,
  events: readonly GameEvent[],
  players: readonly NetPlayer[],
  youId: number,
): void => {
  for (const ev of events) {
    if (ev.t !== 'death') continue;
    const v = players.find((p) => p.id === ev.id);
    if (!v) continue;
    const pal = characterPalette(v.skin, teamColor(v.team));
    const colors = [pal.T, pal.t, pal.U, pal.S, pal.D, pal.T];
    // 몸 한가운데(배꼽)가 아니라 가슴께에서 터져야 조각이 몸 크기만큼 흩어진다.
    const y = v.y - 8;
    for (const c of colors) {
      bits.burst(v.x, y, Math.ceil(K.shardCount / colors.length), K.shardSpeed, {
        life: K.shardLifeMs, size: Math.random() < 0.5 ? 4 : 6, color: c, gravity: SHARD_GRAVITY,
      }, 120);
    }
    const mine = ev.by === youId && ev.id !== youId;
    const n = K.sparkleCount * (mine ? 2 : 1);
    bits.burst(v.x, y, n, K.shardSpeed * 0.6, {
      life: K.sparkleLifeMs, size: 4, color: K.coin, gravity: -40, flutter: 0.02,
    }, 60);
    bits.burst(v.x, y, n, K.shardSpeed * 0.4, {
      life: K.sparkleLifeMs, size: 2, color: K.coinLight, gravity: -60,
    }, 40);
  }
};
