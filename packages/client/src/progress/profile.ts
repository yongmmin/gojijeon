/**
 * 저장되는 성장 기록과 그것을 바꾸는 규칙. DOM도 저장소도 모른다 — 읽고 쓰는 건 store.ts.
 *
 * 저장 모양을 최소로 둔다: 누적 경험치, 미션의 날짜, 그날 미션별 진행. 레벨·해금·그날의 미션
 * 목록은 전부 여기서 계산된다. 저장값이 적을수록 "깨진 기록"이 될 수 있는 경우도 적다.
 */
import type { MissionDef, Stat } from './config.js';
import { rollMissions } from './missions.js';

export interface Profile {
  xp: number;
  /** missions가 어느 날의 진행인가. 오늘과 다르면 버린다. */
  day: string;
  /** 미션 id → 진행. 목표에 닿으면 목표값에서 멈춘다(= 보상을 받았다). */
  missions: Record<string, number>;
}

export const freshProfile = (day: string): Profile => ({ xp: 0, day, missions: {} });

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/**
 * 저장값 → 기록. 무엇이 와도 throw 하지 않는다 — 손으로 고친 값, 옛 버전의 값, 반쯤 쓰다 만 값.
 * 쓸 수 있는 조각은 살린다: 미션 칸이 깨졌다고 쌓은 경험치까지 버리면 그게 더 큰 사고다.
 */
export const parseProfile = (raw: string | null, day: string): Profile => {
  const p = freshProfile(day);
  if (raw === null) return p;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return p;
  }
  if (typeof v !== 'object' || v === null) return p;
  const o = v as Record<string, unknown>;
  if (isCount(o.xp)) p.xp = Math.floor(o.xp);
  if (o.day === day && typeof o.missions === 'object' && o.missions !== null) {
    for (const [id, n] of Object.entries(o.missions as Record<string, unknown>)) {
      if (isCount(n)) p.missions[id] = n;
    }
  }
  return p;
};

/** 판 도중에 자정이 지나도 새 날의 미션으로 넘어간다. */
export const rollover = (p: Profile, day: string): void => {
  if (p.day === day) return;
  p.day = day;
  p.missions = {};
};

/**
 * 오늘 미션에 진행을 더한다. 이번에 막 끝난 미션을 돌려주고, 그 보상은 p.xp에 이미 더해 둔다.
 * 진행을 목표에서 멈추는 것이 곧 "받았음" 표시다 — 같은 미션 보상이 두 번 나가지 않는다.
 */
export const advanceMissions = (p: Profile, stat: Stat, amount: number, day: string): MissionDef[] => {
  rollover(p, day);
  const done: MissionDef[] = [];
  if (amount <= 0) return done;
  for (const m of rollMissions(day)) {
    if (m.stat !== stat) continue;
    const before = p.missions[m.id] ?? 0;
    if (before >= m.target) continue;
    const after = Math.min(m.target, before + amount);
    p.missions[m.id] = after;
    if (after >= m.target) {
      p.xp += m.xp;
      done.push(m);
    }
  }
  return done;
};
