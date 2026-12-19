/**
 * 声调的音高曲线：把麦克风录到的一串音高换算成五度标记法的形状，
 * 再和四条标准声调曲线比一比，看孩子刚念出来的是第几声。
 *
 * ⚠️ 纯函数，不碰 DOM / React / 麦克风 —— 录音与画图在 components/machines/PitchMeter.tsx。
 */

export type ToneNo = 1 | 2 | 3 | 4;

/** 曲线的采样点数（五度标记法取五个点） */
export const CONTOUR_LEN = 5;

/** 四条标准声调曲线（0 = 最低，1 = 最高）。照着普通话五度标记法画。 */
export const TONE_SHAPE: Record<ToneNo, number[]> = {
  // 一声 55：高而平
  1: [0.82, 0.82, 0.82, 0.82, 0.82],
  // 二声 35：从中间一路往上扬
  2: [0.3, 0.42, 0.58, 0.78, 1],
  // 三声 214：先掉到最低，再抬到半高（不像二声那样扬到顶）
  3: [0.6, 0.15, 0.1, 0.45, 0.7],
  // 四声 51：从最高一路往下
  4: [1, 0.72, 0.46, 0.22, 0.04],
};

/** 命中阈值：曲线相似度高于它才认定「听出来了」。 */
export const MATCH_THRESHOLD = 0.72;

/** 音高判定为静音/破音的下限上限（Hz）。 */
export const PITCH_MIN_HZ = 70;
export const PITCH_MAX_HZ = 600;

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0, Math.min(1, v));
}

/**
 * 把任意长度的一串音高（Hz，无效帧用 null）重采样成 5 个点并归一化到 0..1。
 * - 只按「有声帧」均匀分段，避免停顿把曲线压扁；
 * - 整体只有一个音高（完全平）时返回全 0.5，交给相似度去判。
 */
export function normalizeContour(samples: ReadonlyArray<number | null>): number[] {
  const voiced = samples.filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);
  if (voiced.length === 0) return Array.from({ length: CONTOUR_LEN }, () => 0.5);
  const lo = Math.min(...voiced);
  const hi = Math.max(...voiced);
  const span = hi - lo;
  if (span < 1) return Array.from({ length: CONTOUR_LEN }, () => 0.5);
  const per = voiced.length / CONTOUR_LEN;
  const out: number[] = [];
  for (let i = 0; i < CONTOUR_LEN; i += 1) {
    const from = Math.floor(i * per);
    const to =
      i === CONTOUR_LEN - 1 ? voiced.length : Math.max(from + 1, Math.floor((i + 1) * per));
    const bucket = voiced.slice(from, to);
    const avg = bucket.reduce((a, b) => a + b, 0) / bucket.length;
    out.push(clamp01((avg - lo) / span));
  }
  return out;
}

/** 两条曲线的相似度（1 = 完全一致，0 = 完全相反）。 */
export function similarity(a: ReadonlyArray<number>, b: ReadonlyArray<number>): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff += Math.abs(clamp01(a[i]) - clamp01(b[i]));
  return clamp01(1 - diff / a.length);
}

/** 在一串音高里挑出最像的声调。 */
export function bestTone(samples: ReadonlyArray<number | null>): {
  tone: ToneNo;
  similarity: number;
  contour: number[];
} {
  const contour = normalizeContour(samples);
  // 完全平的声音（只有音高没起伏）：只能是一声，别硬套到二声上去
  const flat = contour.every((v) => Math.abs(v - 0.5) < 1e-9);
  if (flat) return { tone: 1, similarity: similarity(contour, TONE_SHAPE[1]), contour };
  let best: ToneNo = 1;
  let top = -1;
  for (const tone of [1, 2, 3, 4] as ToneNo[]) {
    const s = similarity(contour, TONE_SHAPE[tone]);
    if (s > top) {
      top = s;
      best = tone;
    }
  }
  return { tone: best, similarity: top, contour };
}

/**
 * 自相关法估基频：给一段时域波形（-1..1），返回 Hz；静音或噪音返回 null。
 * 只用来画曲线，允许粗糙 —— 错了顶多提示「再念一遍」。
 */
export function detectPitch(buf: Float32Array, sampleRate: number): number | null {
  const n = buf.length;
  if (n < 256 || sampleRate <= 0) return null;
  // 先看音量：太小就当静音，别把底噪当音高
  let energy = 0;
  for (let i = 0; i < n; i += 1) energy += buf[i] * buf[i];
  const rms = Math.sqrt(energy / n);
  if (rms < 0.01) return null;

  const minLag = Math.floor(sampleRate / PITCH_MAX_HZ);
  const maxLag = Math.floor(sampleRate / PITCH_MIN_HZ);
  let bestLag = -1;
  let bestCorr = 0;
  for (let lag = minLag; lag <= Math.min(maxLag, n - 1); lag += 1) {
    let corr = 0;
    for (let i = 0; i < n - lag; i += 1) corr += buf[i] * buf[i + lag];
    corr /= n - lag;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  if (bestLag < 0 || bestCorr < rms * rms * 0.35) return null;
  const hz = sampleRate / bestLag;
  if (hz < PITCH_MIN_HZ || hz > PITCH_MAX_HZ) return null;
  return Math.round(hz * 10) / 10;
}

/** 把曲线画成 SVG 折线点（x 均匀铺满 w，y 按 0..1 反向映射到 h）。 */
export function contourPoints(contour: ReadonlyArray<number>, w: number, h: number): string {
  if (contour.length === 0) return '';
  const step = contour.length > 1 ? w / (contour.length - 1) : w;
  return contour
    .map((v, i) => (i * step).toFixed(1) + ',' + (h - clamp01(v) * h).toFixed(1))
    .join(' ');
}
