/**
 * recipes.ts의 목소리 표 → Web Audio 노드.
 *
 * 소리 하나 = 목소리 여럿 → 소리 볼륨 → 좌우 팬 → 마스터. 노드는 매번 새로 만들고
 * 끝나면 버린다. 이 규모(동시 수십 개)에서는 풀링보다 이쪽이 단순하고 충분히 싸다.
 */
import type { Voice } from './recipes.js';

/** 1초짜리 백색 잡음. 모든 잡음 목소리가 이 버퍼 하나를 돌려 쓴다. */
export const makeNoise = (ctx: BaseAudioContext): AudioBuffer => {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
};

/** 지수 램프는 0을 못 지난다. 사실상 무음인 바닥값. */
const FLOOR = 0.0001;

/**
 * 목소리들을 out에 연결해 예약한다. 마지막 목소리가 끝나면 onEnd를 한 번 부른다.
 */
export const schedule = (
  ctx: AudioContext, out: AudioNode, noise: AudioBuffer, voices: readonly Voice[], onEnd: () => void,
): void => {
  const now = ctx.currentTime;
  let last: AudioScheduledSourceNode | null = null;
  let lastEnd = -1;

  for (const v of voices) {
    const t0 = now + (v.at ?? 0);
    const t1 = t0 + v.dur;
    const env = ctx.createGain();
    env.gain.setValueAtTime(FLOOR, t0);
    env.gain.linearRampToValueAtTime(Math.max(FLOOR, v.gain), t0 + Math.min(v.attack ?? 0.004, v.dur / 2));
    env.gain.exponentialRampToValueAtTime(FLOOR, t1);
    env.connect(out);

    let src: AudioScheduledSourceNode;
    if ('osc' in v) {
      const o = ctx.createOscillator();
      o.type = v.osc;
      o.frequency.setValueAtTime(v.f0, t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, v.f1), t1);
      o.connect(env);
      src = o;
    } else {
      const b = ctx.createBufferSource();
      b.buffer = noise;
      b.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = v.noise;
      f.Q.value = v.q ?? 0.7;
      f.frequency.setValueAtTime(v.f0, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(1, v.f1), t1);
      b.connect(f).connect(env);
      src = b;
    }
    src.start(t0);
    src.stop(t1 + 0.02);
    if (t1 > lastEnd) {
      lastEnd = t1;
      last = src;
    }
  }

  if (last) last.onended = onEnd;
  else onEnd();
};
