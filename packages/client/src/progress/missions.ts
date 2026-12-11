/**
 * 일일 미션 뽑기. 같은 날짜면 언제 열어도 같은 셋이 나와야 한다 — 새로고침으로 쉬운 걸
 * 다시 뽑을 수 있으면 미션이 아니다. 그래서 날짜 문자열을 씨앗으로 쓴다.
 * 버린 안: 뽑은 미션 id를 저장 — 그래도 되지만 저장값이 깨졌을 때 다시 만들 근거가 없다.
 */
import { MISSIONS, MISSIONS_PER_DAY, type MissionDef } from './config.js';

/** 사용자 시계 기준 날짜. 자정이 지나면 미션이 바뀐다. */
export const dayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** FNV-1a. 문자열 → 32비트 씨앗. */
const hash = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

/** mulberry32. 씨앗 하나로 0~1 수열. */
const rng = (seed: number): (() => number) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** 그날의 미션. 같은 것을 세는 미션은 하루에 하나만 — "처치 5"와 "처치 12"가 같이 뜨면 사실상 둘이 하나다. */
export const rollMissions = (day: string): MissionDef[] => {
  const rand = rng(hash(day));
  const pool = [...MISSIONS];
  const out: MissionDef[] = [];
  while (pool.length > 0 && out.length < MISSIONS_PER_DAY) {
    const [m] = pool.splice(Math.floor(rand() * pool.length), 1);
    if (!out.some((o) => o.stat === m.stat)) out.push(m);
  }
  return out;
};
