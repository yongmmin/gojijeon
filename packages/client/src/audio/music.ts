/**
 * 배경 음악 — 코드로 합성하는 짧은 칩튠 루프. 파일이 없으니 빌드가 커지지 않는다.
 *
 * 첫 심사 반려 뒤 점검에서 "음악이 없다"가 화면 다음으로 큰 빈자리였다. 효과음만 있으면
 * 판 사이·대기 중이 정적이라 게임이 멈춘 것처럼 느껴진다.
 *
 * 세기는 둘이다. 'calm'(메뉴·정산)은 베이스와 아르페지오만, 'drive'(준비·전투)는 북까지.
 * 곡을 둘 만드는 대신(버린 안) 같은 곡의 겹을 빼고 더한다 — 장면이 바뀌어도 박자가
 * 끊기지 않는다.
 *
 * 스케줄링은 "조금 앞서 예약" 방식이다. setInterval로 매 프레임 음을 내면 탭이 느려질 때
 * 박자가 흔들린다. 오디오 시계로 0.2초 앞까지 미리 예약하면 타이머가 늦어도 박은 맞는다.
 */
import { MUSIC } from './soundConfig.js';

export type MusicLevel = 'off' | 'calm' | 'drive';

const NOTE = (semi: number): number => 220 * 2 ** (semi / 12); // A3 기준 반음

/** Am – F – C – G, 한 화음 16스텝(한 마디). 화음은 A3 기준 반음 높이. */
const CHORDS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5],
];
/** 아르페지오 순서(화음 구성음 번호, 12 = 한 옥타브 위). */
const ARP = [0, 1, 2, 1, 0, 1, 2, 3, 0, 1, 2, 1, 2, 3, 2, 1] as const;

export class Music {
  private level: MusicLevel = 'off';
  private step = 0;
  private nextTime = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly out: GainNode;

  constructor(private readonly ctx: AudioContext, dest: AudioNode, private readonly noise: AudioBuffer) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
  }

  set(level: MusicLevel): void {
    if (level === this.level) return;
    this.level = level;
    const target = level === 'off' ? 0 : MUSIC.volume;
    this.out.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
    if (level !== 'off' && !this.timer) {
      this.nextTime = this.ctx.currentTime + 0.05;
      this.timer = setInterval(this.pump, 50);
    }
  }

  private readonly pump = (): void => {
    if (this.level === 'off' && this.out.gain.value < 0.001) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      return;
    }
    const stepDur = 60 / MUSIC.bpm / 4;
    // 컨텍스트가 멈췄다 풀리면(광고) 밀린 박을 몰아 치지 않고 지금부터 다시 센다.
    if (this.nextTime < this.ctx.currentTime - 0.1) this.nextTime = this.ctx.currentTime + 0.05;
    while (this.nextTime < this.ctx.currentTime + 0.2) {
      this.playStep(this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % (16 * CHORDS.length);
    }
  };

  private playStep(step: number, t: number, dur: number): void {
    const chord = CHORDS[Math.floor(step / 16)] ?? CHORDS[0];
    const s = step % 16;
    if (s % 4 === 0 || s === 10) this.tone('triangle', NOTE(chord[0] - 12), t, dur * 2.6, 0.5);
    const idx = ARP[s] ?? 0;
    const semi = idx === 3 ? chord[0] + 12 : chord[idx] ?? chord[0];
    this.tone('square', NOTE(semi + 12), t, dur * 0.9, 0.09);
    if (this.level !== 'drive') return;
    if (s % 8 === 0) this.kick(t);
    if (s % 8 === 4) this.hit(t, 0.3, 1800, 0.12);
    if (s % 2 === 1) this.hit(t, 0.07, 7000, 0.03);
  }

  private tone(type: OscillatorType, freq: number, t: number, len: number, gain: number): void {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  private kick(t: number): void {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + 0.2);
  }

  private hit(t: number, gain: number, cutoff: number, len: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, Math.random() * 0.8); // 잡음 버퍼는 1초짜리다
    src.stop(t + len + 0.02);
  }
}
