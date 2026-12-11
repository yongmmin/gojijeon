/**
 * 소리를 실제로 내는 곳. 게임 하나에 하나(`audio`).
 *
 * 여기가 아는 것: AudioContext의 수명, 음소거, 광고 중 정지, 동시 발음 제한.
 * 무슨 사건에 무슨 소리를 낼지는 모른다 — 그건 cues.ts와 gameSfx.ts의 일이다.
 *
 * **AudioContext는 첫 사용자 입력에서 만든다.** 브라우저는 제스처 없이 만든
 * 컨텍스트를 막아 두고 콘솔에 경고를 찍는다. iOS는 touchend/click 안에서
 * resume해야만 풀린다. 그 전에 난 소리는 그냥 버린다 — 늦게 몰아서 내면 더 이상하다.
 */
import { RECIPES } from './recipes.js';
import { VoiceGate, type Placed } from './mix.js';
import { MUTE_KEY, SOUND } from './soundConfig.js';
import { makeNoise, schedule } from './synth.js';
import { Music, type MusicLevel } from './music.js';

/** 프라이빗 모드나 스토리지 차단 환경에서는 접근 자체가 throw 한다. net/session.ts와 같은 이유. */
const loadMuted = (): boolean => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
};

const saveMuted = (muted: boolean): void => {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* 저장 못 해도 이번 판에는 음소거가 유지된다. */
  }
};

/** 이름 입력칸에서 M을 치다 소리가 꺼지면 안 된다. input/inputController.ts와 같은 판정. */
const isTyping = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);

/** 이 중 하나라도 일어나면 브라우저가 소리를 허락한다. iOS는 touchend가 핵심이다. */
const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'click', 'keydown'] as const;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly gate = new VoiceGate(SOUND.mix.minGapMs, SOUND.mix.maxVoices);
  private muted = loadMuted();
  /** 광고가 소리를 쥐고 있다. 음소거와 따로 둔다 — 광고가 끝나도 사용자의 음소거는 남아야 한다. */
  private adHold = false;
  /**
   * 포털이 소리를 끄라고 한다(CrazyGames 설정). 게임 안 M 토글보다 우선이라
   * 사용자의 음소거 값과 섞지 않고 따로 든다 — M을 눌러도 이걸 풀 수는 없다.
   */
  private portalMute = false;
  private attached = false;
  private music: Music | null = null;
  /** 컨텍스트가 생기기 전에 정해진 음악 세기. 첫 입력에서 그대로 튼다. */
  private musicLevel: MusicLevel = 'off';

  get isMuted(): boolean {
    return this.muted;
  }

  /** 첫 제스처에서 소리를 풀고, M 키로 음소거를 토글한다. main에서 한 번 부른다. */
  attach(): void {
    if (this.attached) return;
    this.attached = true;
    // 리스너를 한 번 쓰고 떼지 않는다. iOS는 전화·알림 뒤에 컨텍스트를 다시 멈춰 두므로
    // 다음 터치에서 또 풀어 줘야 한다.
    for (const type of UNLOCK_EVENTS) {
      window.addEventListener(type, this.unlock, { capture: true, passive: true });
    }
    window.addEventListener('keydown', this.onKey);
  }

  toggleMute(): void {
    this.muted = !this.muted;
    saveMuted(this.muted);
    this.applyVolume();
  }

  /** 광고가 시작될 때 SDK 쪽에서 부른다. 컨텍스트를 통째로 멈춰 CPU도 쉬게 한다. */
  suspendForAd(): void {
    this.adHold = true;
    this.applyVolume();
    void this.ctx?.suspend().catch(() => undefined);
  }

  setPortalMuted(muted: boolean): void {
    this.portalMute = muted;
    this.applyVolume();
  }

  resumeAfterAd(): void {
    this.adHold = false;
    this.applyVolume();
    void this.ctx?.resume().catch(() => undefined);
  }

  /** 장면에 맞는 음악 세기. 매 프레임 불러도 된다(같은 값이면 아무것도 안 한다). */
  setMusic(level: MusicLevel): void {
    this.musicLevel = level;
    this.music?.set(level);
  }

  play(p: Placed): void {
    const { ctx, master, noise } = this;
    if (!ctx || !master || !noise || this.muted || this.adHold || this.portalMute || ctx.state !== 'running') return;
    const gain = SOUND.cueGain[p.id] * p.gain;
    if (gain <= 0.001) return;
    if (!this.gate.admit(p.id, performance.now())) return;

    const out = ctx.createGain();
    out.gain.value = gain;
    const pan = ctx.createStereoPanner();
    pan.pan.value = p.pan;
    out.connect(pan).connect(master);
    schedule(ctx, out, noise, RECIPES[p.id](p.tone), () => {
      pan.disconnect();
      this.gate.release();
    });
  }

  private readonly unlock = (): void => {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return; // Web Audio가 없는 환경. 소리 없이 게임은 그대로 돈다.
      }
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.noise = makeNoise(this.ctx);
      this.music = new Music(this.ctx, this.master, this.noise);
      this.music.set(this.musicLevel);
      this.applyVolume();
    }
    if (this.ctx.state !== 'running' && !this.adHold) void this.ctx.resume().catch(() => undefined);
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code !== 'KeyM' || e.repeat || isTyping(e.target)) return;
    this.toggleMute();
  };

  private applyVolume(): void {
    if (!this.master || !this.ctx) return;
    const v = this.muted || this.adHold || this.portalMute ? 0 : SOUND.masterVolume;
    // 즉시 0으로 자르면 울리던 소리가 딸깍 끊긴다. 아주 짧게 내린다.
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }
}

/** 게임 전체가 쓰는 하나. 광고 SDK도 이걸 잡아 suspendForAd/resumeAfterAd를 부른다. */
export const audio = new AudioEngine();
