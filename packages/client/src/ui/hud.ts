/**
 * 인게임 HUD. 캔버스가 아니라 DOM으로 그린다(텍스트 선명도 때문).
 *
 * 미니맵만 캔버스 쪽(render/minimap.ts)에 있다 — 우상단 자리를 비워 두고
 * 접속자 목록을 그 아래로 내린다.
 */
import {
  OUTPOST, PLAYER, Phase, TICK_HZ, TICK_MS, TILE, TILES, Tile, WEAPONS, ZONE,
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

const PHASE_LABEL: Record<Phase, string> = {
  [Phase.LOBBY]: '대기',
  [Phase.PREP]: '준비',
  [Phase.COMBAT]: '전투',
  [Phase.ROUND_END]: '라운드 종료',
  [Phase.MATCH_END]: '매치 종료',
};

/**
 * 페이즈 이름만으로는 "지금 뭘 못 하는지"를 알 수 없다.
 * 준비 중에도 사람은 때릴 수 있다는 것과, 막힌 것은 중앙뿐이라는 것을 같이 적는다.
 */
const PHASE_NOTE: Partial<Record<Phase, string>> = {
  [Phase.PREP]: '중앙 봉쇄 — 고지는 아직 점령할 수 없다 · 사람은 지금도 때릴 수 있다',
  [Phase.COMBAT]: '봉쇄 해제 — 고지를 지키면 내 것이 된다',
};

// 점령 시간은 밸런스 값이다 — 숫자를 여기 적어 두면 balance.ts를 고칠 때마다 거짓말이 된다.
const CAPTURE_SECONDS = Math.round(OUTPOST.captureTicks / TICK_HZ);

/** 상단중앙 패널과 고지 배너 사이 간격(px). 두 판이 붙어 보이지 않을 만큼만. */
const BANNER_GAP_PX = 6;

const HINTS =
  'WASD 이동 · 좌클릭 공격/채굴 · E 줍기 · Q 버리기 · B 건설 · C 무기는 어디서 나오나 · ' +
  `맵 한가운데 고지를 우리 팀만 ${CAPTURE_SECONDS}초 지키면 점령(포탑이 선다) · ` +
  'F 관전 카메라 · ESC 메뉴';

/**
 * 터치 기기의 페이즈 안내.
 *
 * 조작키 줄(HINTS)은 키보드가 없는 기기에서 한 글자도 맞는 말이 아니라 통째로
 * 숨긴다. 그런데 그 줄에는 **이 게임의 유일한 규칙 설명**(고지를 몇 초 지키면
 * 점령인가)이 섞여 있었다. 규칙만 뽑아 여기로 옮긴다 — 상단중앙은 준비·전투
 * 내내 떠 있고, 원래 "지금 고지를 먹을 수 있는가"에 답하는 칸이라 붙을 자리로도 맞다.
 *
 * 하단중앙에 짧은 줄로 남기는 안은 버렸다. 거기는 두 조이스틱 사이 틈이라
 * 안 그래도 좁고, 손가락이 오가는 자리다.
 */
const TOUCH_PHASE_NOTE: Partial<Record<Phase, string>> = {
  [Phase.PREP]: '중앙 봉쇄 — 고지는 아직 못 먹는다',
  [Phase.COMBAT]: `고지를 ${CAPTURE_SECONDS}초 지키면 점령`,
};

export interface HudHandlers {
  onLeave: () => void;
}

export interface HudModel {
  world: ClientWorld;
  rttMs: number;
  fps: number;
}

export class Hud {
  readonly root = el('div');

  private readonly resNode = el('div', { class: 'mono' });
  private readonly netNode = el('div', { class: 'muted mono' });
  private readonly phaseNode = el('div');
  private readonly clockNode = el('div', { class: 'mono hud-clock' });
  private readonly scoreNode = el('div', { class: 'muted' });
  private readonly phaseNote = el('div', { class: 'muted phase-note' });
  private readonly zoneNode = el('div', { class: 'muted mono' });
  private readonly weaponNode = el('div');
  private readonly weaponIcon = weaponIcon(22);
  private readonly outpost = new OutpostBanner();
  private readonly hpFill = el('i');
  private readonly hpText = el('div', { class: 'muted mono' });
  private readonly standings = StandingsTable.titled('compact', '순위');
  private readonly standingsBox = el('div', { class: 'panel corner tr hud-standings' });
  private readonly noticeNode = el('div', { class: 'panel corner bc hud-notice' });
  private readonly topCenter = el('div', { class: 'panel corner tc' });
  /** 배너 위치를 다시 잰 시점의 상단 패널 글자. 같으면 높이도 같다. */
  private bannerSig = '';
  /** 주 입력이 손가락인가. 세션 중에 바뀌지 않으므로 한 번만 묻는다. */
  private readonly touch = isTouch();

  constructor(handlers: HudHandlers) {
    this.root.append(
      this.buildTopLeft(),
      this.buildTopCenter(),
      this.outpost.root,
      this.buildBottomLeft(),
      this.buildStandings(),
      this.buildHints(),
      this.buildNotice(),
      this.buildLeave(handlers.onLeave),
    );
  }

  setVisible(v: boolean): void {
    setShown(this.root, v);
  }

  update({ world, rttMs, fps }: HudModel): void {
    const snap = world.snapshot;
    const me = world.me;

    setText(this.resNode, `광석 ${me ? me.ore : 0}   조각 ${me ? me.shard : 0}`);
    setText(this.netNode, `${Math.round(rttMs)}ms · ${Math.round(fps)}fps`);

    this.layoutStandings();

    if (snap) {
      setText(this.phaseNode, PHASE_LABEL[snap.phase] ?? snap.phase);
      const note = (this.touch ? TOUCH_PHASE_NOTE : PHASE_NOTE)[snap.phase] ?? '';
      setText(this.phaseNote, note);
      setShown(this.phaseNote, note !== '');
      this.updateZone(snap.zone, me);
      const remain = ((snap.phaseEndTick - snap.tick) * TICK_MS) / 1000;
      setText(this.clockNode, formatClock(remain));
      setText(this.scoreNode, `라운드 ${snap.round}   ${formatScore(world, snap.score)}`);
      this.standings.table.update(world);
    }
    this.layoutBanner(this.topCenter.textContent ?? '');
    this.outpost.update(world, snap?.outpost);

    const def = me && me.weapon ? WEAPONS[me.weapon] : null;
    setText(this.weaponNode, def ? def.name : '맨손');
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
    setShown(this.zoneNode, zone !== undefined);
    if (!zone) return;
    const tiles = Math.round(zone.radius / TILE);
    const out = me !== null && me.alive && Math.hypot(me.x - zone.x, me.y - zone.y) > zone.radius;
    setText(
      this.zoneNode,
      out ? `구역 밖 — 초당 ${ZONE.damagePerSecond} 피해` : `구역 반경 ${tiles}칸${zone.shrinking ? ' · 좁아지는 중' : ''}`,
    );
    this.zoneNode.style.color = out || zone.shrinking ? ZONE_VIS.color : '';
  }

  /** 관전처럼 계속 붙어 있어야 하는 안내. 화면을 덮는 오버레이 대신 쓴다. */
  setNotice(text: string | null): void {
    setShown(this.noticeNode, text !== null);
    if (text !== null) setText(this.noticeNode, text);
  }

  /**
   * ESC를 모르는 사람도 방을 떠날 수 있어야 한다. 구석에 작게 둔다.
   * 터치에서는 CSS가 숨긴다 — 오른쪽 위 메뉴 버튼이 같은 일을 하고, 이 자리는
   * 조이스틱 자리다.
   */
  private buildLeave(onLeave: () => void): HTMLElement {
    const btn = el('button', { class: 'clickable btn-leave', text: '나가기' });
    btn.addEventListener('click', onLeave);
    return btn;
  }

  private buildNotice(): HTMLElement {
    setShown(this.noticeNode, false);
    return this.noticeNode;
  }

  /** 키보드 안내. 터치 기기에서는 CSS가 통째로 숨긴다(TOUCH_PHASE_NOTE 참고). */
  private buildHints(): HTMLElement {
    return el('div', { class: 'panel corner bc muted hud-hints', text: HINTS });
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
    this.topCenter.append(
      this.phaseNode, this.clockNode, this.phaseNote, this.zoneNode, this.scoreNode,
    );
    return this.topCenter;
  }

  /**
   * 고지 배너를 상단중앙 패널 **바로 아래**에 붙인다.
   *
   * 예전에는 배너가 `top: 92px`이라는 상수 하나로 서 있었다. 그 값은 패널이
   * 한 줄짜리일 때만 맞는다 — 페이즈 안내가 두 줄로 접히면 패널이 126px까지
   * 자라서 실제로 46px이 겹쳤다(1350×1324 실측). 위에서 재는 값과 아래에서
   * 재는 값이 서로를 모르면 이렇게 된다.
   *
   * 그래서 상수를 버리고 패널의 실제 아래끝을 읽는다. CSS의 `top`은 첫 프레임
   * 전까지 쓰이는 초깃값으로만 남는다.
   *
   * 매 프레임 재지 않는다. 높이가 달라질 수 있는 때는 글자가 바뀌었을 때뿐이라
   * 그 순간에만 잰다 — getBoundingClientRect()는 강제 리플로를 부르므로
   * 120fps로 부를 이유가 없다.
   */
  private layoutBanner(signature: string): void {
    if (signature === this.bannerSig) return;
    this.bannerSig = signature;
    const top = Math.round(this.topCenter.getBoundingClientRect().bottom) + BANNER_GAP_PX;
    this.outpost.root.style.top = `${top}px`;
  }

  /** 무기·체력. 터치에서는 CSS가 좌상단 아래로 올린다 — 왼쪽 아래는 조이스틱 자리다. */
  private buildBottomLeft(): HTMLElement {
    return el('div', { class: 'panel corner bl hud-self' }, [
      el('div', { class: 'chips' }, [this.weaponIcon.node, this.weaponNode]),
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
