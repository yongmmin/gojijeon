/**
 * 첫 화면 옆의 작은 판: 내 레벨, 다음 해금, 오늘의 미션 셋.
 *
 * 메뉴 카드 안에 넣지 않은 이유: 카드는 "한 화면에 결정 하나"이고 이건 결정이 아니라
 * 읽을거리다. 넓은 화면에서는 오른쪽 여백에, 좁은 화면에서는 카드 아래로 흘린다(index.html).
 * 메뉴가 열릴 때마다 새로 만들어지므로 그 순간의 기록만 그리면 된다 — 매 프레임 갱신하지 않는다.
 */
import { loc, t } from '../../i18n';
import { SKINS } from '../../render/pixel/skins';
import { levelOf, nextUnlock } from '../../progress/level';
import { rollMissions } from '../../progress/missions';
import { profile } from '../../progress/store';
import { el } from '../dom';

export const progressCard = (): HTMLElement => {
  const p = profile();
  const lv = levelOf(p.xp);
  const next = nextUnlock(lv.level);

  const fill = el('i');
  fill.style.width = `${Math.round((lv.into / lv.need) * 100)}%`;

  const missions = rollMissions(p.day).map((m) => {
    const got = Math.min(m.target, Math.floor(p.missions[m.id] ?? 0));
    const row = el('li', { class: got >= m.target ? 'done' : '' }, [
      el('span', { class: 'mission-name', text: t(`mission.${m.stat}`, { n: m.target }) }),
      el('span', { class: 'mission-count mono', text: `${got}/${m.target}` }),
      el('span', { class: 'mission-xp mono', text: t('progress.missionXp', { xp: m.xp }) }),
    ]);
    return row;
  });

  return el('div', { class: 'panel progress-card' }, [
    el('div', { class: 'progress-head' }, [
      el('span', { class: 'lv-badge', text: t('progress.level', { n: lv.level }) }),
      el('span', { class: 'muted mono', text: t('progress.xp', { into: lv.into, need: lv.need }) }),
    ]),
    el('div', { class: 'bar xp-bar' }, [fill]),
    el('div', {
      class: 'progress-next',
      text: next ? t('progress.next', { lv: next.level, skin: loc(SKINS[next.skin].name) }) : t('progress.allOpen'),
    }),
    el('div', { class: 'progress-title', text: t('progress.missions') }),
    el('ul', { class: 'missions' }, missions),
  ]);
};
