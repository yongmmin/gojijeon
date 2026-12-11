/**
 * 인게임 HUD. 캔버스가 아니라 DOM으로 그린다(텍스트 선명도 때문).
 *
 * 미니맵만 캔버스 쪽(render/minimap.ts)에 있다 — 우상단 자리를 비워 두고
 * 접속자 목록을 그 아래로 내린다.
 */
import {
  OUTPOST, PLAYER, Phase, REVEAL, rarityDef, weaponSpeedFactor, TICK_HZ, TICK_MS, TILE, TILES, Tile, WEAPONS, ZONE,
  type NetPlayer, type Snapshot,
} from '@gojijeon/shared';
import type { ClientWorld } from '../net/clientWorld';
import { isTouch } from '../device';
import { VIS, ZONE_VIS, minimapLayout } from '../render/visualConfig';
import { teamColor } from '../render/colors';
import { teamLabel } from '../render/teamLabel';
import { weaponIcon } from './weaponIcon';
import { OutpostBanner } from './outpostBanner';
import { StandingsTable } from './standingsTable';
import { el, formatClock, setShown, setText } from './dom';
import { loc, t, type MsgKey } from '../i18n';

const PHASE_LABEL: Record<Phase, MsgKey> = {
  [Phase.LOBBY]: 'phase.lobby',
  [Phase.PREP]: 'phase.prep',
  [Phase.COMBAT]: 'phase.combat',
  [Phase.ROUND_END]: 'phase.roundEnd',
  [Phase.MATCH_END]: 'phase.matchEnd',
};

/** 이 지연(ms)을 넘으면 화면에 알린다. 그 밑에서는 숫자가 보여 봤자 불안만 준다. */
const LAG_WARN_MS = 100;

const HELP_SEEN_KEY = 'burrow.helpSeen';
const helpSeen = (): boolean => {
  try {
    return localStorage.getItem(HELP_SEEN_KEY) === '1';
  } catch {
    return false;
  }
};
const markHelpSeen = (): void => {
  try {
    localStorage.setItem(HELP_SEEN_KEY, '1');
  } catch {
    /* 못 저장하면 다음에도 안내가 한 번 더 뜰 뿐이다. */
  }
};

export interface HudHandlers {
  /** 일시정지 메뉴를 연다(나가기는 그 안에 있다). */
  onMenu: () => void;
}

export interface HudModel {
  world: ClientWorld;
  rttMs: number;
}

export class Hud {
  readonly root = el('div');

  private readonly resNode = el('div', { class: 'mono' });
  private readonly netNode = el('div', { class: 'muted mono' });
  private readonly phaseNode = el('div');
  private readonly clockNode = el('div', { class: 'mono hud-clock' });
  private readonly scoreNode = el('div', { class: 'muted' });
  private readonly zoneNode = el('div', { class: 'muted mono' });
  private readonly weaponNode = el('div');
  /** 이동 속도 배수. 무기마다 다르다는 것이 숫자로 보여야 고를 때 계산에 들어간다. */
  private readonly speedNode = el('span', { class: 'mono hud-speed' });
  private readonly weaponIcon = weaponIcon(22);
  private readonly outpost = new OutpostBanner();
  private readonly hpFill = el('i');
  private readonly hpText = el('div', { class: 'muted mono' });
  private readonly standings = StandingsTable.titled('compact', t('hud.standings'));
  private readonly standingsBox = el('div', { class: 'panel corner tr hud-standings' });
  /**
   * 키보드 안내. 처음 온 사람에게만 필요하고, 익숙한 사람에게는 화면만 가린다.
   * 그래서 첫 라운드가 끝날 때까지만 저절로 보이고, 이후로는 H로 불러낸다.
   * 고지 규칙 설명은 여기 두지 않는다 — 고지 줄("N초 서 있으면 점령")이 그 자리에서 가르친다.
   */
  private readonly hintsNode =el('div', { class: 'panel corner bc muted hud-hints', text: t('hud.hints') });
  /** Tab으로 여닫는다. 상시로 펴 두면 화면 오른쪽 3분의 1이 표가 된다(800×450 실측). */
  private standingsOpen = false;
  /** H로 여닫는다. null이면 "아직 안 건드림" — 첫 라운드 동안 저절로 보인다. */
  private helpOpen: boolean | null = helpSeen() ? false : null;
  private readonly noticeNode = el('div', { class: 'panel corner bc hud-notice' });
  private readonly topCenter = el('div', { class: 'panel corner tc' });
  /** 주 입력이 손가락인가. 세션 중에 바뀌지 않으므로 한 번만 묻는다. */
  private readonly touch = isTouch();

  constructor(handlers: HudHandlers) {
    this.root.append(
      this.buildTopLeft(),
      this.buildTopCenter(),
      this.buildBottomLeft(),
      this.buildStandings(),
      this.hintsNode,
      this.buildNotice(),
      this.buildMenuButton(handlers.onMenu),
    );
  }

  setVisible(v: boolean): void {
    setShown(this.root, v);
  }

  toggleStandings(): void {
    this.standingsOpen = !this.standingsOpen;
  }

  toggleHelp(): void {
    this.helpOpen = !(this.helpOpen ?? true);
  }

  update({ world, rttMs }: HudModel): void {
    const snap = world.snapshot;
    const me = world.me;

    setText(this.resNode, t('hud.resources', { ore: me ? me.ore : 0, shard: me ? me.shard : 0 }));
    // fps·평상시 지연은 개발자용 숫자라 보여 주지 않는다. 체감과 직결되는 나쁜 지연만 알린다.
    const lagging = rttMs >= LAG_WARN_MS;
    setShown(this.netNode, lagging);
    if (lagging) setText(this.netNode, t('hud.lag', { ms: Math.round(rttMs) }));

    this.layoutStandings();
    setShown(this.standingsBox, this.standingsOpen);

    if (snap) {
      setText(this.phaseNode, t(PHASE_LABEL[snap.phase]));
      // 첫 라운드가 끝나는 걸 봤다면 이제 조작을 아는 사람이다.
      if (snap.phase === Phase.ROUND_END && this.helpOpen === null) {
        this.helpOpen = false;
        markHelpSeen();
      }
      this.updateZone(snap.zone, me);
      const remain = ((snap.phaseEndTick - snap.tick) * TICK_MS) / 1000;
      setText(this.clockNode, formatClock(remain));
      // 고정 라운드 매치는 몇 라운드 남았는지가 곧 매치 진행도다.
      const score = formatScore(world, snap.score);
      setText(this.scoreNode, snap.matchRounds > 0
        ? t('hud.roundOf', { n: snap.round, total: snap.matchRounds, score })
        : t('hud.round', { n: snap.round, score }));
      this.standings.table.update(world);
    }
    setShown(this.hintsNode, this.helpOpen ?? true);
    this.outpost.update(world, snap?.outpost);

    const def = me && me.weapon ? WEAPONS[me.weapon] : null;
    // 귀한 무기는 이름 앞에 등급을 붙이고 등급 색으로 쓴다. 흔함은 예전 그대로 — 매번 "흔함"이
    // 붙어 있으면 정작 등급이 붙었을 때 눈에 안 들어온다.
    const tier = me && def ? rarityDef(me.rarity) : null;
    const shown = tier !== null && tier.reveal >= REVEAL.glow ? tier : null;
    setText(this.weaponNode, !def ? t('hud.unarmed')
      : shown ? t('loot.named', { rarity: loc(shown.name), weapon: loc(def.name) })
      : loc(def.name));
    this.weaponNode.style.color = shown ? shown.color : '';
    const pct = Math.round((weaponSpeedFactor(me ? me.weapon : null) - 1) * 100);
    setShown(this.speedNode, pct !== 0);
    setText(this.speedNode, t('hud.speed', { pct: pct > 0 ? `+${pct}%` : `${pct}%` }));
    this.speedNode.classList.toggle('slow', pct < 0);
    this.weaponIcon.set(def ? def.id : null, def ? def.color : null);
    const hp = me ? Math.max(0, me.hp) : 0;
    this.hpFill.style.width = `${(hp / PLAYER.maxHp) * 100}%`;
    setText(this.hpText, `${Math.round(hp)} / ${PLAYER.maxHp}`);
  }

  /**
   * 구역 한 줄. 반경만 있으면 "얼마나 남았나"가 숫자로 잡히고,
   * 밖에 있으면 화면 경고와 같은 말을 한 번 더 한다.
   */
  private updateZone(zone: Snapshot['zone'] | undefined, me: NetPlayer | null): void {
    const out = !!zone && me !== null && me.alive && Math.hypot(me.x - zone.x, me.y - zone.y) > zone.radius;
    // 구역이 가만히 있을 때 반경 숫자는 아무 행동도 요구하지 않는다. 움직여야 할 때만 띄운다.
    setShown(this.zoneNode, !!zone && (out || zone.shrinking));
    if (!zone) return;
    const tiles = Math.round(zone.radius / TILE);
    setText(
      this.zoneNode,
      out
        ? t('hud.outsideZone', { dps: ZONE.damagePerSecond })
        : t(zone.shrinking ? 'hud.zoneShrinking' : 'hud.zone', { n: tiles }),
    );
    this.zoneNode.style.color = out || zone.shrinking ? ZONE_VIS.color : '';
  }

  /** 관전처럼 계속 붙어 있어야 하는 안내. 화면을 덮는 오버레이 대신 쓴다. */
  setNotice(text: string | null): void {
    setShown(this.noticeNode, text !== null);
    if (text !== null) setText(this.noticeNode, text);
  }

  /**
   * ESC를 모르는 사람도 메뉴를 열 수 있어야 한다. 구석에 작게 둔다.
   *
   * 예전에는 이 자리가 곧장 '나가기'였다. 한 번 잘못 누르면 판에서 튕겨 나가는
   * 버튼을 마우스가 자주 지나가는 구석에 두는 건 함정이다. 나가기는 메뉴 안으로
   * 넣어 한 번 더 확인하게 한다. 터치에서는 CSS가 숨긴다(우상단 메뉴 버튼이 같은 일).
   */
  private buildMenuButton(onMenu: () => void): HTMLElement {
    const btn = el('button', { class: 'clickable btn-leave', text: t('hud.menu') });
    btn.addEventListener('click', onMenu);
    return btn;
  }

  private buildNotice(): HTMLElement {
    setShown(this.noticeNode, false);
    return this.noticeNode;
  }

  private buildTopLeft(): HTMLElement {
    const ore = el('span', { class: 'sw' });
    ore.style.background = TILES[Tile.ORE_VEIN].color;
    const shard = el('span', { class: 'sw' });
    shard.style.background = TILES[Tile.SHARD_NODE].color;
    return el('div', { class: 'panel corner tl' }, [
      el('div', { class: 'chips' }, [ore, shard, this.resNode]),
      this.netNode,
    ]);
  }

  private buildTopCenter(): HTMLElement {
    this.phaseNode.style.letterSpacing = '2px';
    const strip = el('div', { class: 'hud-strip' }, [this.phaseNode, this.clockNode, this.scoreNode]);
    // 고지 줄을 이 패널 안에 넣는다. 따로 띄웠더니 상단 패널 아래로 쌓여 내려와
    // 800×450에서 화면 한가운데 — 내 캐릭터 바로 위를 덮었다.
    this.topCenter.append(
      strip, this.outpost.root, this.zoneNode,
    );
    return this.topCenter;
  }

  /** 무기·체력. 터치에서는 CSS가 좌상단 아래로 올린다 — 왼쪽 아래는 조이스틱 자리다. */
  private buildBottomLeft(): HTMLElement {
    return el('div', { class: 'panel corner bl hud-self' }, [
      el('div', { class: 'chips' }, [this.weaponIcon.node, this.weaponNode, this.speedNode]),
      el('div', { class: 'bar hp-bar' }, [this.hpFill]),
      this.hpText,
    ]);
  }

  private buildStandings(): HTMLElement {
    this.standingsBox.append(this.standings.root);
    this.layoutStandings();
    return this.standingsBox;
  }

  /**
   * 미니맵은 캔버스가 우상단에 그리므로 순위표를 그 아래로 민다.
   *
   * 미니맵 크기가 뷰포트에 따라 달라지니 상수로 박을 수 없다 — 같은 계산을
   * minimapLayout() 하나에서만 읽어야 둘이 어긋나지 않는다. 창 크기 변경을
   * 따로 구독하지 않는 것은, 어차피 update()가 매 프레임 돌고 값이 바뀔 때만
   * style을 건드리기 때문이다(리스너 해제 시점을 신경 쓸 일이 없어진다).
   */
  private layoutStandings(): void {
    const box = minimapLayout(window.innerWidth, window.innerHeight, this.touch);
    const top = `${box.bottom}px`;
    // 남은 높이를 넘기면 아래쪽 HUD를 덮는다. 넘치는 만큼은 잘라 낸다.
    const room = `${Math.max(0, window.innerHeight - box.bottom - VIS.minimap.margin)}px`;
    if (this.standingsBox.style.top === top && this.standingsBox.style.maxHeight === room) return;
    this.standingsBox.style.top = top;
    this.standingsBox.style.maxHeight = room;
  }
}

// 점수판도 고지 배너와 같은 이름 규칙을 쓴다 — 한 화면에서 같은 팀을 다르게 부르면 안 된다.
const formatScore = (world: ClientWorld, score: Record<string, number>): string => {
  const entries = Object.entries(score);
  if (entries.length === 0) return '';
  return entries.map(([team, v]) => `${teamLabel(world, Number(team))} ${v}`).join(' · ');
};
