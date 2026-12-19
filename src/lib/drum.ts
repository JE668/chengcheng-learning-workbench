/**
 * 🥁 萌可鼓的音色（Web Audio 实时合成，零音频文件）。
 *
 * 四只鼓音高各不相同：孩子不用看数字，光靠耳朵就能分辨「第几下是哪只鼓」。
 * 与 lib/sfx.ts 同一套思路（首次交互后才可用 AudioContext），所有异常静默忽略。
 */

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

/** 四只鼓的基频（C5 / A4 / F4 / D4）：从上到下依次变低，听感区分明显。 */
export const DRUM_FREQ = [523.25, 440, 349.23, 293.66];

/** 敲一只鼓。pad 会被夹进合法范围；delayMs 用于回放鼓点时错开。 */
export function playDrum(pad: number, delayMs = 0): void {
  const c = getCtx();
  if (!c) return;
  const i = Math.max(0, Math.min(DRUM_FREQ.length - 1, Math.floor(Number(pad) || 0)));
  const freq = DRUM_FREQ[i];
  const at = c.currentTime + Math.max(0, delayMs) / 1000;
  try {
    // 主体：正弦，音高快速下滑 —— 有「鼓皮被敲下去」的顿感
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.9, at);
    osc.frequency.exponentialRampToValueAtTime(freq, at + 0.05);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.22, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.26);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(at);
    osc.stop(at + 0.3);

    // 泛音：三角波，让鼓点更「亮」，也更容易分辨
    const hi = c.createOscillator();
    const hiGain = c.createGain();
    hi.type = 'triangle';
    hi.frequency.setValueAtTime(freq * 2, at);
    hiGain.gain.setValueAtTime(0, at);
    hiGain.gain.linearRampToValueAtTime(0.06, at + 0.005);
    hiGain.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
    hi.connect(hiGain);
    hiGain.connect(c.destination);
    hi.start(at);
    hi.stop(at + 0.14);
  } catch {
    /* 音频不可用就静音继续，游戏逻辑不受影响 */
  }
}
