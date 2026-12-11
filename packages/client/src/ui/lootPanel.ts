/**
 * 전리품 안내판(C).
 *
 * 무기를 만드는 화면이 아니라 **어디서 나오는지 알려주는 화면**이다.
 * "제작 버튼이 왜 없지?"를 한 번에 없애려고 둔다.
 *
 * 목록은 LOOT_POOL을 그대로 순회한다. 무기가 늘면 항목도 따라 늘고,
 * dropWeight만 바꿔도 여기 숫자가 맞춰 움직인다.
 */
import {
  LOOT, LOOT_POOL, RARITIES, RESOURCE, STRUCTURES, TILES, Tile, lootOdds, rarityOdds,
} from '@gojijeon/shared';
import { loc, t } from '../i18n';
import { weaponIcon } from './weaponIcon';
import { el, setShown } from './dom';

export class LootPanel {
  readonly root = el('div', { class: 'panel', id: 'loot' });
  private built = false;

  constructor() {
    this.root.style.position = 'absolute';
    this.root.style.left = '50%';
    this.root.style.bottom = '64px';
    this.root.style.transform = 'translateX(-50%)';
    this.root.style.padding = '10px 12px';
    setShown(this.root, false);
  }

  update(visible: boolean): void {
    setShown(this.root, visible);
    if (!visible || this.built) return;
    this.built = true;

    const pct = (v: number): string => `${Math.round(v * 100)}%`;
    this.root.append(
      el('div', { text: t('loot.title') }),
      el('div', {
        class: 'muted',
        text: t('loot.odds', {
          dirt: loc(TILES[Tile.SOFT_WALL].name),
          dirtPct: pct(LOOT.softWallChance),
          vein: loc(TILES[Tile.ORE_VEIN].name),
          veinPct: pct(LOOT.oreVeinChance),
        }),
      }),
    );

    const odds = new Map(lootOdds().map((o) => [o.id, o.percent]));
    const row = el('div', { class: 'chips' });
    for (const def of LOOT_POOL) {
      // 이름만으로는 뭘 줍는지 안 그려진다. 바닥·손에 붙는 그림을 그대로 쓴다.
      const icon = weaponIcon(20);
      icon.set(def.id, def.color);
      row.append(
        el('div', { class: 'chip', title: loc(def.blurb) }, [
          icon.node,
          el('span', { text: loc(def.name) }),
          el('span', { class: 'cost', text: `${Math.round(odds.get(def.id) ?? 0)}%` }),
        ]),
      );
    }
    this.root.append(row);

    // 등급은 종류와 따로 굴린다. 색을 여기서 한 번 보여 줘야 바닥의 금빛이 "전설"로 읽힌다.
    const tiers = el('div', { class: 'chips' });
    for (const o of rarityOdds()) {
      const r = RARITIES[o.id];
      const chip = el('div', { class: 'chip' }, [
        el('span', { text: loc(r.name) }),
        el('span', { class: 'cost', text: `${Math.round(o.percent)}%` }),
      ]);
      chip.style.color = r.color;
      tiers.append(chip);
    }
    this.root.append(el('div', { class: 'muted', text: t('loot.tiers') }), tiers);

    this.root.append(
      el('div', {
        class: 'muted',
        text: t('loot.medkit', { pct: pct(LOOT.healthChance), hp: RESOURCE.healthAmount }),
      }),
      el('div', {
        class: 'muted',
        text: t('loot.ore', { turret: loc(STRUCTURES.turret.name) }),
      }),
    );
  }
}
