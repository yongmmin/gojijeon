/**
 * 고지 상태 배너(화면 상단).
 *
 * 맵 한가운데를 보고 있지 않아도 지금 누가 먹고 있는지 알아야 움직일 수 있다.
 * 판정은 전부 서버가 하고 여기서는 NetOutpost를 읽어 문장으로 바꾸기만 한다.
 */
import { OUTPOST, Phase, TICK_HZ, type NetOutpost } from '@gojijeon/shared';
import type { ClientWorld } from '../net/clientWorld';
import { teamColor } from '../render/colors';
import { teamLabel } from '../render/teamLabel';
import { OUTPOST_VIS } from '../render/visualConfig';
import { clear, el, setShown, setText } from './dom';
import { t } from '../i18n';

// 점령 시간은 밸런스 값이다 — 숫자를 여기 적어 두면 balance.ts를 고칠 때마다 거짓말이 된다.
const CAPTURE_SECONDS = Math.round(OUTPOST.captureTicks / TICK_HZ);

/** 개인전 누적 점령 줄은 이만큼만. 8명 전부 적으면 상단 패널이 화면 절반까지 내려온다. */
const HOLD_ROWS = 3;

export class OutpostBanner {
  /** 상단 페이즈 패널 안에 들어가는 한 덩어리. 위치는 그 패널이 정한다. */
  readonly root = el('div', { class: 'hud-outpost' });

  private readonly titleNode = el('div');
  private readonly stateNode = el('div', { class: 'muted mono' });
  private readonly barWrap = el('div', { class: 'bar' });
  private readonly barFill = el('i');
  private readonly holdNode = el('div', { class: 'muted mono' });
  private holdSignature = '';

  constructor() {
    this.barWrap.style.width = '100%';
    this.barWrap.style.marginTop = '4px';
    this.barWrap.append(this.barFill);
    this.root.append(this.titleNode, this.stateNode, this.barWrap, this.holdNode);
    setShown(this.root, false);
  }

  update(world: ClientWorld, outpost: NetOutpost | undefined): void {
    setShown(this.root, outpost !== undefined);
    if (!outpost) return;

    const owner = outpost.owner;
    setText(this.titleNode, owner === null ? t('hill.neutral') : t('hill.owned', { team: teamLabel(world, owner) }));
    this.titleNode.style.color = owner === null ? OUTPOST_VIS.neutral : teamColor(owner);

    const pct = Math.round(Math.min(1, Math.max(0, outpost.progress)) * 100);
    const capturing = outpost.capturing;
    // 준비 중에는 중앙이 봉쇄되어 있어 게이지가 절대 움직이지 않는다. 그걸 먼저 말한다.
    if (world.snapshot?.phase === Phase.PREP) {
      setText(this.stateNode, t('hill.sealed'));
      this.stateNode.style.color = '';
      this.barFill.style.width = '0%';
      setShown(this.holdNode, false);
      return;
    }
    if (outpost.contested) {
      setText(this.stateNode, t('hill.contested', { pct }));
      this.stateNode.style.color = OUTPOST_VIS.contest;
    } else if (capturing !== null) {
      setText(this.stateNode, t('hill.capturing', { team: teamLabel(world, capturing), pct }));
      this.stateNode.style.color = teamColor(capturing);
    } else {
      // 규칙 설명은 따로 두지 않고 여기서 한다 — 고지가 비어 있을 때가 그 규칙이 필요한 순간이다.
      setText(this.stateNode, pct > 0 ? t('hill.decaying', { pct }) : t('hill.empty', { sec: CAPTURE_SECONDS }));
      this.stateNode.style.color = '';
    }

    this.barFill.style.width = `${pct}%`;
    this.barFill.style.background = outpost.contested
      ? OUTPOST_VIS.contest
      : capturing !== null
        ? teamColor(capturing)
        : OUTPOST_VIS.neutral;

    this.updateHold(world, outpost);
  }

  /** 개인전에서는 누적 점령 시간이 곧 승리 조건이다. 승부가 어디쯤인지 보여준다. */
  private updateHold(world: ClientWorld, outpost: NetOutpost): void {
    const rows = Object.entries(outpost.hold).filter(([, ticks]) => ticks > 0);
    const show = outpost.holdToWin > 0 && rows.length > 0;
    setShown(this.holdNode, show);
    if (!show) {
      this.holdSignature = '';
      return;
    }

    rows.sort((a, b) => b[1] - a[1]);
    rows.length = Math.min(rows.length, HOLD_ROWS);
    const goal = outpost.holdToWin / TICK_HZ;
    // 이름이 바뀌는 경우(합류·퇴장)도 있으므로 표시 문자열까지 서명에 넣는다.
    const lines = rows.map(([team, ticks]) => ({
      team: Number(team),
      text: `${teamLabel(world, Number(team))} ${Math.floor(ticks / TICK_HZ)}s / ${Math.round(goal)}s`,
    }));
    const sig = lines.map((l) => l.text).join('|');
    if (sig === this.holdSignature) return;
    this.holdSignature = sig;

    clear(this.holdNode);
    for (const line of lines) {
      const dot = el('span', { class: 'sw' });
      dot.style.background = teamColor(line.team);
      dot.style.display = 'inline-block';
      dot.style.width = '8px';
      dot.style.height = '8px';
      dot.style.marginRight = '5px';
      this.holdNode.append(el('div', {}, [dot, document.createTextNode(line.text)]));
    }
  }
}
