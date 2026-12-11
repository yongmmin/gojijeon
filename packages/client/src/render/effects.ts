/**
 * 서버 이벤트 → 화면 효과.
 *
 * 이 파일이 아는 것은 "무슨 일이 일어났을 때 무엇을 보여 줄 것인가"뿐이다.
 * 파티클을 굴리고 그리는 일은 EffectPool이 한다.
 *
 * 화면 흔들림과 비네트만 여기 남는다 — 그 둘은 개별 파티클이 아니라
 * **내 화면 전체의 상태**라 수명이 다른 물건이다.
 */
import {
  REVEAL, STRUCTURES, TILE, TILES, Tile, WEAPONS, rarityDef, tileCenter, tileXOf, tileYOf,
  type GameEvent, type PlayerId, type TileId,
} from '@gojijeon/shared';
import type { ClientWorld } from '../net/clientWorld';
import { teamColor, withAlpha } from './colors';
import { EffectPool } from './effectPool';
import { darken, lighten } from './pixel/color';
import { Shake, blastShake, hitShake } from './pixel/fx';
import { loc, t } from '../i18n';
import { teamLabel } from './teamLabel';
import { DIG_VIS, FX_VIS, HEALTH_VIS, HIT_JUICE, HIT_VIS, RARITY_VIS, VIS } from './visualConfig';

export class Effects {
  private readonly pool = new EffectPool();
  /** 피격 순간 화면 전체를 살짝 붉히는 값(0..1). 내가 맞았을 때만. */
  private hurtFlash = 0;
  private readonly shaker = new Shake();

  get flash(): number {
    return this.hurtFlash;
  }

  /**
   * 화면 가장자리 붉은 비네트.
   *
   * 화면 전체를 붉히면 적과 지형까지 붉어져 오히려 안 보인다. 가장자리만 물들이면
   * "내가 맞았다"는 정보만 남고 가운데는 깨끗하다. 체력이 낮으면 상시 은은하게 맥동한다.
   */
  drawVignette(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    hpRatio: number,
    nowMs: number,
  ): void {
    const low = hpRatio < HIT_VIS.lowHpRatio
      ? (1 - hpRatio / HIT_VIS.lowHpRatio) * HIT_VIS.lowHpAlpha *
        (0.55 + 0.45 * Math.sin((nowMs / HIT_VIS.lowHpPulseMs) * Math.PI * 2))
      : 0;
    const alpha = Math.max(low, this.hurtFlash * HIT_VIS.vignetteAlpha);
    if (alpha <= 0.002) return;

    const r = Math.hypot(w, h) / 2;
    const g = ctx.createRadialGradient(w / 2, h / 2, r * 0.42, w / 2, h / 2, r);
    g.addColorStop(0, 'rgba(190,30,30,0)');
    g.addColorStop(1, `rgba(190,30,30,${alpha.toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /** 화면 흔들림(정수 px). 크기·길이는 사건마다 FX_VIS에서 온다. */
  get shake(): { x: number; y: number } {
    return this.shaker.offset();
  }

  clear(): void {
    this.pool.clear();
    this.hurtFlash = 0;
    this.shaker.clear();
  }

  /**
   * 한 칸이 통째로 사라졌다. tileBroken이 오지 않는 봉쇄벽 해제용이다 —
   * 벽이 소리 없이 없어지면 "언제 열렸지"가 되고, 그게 이번 피드백의 원인이었다.
   */
  shatter(tile: number, color: string): void {
    const x = tileCenter(tileXOf(tile));
    const y = tileCenter(tileYOf(tile));
    this.pool.burst(x, y, color, VIS.burstCount, VIS.dustLifeMs);
    this.pool.ring(x, y, 2, 30, withAlpha(color, 0.9), 2);
  }

  ingest(events: readonly GameEvent[], world: ClientWorld): void {
    for (const ev of events) this.one(ev, world);
    this.chips(world);
  }

  /**
   * 곡괭이질 한 번마다 그 칸 색의 흙 조각. 칸별 피해는 이벤트로 오지 않으므로
   * 이번 스냅샷에 체력이 바뀐 칸(world.dirty)을 본다 — 지형 레이어가 비우기 전에 불린다.
   * 다 부서진 칸은 tileBroken이 따로 터뜨리므로 건너뛴다.
   */
  private chips(world: ClientWorld): void {
    for (const idx of world.dirty) {
      if (world.tileWas.has(idx) || world.structures.has(idx)) continue;
      const def = TILES[world.tiles[idx] as TileId];
      if (!def.mineable || def.hp <= 0 || world.tileHp[idx] >= def.hp) continue;
      const x = tileCenter(tileXOf(idx));
      const y = tileCenter(tileYOf(idx)) + TILE * 0.3;
      this.pool.burst(x, y, lighten(def.color, 0.15), FX_VIS.chipCount, FX_VIS.chipLifeMs);
      this.pool.burst(x, y, darken(def.color, 0.3), FX_VIS.chipCount / 2, FX_VIS.chipLifeMs);
    }
  }

  update(dtMs: number): void {
    this.pool.update(dtMs);
    this.hurtFlash = Math.max(0, this.hurtFlash - dtMs / VIS.flashLifeMs);
    this.shaker.update(dtMs);
  }

  render(ctx: CanvasRenderingContext2D): void {
    this.pool.render(ctx);
  }

  private one(ev: GameEvent, world: ClientWorld): void {
    switch (ev.t) {
      case 'hit': {
        // 때린 쪽 → 맞은 곳 방향으로 파편을 날린다. 어디서 맞았는지가 화면에 남는다.
        const from = this.playerPos(world, ev.by);
        const dir = from ? Math.atan2(ev.y - from.y, ev.x - from.x) : null;
        const mine = ev.target === world.youId;
        this.pool.burst(ev.x, ev.y, '#dc2626', VIS.burstCount + 8, VIS.particleLifeMs, dir);
        this.pool.burst(ev.x, ev.y, '#fecaca', 4, VIS.particleLifeMs * 0.6, dir);
        this.pool.ring(ev.x, ev.y, 2, 16 + ev.dmg * 0.4, withAlpha('#fecaca', 0.9), 3);
        // 숫자는 맞은 방향으로 튀어 나간다 — 어디서 날아왔는지가 숫자에도 실린다.
        const pop = dir === null ? 0 : dir;
        this.pool.text(ev.x, ev.y - 14, String(Math.round(ev.dmg)), mine ? '#fca5a5' : '#fde68a', {
          font: HIT_VIS.damageFontBig,
          pixel: FX_VIS.digitPx + (ev.dmg >= HIT_JUICE.bigHitDmg ? 1 : 0),
          vx: Math.cos(pop) * HIT_VIS.damagePopSpeed,
          vy: Math.sin(pop) * HIT_VIS.damagePopSpeed - 40,
        });
        // 흔들림은 피해에 비례한다(HIT_JUICE) — 곡괭이와 창이 똑같이 흔들리면 무거운 한 방이 안 무겁다.
        if (mine) {
          this.hurtFlash = 1;
          this.shaker.kick(hitShake(ev.dmg, HIT_JUICE.hurtShakeBase, HIT_JUICE.hurtShakePerDmg), FX_VIS.hurtShakeMs);
        } else if (ev.by === world.youId) {
          // 때린 손맛. 맞은 쪽보다 훨씬 작고 짧다 — 연타 중에 조준이 흔들리면 안 된다.
          this.shaker.kick(hitShake(ev.dmg, HIT_JUICE.attackShakeBase, HIT_JUICE.attackShakePerDmg), FX_VIS.attackShakeMs);
        }
        break;
      }
      // 막힘은 피해 0이다. 피가 아니라 금속이 튀고, 숫자 대신 "막힘"이라고 쓴다.
      case 'blocked':
        this.pool.ring(ev.x, ev.y, 8, 30, '#60a5fa', 4);
        this.pool.ring(ev.x, ev.y, 4, 16, withAlpha('#ffffff', 0.8), 2);
        this.pool.burst(ev.x, ev.y, '#bfdbfe', 8, VIS.particleLifeMs * 0.7);
        this.pool.text(ev.x, ev.y - 16, t('fx.blocked'), '#bfdbfe', { life: VIS.damageTextLifeMs * 0.8 });
        break;
      case 'death': {
        const pos = this.playerPos(world, ev.id);
        if (pos) {
          this.pool.burst(pos.x, pos.y, teamColor(pos.team), VIS.burstCount * 2);
          this.pool.ring(pos.x, pos.y, 4, 46, withAlpha(teamColor(pos.team), 0.8), 2);
          // 몸이 사라진 자리에 연기 한 줌. 갑자기 없어지면 "튕겼나?"로 읽힌다.
          this.pool.puff(pos.x, pos.y - 10, '#cbd5e1', FX_VIS.smokeCount, FX_VIS.smokeLifeMs);
          // 죽으면 들고 있던 것이 바닥에 떨어지고 부활은 곡괭이로 시작한다.
          // 무기가 손에서 튀어나가는 걸 보여 주면 그 규칙을 설명할 필요가 없다.
          if (ev.weapon) this.pool.toss(pos.x, pos.y, ev.weapon);
        }
        break;
      }
      // 점령과 빼앗김은 같은 이벤트다(새 주인이 실려 온다). 이 게임에서 제일 큰 순간이라
      // 빛 폭발 + 링 세 겹 + 흔들림. 멀리 있는 사람은 덜 흔든다 — 딴 데서 싸우는 중일 수 있다.
      case 'capture': {
        const col = teamColor(ev.team);
        this.pool.flash(ev.x, ev.y, FX_VIS.captureFlashR, col, FX_VIS.flashLifeMs * 1.6);
        this.pool.flash(ev.x, ev.y - 40, FX_VIS.captureFlashR * 0.5, '#ffffff', FX_VIS.flashLifeMs);
        this.pool.ring(ev.x, ev.y, 10, 260, withAlpha(col, 0.95), 6);
        this.pool.ring(ev.x, ev.y, 10, 190, withAlpha(col, 0.95), 5);
        this.pool.ring(ev.x, ev.y, 10, 110, withAlpha('#ffffff', 0.7), 2);
        this.pool.burst(ev.x, ev.y, col, VIS.burstCount * 4, VIS.dustLifeMs * 1.5);
        this.pool.burst(ev.x, ev.y, '#ffffff', VIS.burstCount * 2, VIS.dustLifeMs);
        const me = world.me;
        const far = me ? Math.hypot(me.x - ev.x, me.y - ev.y) > FX_VIS.captureShakeNear : false;
        this.shaker.kick(FX_VIS.captureShakePx * (far ? FX_VIS.captureShakeFarScale : 1), FX_VIS.captureShakeMs);
        this.pool.text(ev.x, ev.y - 30, t('fx.captured', { team: teamLabel(world, ev.team) }), col, {
          life: VIS.damageTextLifeMs * 2, font: HIT_VIS.damageFontBig,
        });
        break;
      }
      case 'spawn': {
        const pos = this.playerPos(world, ev.id);
        if (pos) this.pool.ring(pos.x, pos.y, 40, 6, withAlpha(teamColor(pos.team), 0.9), 2);
        break;
      }
      case 'tileBroken': {
        const def = TILES[ev.was];
        const x = tileCenter(tileXOf(ev.tile));
        const y = tileCenter(tileYOf(ev.tile));
        this.pool.burst(x, y, def.color, VIS.burstCount + 4, VIS.dustLifeMs);
        this.pool.burst(x, y, lighten(def.color, 0.25), VIS.burstCount, VIS.dustLifeMs);
        this.pool.burst(x, y, darken(def.color, 0.35), DIG_VIS.chunkCount, VIS.dustLifeMs * 1.2);
        this.pool.puff(x, y, darken(def.color, 0.1), 4, FX_VIS.smokeLifeMs * 0.6);
        // 광석이 나오는 칸은 동전처럼 반짝인다. 한 칸 한 칸이 작은 보상이어야 파는 손이 안 멈춘다.
        if (def.oreYield > 0) {
          const n = Math.min(DIG_VIS.coinSparklesMax, DIG_VIS.coinSparkles + Math.floor(def.oreYield / 2));
          this.pool.sparkle(x, y, DIG_VIS.coinColor, n, VIS.dustLifeMs * 1.6);
        }
        break;
      }
      case 'build':
        this.pool.ring(
          tileCenter(tileXOf(ev.tile)), tileCenter(tileYOf(ev.tile)),
          30, 8, STRUCTURES[ev.type].color, 2,
        );
        break;
      case 'structureDown':
        this.pool.burst(tileCenter(tileXOf(ev.tile)), tileCenter(tileYOf(ev.tile)), '#9ca3af', VIS.burstCount + 6, VIS.dustLifeMs);
        break;
      // 폭발: 흰 번쩍 → 불덩이 조각 → 연기. 반경 링은 "여기까지 맞았다"를 남긴다.
      case 'explosion': {
        this.pool.flash(ev.x, ev.y, ev.radius * 1.3, '#fb923c', FX_VIS.flashLifeMs);
        this.pool.ring(ev.x, ev.y, 6, ev.radius, '#fb923c', 4);
        this.pool.burst(ev.x, ev.y, '#fde68a', VIS.burstCount * 2, VIS.dustLifeMs);
        this.pool.burst(ev.x, ev.y, '#f97316', VIS.burstCount * 2, VIS.dustLifeMs * 1.2);
        this.pool.puff(ev.x, ev.y, '#57534e', FX_VIS.smokeCount + 4, FX_VIS.smokeLifeMs * 1.3);
        const me = world.me;
        if (me && me.alive) {
          const px = blastShake(Math.hypot(me.x - ev.x, me.y - ev.y), ev.radius);
          if (px > 0) this.shaker.kick(px, FX_VIS.blastShakeMs);
        }
        break;
      }
      case 'loot': {
        // 땅에서 무기가 나오는 순간은 이 게임에서 제일 중요한 사건이다.
        // 흙먼지 위로 링과 이름을 띄워, 파던 사람이 놓치지 않게 한다.
        // 등급이 오를수록 링이 커지고 조각이 늘어난다 — 색을 못 읽어도 크기로 "이번 건 다르다"를 안다.
        const def = WEAPONS[ev.weapon];
        const tier = rarityDef(ev.rarity);
        const glowing = tier.reveal >= REVEAL.glow;
        const col = glowing ? tier.color : def.color;
        const R = RARITY_VIS;
        this.pool.ring(ev.x, ev.y, 4, R.revealRingPx + ev.rarity * R.revealRingStep, col, 3);
        this.pool.burst(ev.x, ev.y, col, VIS.burstCount * (1 + ev.rarity), VIS.dustLifeMs);
        if (tier.reveal >= REVEAL.beam) {
          this.pool.flash(ev.x, ev.y, R.revealFlashPx * (1 + ev.rarity * 0.25), col, FX_VIS.flashLifeMs * 1.6);
          this.pool.ring(ev.x, ev.y, 2, R.revealRingPx, withAlpha('#ffffff', 0.85), 2);
          this.pool.sparkle(ev.x, ev.y, lighten(col, 0.5), R.revealSparkles * ev.rarity, VIS.dustLifeMs * 2, 14);
        }
        const name = glowing ? t('loot.named', { rarity: loc(tier.name), weapon: loc(def.name) }) : loc(def.name);
        this.pool.text(ev.x, ev.y - 14, name, col, {
          life: VIS.damageTextLifeMs * (1.6 + 0.4 * ev.rarity),
          font: tier.reveal >= REVEAL.beam ? HIT_VIS.damageFontBig : undefined,
        });
        break;
      }
      case 'bounty': {
        const pos = this.playerPos(world, ev.id);
        if (pos) {
          this.pool.text(
            pos.x, pos.y - 34, t('fx.bounty', { ore: ev.ore, shard: ev.shard }),
            TILES[Tile.SHARD_NODE].color, { life: VIS.damageTextLifeMs * 1.4 },
          );
        }
        break;
      }
      // 구급품은 heal이 따로 그린다 — 여기서 또 그리면 숫자가 둘 겹친다.
      case 'pickup': {
        const pos = this.playerPos(world, ev.id);
        if (pos && (ev.kind === 'ore' || ev.kind === 'shard')) {
          this.pool.text(
            pos.x, pos.y - 20, `+${ev.amount}`,
            TILES[ev.kind === 'ore' ? Tile.ORE_VEIN : Tile.SHARD_NODE].color,
            { life: VIS.damageTextLifeMs * 0.7, pixel: FX_VIS.digitPxSmall },
          );
        }
        break;
      }
      // 회복은 피격의 반대다. 붉은 숫자와 헷갈리지 않게 초록으로, 링은 안으로 모인다.
      case 'heal': {
        this.pool.ring(ev.x, ev.y, 34, 6, withAlpha(HEALTH_VIS.heal, 0.9), 3);
        this.pool.burst(ev.x, ev.y, HEALTH_VIS.heal, VIS.burstCount, VIS.particleLifeMs);
        this.pool.text(ev.x, ev.y - 18, `+${Math.round(ev.amount)}`, HEALTH_VIS.heal, {
          font: HIT_VIS.damageFontBig, life: VIS.damageTextLifeMs * 1.2, pixel: FX_VIS.digitPx,
        });
        break;
      }
      case 'coreHit': {
        const core = world.snapshot?.cores.find((c) => c.team === ev.team);
        if (core) this.pool.ring(tileCenter(core.tx), tileCenter(core.ty), 20, 70, teamColor(core.team), 3);
        break;
      }
      // 나머지(phase/roundEnd/matchEnd/chat)는 HUD가 다룬다.
      default:
        break;
    }
  }

  private playerPos(world: ClientWorld, id: PlayerId): { x: number; y: number; team: number } | null {
    const p = world.snapshot?.players.find((q) => q.id === id);
    return p ? { x: p.x, y: p.y, team: p.team } : null;
  }

}
