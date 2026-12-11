/**
 * 고지까지 "걸리는 시간" 지도(흐름장). 봇이 고지로 가는 길을 여기서 읽는다.
 *
 * 왜 필요한가: 봇은 앞 몇 칸만 보고 길을 골랐다(로컬 스티어링). 기지는 못 파는 암반
 * 고리에 출구가 둘뿐이라, 앞만 봐서는 출구를 못 찾고 고리 안을 맴돌았다 — 개인전에서
 * 봇 셋 중 하나가 2분 동안 335칸을 걷고도 고지에 9칸밖에 다가가지 못했다.
 *
 * 왜 이 모양인가: 칸마다 "고지까지 걸리는 초"를 매긴다. 빈 칸은 걷는 시간, 흙·광맥은
 * 걷는 시간 + 곡괭이로 파는 시간, 암반은 못 지나간다. 그래서 봇은 파는 게 빠르면 파고
 * 돌아가는 게 빠르면 돌아간다 — 사람이 하는 판단과 같고, 봇만 지형을 무시하는 일은 없다.
 * 버린 안: 봇마다 A* — 목적지가 모두 같은(고지) 길을 봇 수만큼 따로 구하는 셈이다.
 * 고지에서 한 번 거꾸로 퍼뜨린 지도를 모두가 같이 읽는다.
 *
 * 지형은 계속 바뀌므로(파고, 짓고, 터뜨린다) 일정 주기로 다시 계산한다.
 */
import { BOT, MAP_TILES, OUTPOST, PLAYER, TILE } from '../../config/balance.js';
import { tileCenter, tileIndex, toTileX, toTileY } from '../../math.js';
import { TILES, Tile, type TileId } from '../../tiles.js';
import type { World } from '../../types.js';
import { WeaponId, tileDps, weaponDef } from '../../weapons.js';

const CELLS = MAP_TILES * MAP_TILES;
/** 한 칸 걷는 데 드는 초. */
const WALK = TILE / PLAYER.baseSpeed;
/** 곡괭이로 초당 깎는 체력. 파는 비용의 기준 — 다른 무기는 더 느리니 길이 조금 낙관적이다. */
const DIG_PER_SEC = tileDps(weaponDef(WeaponId.PICKAXE));

interface Field {
  readonly cost: Float64Array;
  readonly tick: number;
  readonly round: number;
}

const fields = new WeakMap<World, Field>();

/** 그 칸을 지나가는 데 드는 초. Infinity면 못 지나간다. */
const stepCost = (w: World, i: number): number => {
  const id = w.tiles[i] as TileId;
  if (id === Tile.STRUCTURE) {
    const s = w.structures.get(i);
    // 남의 건물이든 제 건물이든 부수거나 문으로 지나가야 한다. 체력만큼 파는 셈으로 친다.
    return s ? WALK + s.hp / DIG_PER_SEC : WALK;
  }
  const def = TILES[id];
  if (!def.solid) return WALK;
  if (!def.mineable) return Infinity;
  return WALK + w.tileHp[i] / DIG_PER_SEC;
};

/**
 * 최소 힙. 넣을 때의 비용을 칸 번호와 **함께** 저장한다 — 넣은 뒤 cost 배열이 줄어도 힙
 * 순서가 깨지지 않게. (처음에는 cost 배열을 그대로 키로 읽었다가 순서가 깨져 같은 칸을
 * 끝없이 다시 넣었고, 메모리를 다 썼다.) 낡은 항목은 꺼낼 때 건너뛴다.
 */
class Heap {
  private readonly keys: number[] = [];
  private readonly ids: number[] = [];
  get size(): number { return this.ids.length; }
  push(id: number, key: number): void {
    const k = this.keys, d = this.ids;
    k.push(key); d.push(id);
    let c = d.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (k[p] <= k[c]) break;
      [k[p], k[c]] = [k[c], k[p]];
      [d[p], d[c]] = [d[c], d[p]];
      c = p;
    }
  }
  /** 가장 싼 항목. 반환값은 [칸, 넣을 때의 비용]. */
  pop(): [number, number] {
    const k = this.keys, d = this.ids;
    const top: [number, number] = [d[0], k[0]];
    const lk = k.pop() as number, ld = d.pop() as number;
    if (d.length > 0) {
      k[0] = lk; d[0] = ld;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1, r = l + 1;
        let m = c;
        if (l < d.length && k[l] < k[m]) m = l;
        if (r < d.length && k[r] < k[m]) m = r;
        if (m === c) break;
        [k[m], k[c]] = [k[c], k[m]];
        [d[m], d[c]] = [d[c], d[m]];
        c = m;
      }
    }
    return top;
  }
}

/** 고지에서 거꾸로 퍼뜨린다(다익스트라). 출발점은 고지 둘레 안의 지나갈 수 있는 칸 전부. */
const build = (w: World): Float64Array => {
  // 64비트여야 한다. 32비트로 두면 힙에 넣은 값(64비트)과 반올림이 달라져, 방금 넣은
  // 항목이 "낡은 항목"으로 버려지고 지도가 고지 5칸 밖으로 퍼지지 않았다.
  const cost = new Float64Array(CELLS).fill(Infinity);
  const heap = new Heap();
  const cx = tileCenter(w.outpost.tx), cy = tileCenter(w.outpost.ty);
  const r = Math.ceil(OUTPOST.radius / TILE);
  for (let ty = w.outpost.ty - r; ty <= w.outpost.ty + r; ty++) {
    for (let tx = w.outpost.tx - r; tx <= w.outpost.tx + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= MAP_TILES || ty >= MAP_TILES) continue;
      if (Math.hypot(tileCenter(tx) - cx, tileCenter(ty) - cy) > OUTPOST.radius) continue;
      const i = tileIndex(tx, ty);
      if (stepCost(w, i) === Infinity) continue;
      cost[i] = 0;
      heap.push(i, 0);
    }
  }
  while (heap.size > 0) {
    const [i, k] = heap.pop();
    if (k > cost[i]) continue; // 더 싼 길이 이미 확정된 낡은 항목
    const tx = i % MAP_TILES, ty = (i / MAP_TILES) | 0;
    // 들어오는 쪽의 비용: 이웃 칸에서 이 칸(i)으로 오려면 이웃 칸을 지나야 한다 → 이웃 칸의 비용을 더한다.
    for (const [dx, dy] of NEIGHBORS4) {
      const nx = tx + dx, ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_TILES || ny >= MAP_TILES) continue;
      const n = tileIndex(nx, ny);
      const c = cost[i] + stepCost(w, n);
      if (c < cost[n]) {
        cost[n] = c;
        heap.push(n, c);
      }
    }
  }
  return cost;
};

const NEIGHBORS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const NEIGHBORS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** 이 월드의 지도. 오래됐거나 라운드가 바뀌었으면(지형 재생성) 다시 만든다. */
const fieldOf = (w: World): Float64Array => {
  const f = fields.get(w);
  if (f && f.round === w.round && w.tick - f.tick < BOT.flowRefreshTicks) return f.cost;
  const cost = build(w);
  fields.set(w, { cost, tick: w.tick, round: w.round });
  return cost;
};

/** 고지까지 걸리는 초(이 자리에서). 못 가는 곳이면 Infinity. */
export const hillCost = (w: World, x: number, y: number): number => {
  const tx = toTileX(x), ty = toTileY(y);
  if (tx < 0 || ty < 0 || tx >= MAP_TILES || ty >= MAP_TILES) return Infinity;
  return fieldOf(w)[tileIndex(tx, ty)];
};

/**
 * 고지 쪽으로 다음에 밟을 칸. 그 칸이 막혀 있으면(solid) 파야 한다는 뜻이다.
 * 대각선은 양옆 두 칸이 모두 트였을 때만 — 모서리를 가로지르면 벽에 걸린다.
 * 이미 고지 둘레 안이거나 길이 없으면 null.
 */
export const hillStep = (w: World, x: number, y: number): { tx: number; ty: number; solid: boolean } | null => {
  const cost = fieldOf(w);
  const tx = toTileX(x), ty = toTileY(y);
  const here = tx >= 0 && ty >= 0 && tx < MAP_TILES && ty < MAP_TILES ? cost[tileIndex(tx, ty)] : Infinity;
  if (here === 0) return null;
  let best: { tx: number; ty: number } | null = null;
  let bestCost = here;
  const open = (ax: number, ay: number): boolean =>
    ax >= 0 && ay >= 0 && ax < MAP_TILES && ay < MAP_TILES && !TILES[w.tiles[tileIndex(ax, ay)] as TileId].solid;
  for (const [dx, dy] of NEIGHBORS8) {
    const nx = tx + dx, ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= MAP_TILES || ny >= MAP_TILES) continue;
    if (dx !== 0 && dy !== 0 && !(open(tx + dx, ty) && open(tx, ty + dy) && open(nx, ny))) continue;
    const c = cost[tileIndex(nx, ny)];
    if (c < bestCost) { bestCost = c; best = { tx: nx, ty: ny }; }
  }
  if (!best) return null;
  return { ...best, solid: TILES[w.tiles[tileIndex(best.tx, best.ty)] as TileId].solid };
};
