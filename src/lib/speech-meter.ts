import { detectPitch, normalizeContour } from '@/lib/pitch-tone';

/**
 * 说话体检：把一段「实时采样到的基频序列」压成几个孩子听得懂的指标。
 *
 * 和声调烤炉不同，这里不判断「像第几声」，只回答三件事：
 * 1. 你到底开口了没有（有声帧比例）；
 * 2. 声音稳不稳（音高波动）；
 * 3. 说话有没有起伏（讲故事的调子比念课文好听）。
 */
export interface SpeechStats {
  /** 总采样帧数（每帧约 90ms） */
  frames: number;
  /** 其中判为有声的帧数 */
  voiced: number;
  /** 有声占比 0~1 */
  voicedRatio: number;
  /** 平均基频 Hz（没有声音时为 0） */
  avgHz: number;
  minHz: number;
  maxHz: number;
  /** 起伏：(max - min) / avg，念课文约 0.05，讲故事常在 0.2 以上 */
  spread: number;
  /** 5 点音高曲线，0 最低 1 最高 */
  contour: number[];
}

/** 有声比例低于这个值：基本等于没说几句 */
export const SPEECH_MIN_VOICED = 0.35;
/** 有声比例高于这个值：一直在说，很连贯 */
export const SPEECH_GOOD_VOICED = 0.6;
/** 起伏大于这个值：语调有高有低 */
export const SPEECH_GOOD_SPREAD = 0.18;

export const EMPTY_SPEECH: SpeechStats = {
  frames: 0,
  voiced: 0,
  voicedRatio: 0,
  avgHz: 0,
  minHz: 0,
  maxHz: 0,
  spread: 0,
  contour: [],
};

export function summarizeSpeech(samples: Array<number | null>): SpeechStats {
  const frames = samples.length;
  const pitched = samples.filter((s): s is number => typeof s === 'number' && s > 0);
  if (frames === 0 || pitched.length === 0) {
    return { ...EMPTY_SPEECH, frames, contour: frames === 0 ? [] : normalizeContour(samples) };
  }
  const sum = pitched.reduce((a, b) => a + b, 0);
  const avgHz = sum / pitched.length;
  const minHz = Math.min(...pitched);
  const maxHz = Math.max(...pitched);
  return {
    frames,
    voiced: pitched.length,
    voicedRatio: pitched.length / frames,
    avgHz: Math.round(avgHz),
    minHz: Math.round(minHz),
    maxHz: Math.round(maxHz),
    spread: avgHz > 0 ? (maxHz - minHz) / avgHz : 0,
    contour: normalizeContour(samples),
  };
}

export interface SpeechScore {
  stars: 1 | 2 | 3;
  tips: string[];
}

/**
 * 三星规则（儿童友好：只说「怎么更好」，不说「你错了」）：
 * - 一句话没说 / 全是噪音 → 1 星；
 * - 说了但断断续续 → 2 星；
 * - 说得连贯但没有起伏 → 2 星 + 一条起伏建议；
 * - 连贯又有起伏 → 3 星。
 */
export function scoreSpeech(stats: SpeechStats): SpeechScore {
  const tips: string[] = [];
  if (stats.voiced === 0 || stats.frames === 0) {
    return { stars: 1, tips: ['还没听到声音，靠近麦克风再说一次吧～'] };
  }
  if (stats.voicedRatio < SPEECH_MIN_VOICED) {
    tips.push('说得有点短，或者声音太小；凑近麦克风，把 3 个问题都说完。');
  }
  if (stats.spread < SPEECH_GOOD_SPREAD) {
    tips.push('调子有点平，像念课文；试着像讲故事那样有高有低。');
  }
  if (stats.voicedRatio >= SPEECH_GOOD_VOICED && stats.spread >= SPEECH_GOOD_SPREAD) {
    return { stars: 3, tips: ['说得又连贯又有起伏，像小主播！'] };
  }
  if (stats.voicedRatio >= SPEECH_MIN_VOICED) {
    return { stars: 2, tips };
  }
  return { stars: 1, tips };
}

/** 给 UI 用的一句话总结 */
export function speechVerdict(score: SpeechScore): string {
  if (score.stars === 3) return '很棒！';
  if (score.stars === 2) return '不错，再练一练';
  return '再试一次';
}

/**
 * 把实时采到的基频帧（可能含 null）换算成「说话时长」的粗略秒数，
 * 给界面显示「说了 X 秒」。帧间隔由采集端决定，默认 90ms。
 */
export function voicedSeconds(stats: SpeechStats, frameMs = 90): number {
  return Math.round((stats.voiced * frameMs) / 100) / 10;
}

/** 采集端用：从一段时域波形算基频，没声就返回 null（供 summarizeSpeech 统计） */
export function pitchOfBuffer(buf: Float32Array, sampleRate: number): number | null {
  return detectPitch(buf, sampleRate);
}
