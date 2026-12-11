/**
 * 게임 사건 → 어떤 소리인가.
 *
 * 순수 함수만 둔다 — Web Audio도 DOM도 모른다. 그래서 노드에서 바로 돌려
 * "이 사건에 이 소리가 나는가"를 확인할 수 있다(packages/client/test/audio.test.js).
 *
 * audio/ 안의 상대 import에 `.js`를 붙이는 이유도 같다. 확장자가 없으면 Vite는
 * 풀어 주지만 노드는 못 푼다. 테스트가 typecheck 산출물(dist-ts)을 그대로 읽는다.
 *
 * 무기·타일 id로 가르지 않는다. 무기는 `kind`, 타일은 hp·solid·mineable로만 가른다 —
 * 새 무기나 타일을 레지스트리에 넣으면 소리도 그 자리에서 따라온다.
 */
import {
  Phase, RARITIES, REVEAL, TILE, TILES, WEAPONS, clamp, rarityDef, secs, tileCenter, tileXOf, tileYOf,
  type GameEvent, type NetPlayer, type PlayerId, type TeamId, type TileId,
  type WeaponDef, type WeaponKind,
} from '@gojijeon/shared';

export type CueId =
  | 'swing' | 'shoot' | 'throw' | 'dig' | 'clank' | 'tileBreak'
  | 'hit' | 'hurt' | 'blocked' | 'explosion' | 'death' | 'spawn'
  | 'loot' | 'fanfare' | 'pickup' | 'pickupWeapon' | 'heal'
  | 'build' | 'structureDown' | 'coreHit'
  | 'captureTick' | 'captureTickEnemy' | 'capture' | 'captureLost'
  | 'combatStart' | 'roundEnd' | 'victory' | 'defeat'
  | 'kill' | 'streak' | 'heartbeat';

export interface Cue {
  id: CueId;
  /** 월드 좌표. null이면 화면에 붙은 소리(알림·내 몸) — 감쇠·팬 없이 그대로 난다. */
  x: number | null;
  y: number | null;
  /** 음색 변수 0..1. 무거움·단단함·희귀함처럼 같은 소리 안에서의 결을 가른다. */
  tone: number;
}

/** 사건을 소리로 풀 때 필요한, 그 순간의 세계. */
export interface CueContext {
  youId: PlayerId;
  /** 관전 중이라 팀이 없으면 null. 승패 소리를 중립으로 낸다. */
  myTeam: TeamId | null;
  /** 이 사건 직전의 고지 주인. "빼앗겼다"는 이것과 비교해야만 안다. */
  ownerBefore: TeamId | null;
  pos: (id: PlayerId) => { x: number; y: number } | null;
  corePos: (team: TeamId) => { x: number; y: number } | null;
}

/**
 * 휘두르기의 판정 순간에 무슨 소리를 낼지는 kind가 정한다.
 * Record라서 kind가 하나 늘면 여기서 컴파일이 멈춘다 — 소리 없는 무기가 생기지 않는다.
 */
const STRIKE_CUE: Record<WeaponKind, CueId> = {
  melee: 'swing',
  shield: 'swing',
  ranged: 'shoot',
  throwable: 'throw',
};

/** 팔 수 있는 타일 중 가장 단단한 것의 hp. 단단함을 0..1로 펴는 기준이다. */
const HARDEST = Math.max(...Object.values(TILES).filter((t) => t.mineable).map((t) => t.hp));

/** 타일의 단단함 0..1. 못 파는 것은 1 — 곡괭이가 튕겨 나오는 소리를 낸다. */
export const hardness = (id: TileId): number =>
  TILES[id].mineable ? clamp(TILES[id].hp / HARDEST, 0, 1) : 1;

/**
 * 무기의 무게 0..1. 선딜이 길수록 무겁게(낮게) 들린다 — 창·망치의 휘두름이
 * 단검과 같은 소리면 "피해라"라는 신호가 귀에서 사라진다.
 * 선딜 0.35초(활·창 언저리)면 가장 무겁다고 본다.
 */
const HEAVY_WINDUP_TICKS = secs(0.35);
const weight = (def: WeaponDef | null): number =>
  clamp((def ? def.windupTicks : 3) / HEAVY_WINDUP_TICKS, 0, 1);

/**
 * 판정 순간 하나 → 소리 하나.
 *
 * @param mined 이번 타격으로 깎인 타일(스냅샷 `mining`). 없으면 null.
 * @param ahead 조준선 앞의 첫 단단한 타일. 못 파는 벽을 때렸을 때 튕기는 소리를 내려고 쓴다.
 */
export const strikeCue = (p: NetPlayer, mined: TileId | null, ahead: TileId | null): Cue => {
  const def = p.weapon ? WEAPONS[p.weapon] : null;
  const id = STRIKE_CUE[def ? def.kind : 'melee'];
  const at = { x: p.x, y: p.y };
  if (id !== 'swing') return { id, ...at, tone: weight(def) };
  if (mined !== null) return { id: 'dig', ...at, tone: hardness(mined) };
  if (ahead !== null && TILES[ahead].solid && !TILES[ahead].mineable) {
    return { id: 'clank', ...at, tone: 1 };
  }
  return { id, ...at, tone: weight(def) };
};

const tileAt = (tile: number): { x: number; y: number } => ({
  x: tileCenter(tileXOf(tile)),
  y: tileCenter(tileYOf(tile)),
});

/** 등급 0..1. 맨 위 등급이 1이다. */
const TOP_RARITY = RARITIES.length - 1;

/** 승패. 팀이 없으면(관전) 누가 이겼든 중립으로 끝낸다. */
const resultCue = (winner: TeamId | null, myTeam: TeamId | null): CueId => {
  if (winner === null || myTeam === null) return 'roundEnd';
  return winner === myTeam ? 'victory' : 'defeat';
};

/** 서버 사건 하나 → 소리 하나(없으면 null). */
export const eventCue = (ev: GameEvent, c: CueContext): Cue | null => {
  const ui = (id: CueId, tone = 0.5): Cue => ({ id, x: null, y: null, tone });
  const at = (id: CueId, p: { x: number; y: number } | null, tone = 0.5): Cue | null =>
    p ? { id, x: p.x, y: p.y, tone } : null;

  switch (ev.t) {
    case 'hit': {
      // 창 한 방(30) 이상이면 가장 묵직한 소리.
      const tone = clamp(ev.dmg / 30, 0, 1);
      // 내가 맞은 소리는 거리와 상관없이 내 귀에 붙어 있어야 한다.
      return ev.target === c.youId ? ui('hurt', tone) : at('hit', ev, tone);
    }
    case 'blocked':
      return at('blocked', ev);
    case 'death':
      if (ev.id === c.youId) return ui('death', 1);
      // 내가 눕혔으면 거리와 상관없이 내 귀에 "땡" — 화살로 멀리서 잡아도 확인이 와야 한다.
      return ev.by === c.youId ? ui('kill') : at('death', c.pos(ev.id), 0);
    case 'spawn':
      return ev.id === c.youId ? ui('spawn') : at('spawn', c.pos(ev.id));
    case 'tileBroken':
      return at('tileBreak', tileAt(ev.tile), hardness(ev.was));
    case 'build':
      return at('build', tileAt(ev.tile));
    case 'structureDown':
      return at('structureDown', tileAt(ev.tile));
    case 'explosion':
      return at('explosion', ev, clamp(ev.radius / (TILE * 3), 0, 1));
    // 빛기둥이 서는 등급부터는 팡파르다. 눈이 다른 데 있어도 귀가 "방금 좋은 게 나왔다"를 안다.
    case 'loot':
      return at(rarityDef(ev.rarity).reveal >= REVEAL.beam ? 'fanfare' : 'loot', ev, ev.rarity / TOP_RARITY);
    // 남이 줍는 소리까지 들리면 봇 여럿이 광석을 쓸어 담을 때 귀가 시끄럽다.
    case 'bounty':
      return ev.id === c.youId ? ui('pickup', 1) : null;
    case 'pickup':
      if (ev.id !== c.youId) return null;
      if (ev.kind === 'weapon') return ui('pickupWeapon');
      // 구급품은 heal 사건이 따로 온다. 여기서도 내면 두 번 울린다.
      return ev.kind === 'health' ? null : ui('pickup', ev.kind === 'shard' ? 1 : 0);
    case 'heal':
      return at('heal', ev);
    case 'coreHit':
      return at('coreHit', c.corePos(ev.team));
    case 'capture':
      if (c.myTeam !== null && ev.team === c.myTeam) return ui('capture', 1);
      if (c.myTeam !== null && c.ownerBefore === c.myTeam) return ui('captureLost');
      return ui('capture', 0);
    case 'phase':
      return ev.phase === Phase.COMBAT ? ui('combatStart') : null;
    case 'roundEnd':
    case 'matchEnd':
      return ui(resultCue(ev.winner, c.myTeam));
    default:
      return null;
  }
};
