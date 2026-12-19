/**
 * 说话体检的采集端：在已有的麦克风流上挂一个 AnalyserNode，
 * 每 90ms 算一次基频，结束时交给 speech-meter 汇总。
 *
 * 为什么要单独一份而不是塞进 useRecorder：看图说话页面自己管理
 * MediaRecorder（还要上报 trackActivity），共用同一条 MediaStream 最省事，
 * 也避免同时开两路 getUserMedia 让麦克风指示灯闪两下。
 */
import { pitchOfBuffer, summarizeSpeech, type SpeechStats } from '@/lib/speech-meter';

export interface SpeechTracker {
  /** 结束采集，返回这轮的汇总（没开成功时返回空统计） */
  stop(): SpeechStats;
  /** 当前已经采集的帧数，界面可用来显示「正在听…」 */
  frames(): number;
}

const DEFAULT_INTERVAL_MS = 90;

export function startSpeechTracking(
  stream: MediaStream,
  opts: { onFrame?: (hz: number | null, stats: SpeechStats) => void; intervalMs?: number } = {}
): SpeechTracker | null {
  const { onFrame, intervalMs = DEFAULT_INTERVAL_MS } = opts;
  const AC =
    typeof window === 'undefined'
      ? undefined
      : window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;

  const samples: Array<number | null> = [];
  let ctx: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  try {
    ctx = new AC();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const rate = ctx.sampleRate;
    timer = setInterval(() => {
      try {
        analyser.getFloatTimeDomainData(buf);
        const hz = pitchOfBuffer(buf, rate);
        samples.push(hz);
        onFrame?.(hz, summarizeSpeech(samples));
      } catch {
        /* 单帧算失败就跳过，不要让整个采集挂掉 */
      }
    }, intervalMs);
  } catch {
    try {
      void ctx?.close();
    } catch {
      /* ignore */
    }
    return null;
  }

  return {
    stop() {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
      try {
        void ctx?.close();
      } catch {
        /* ignore */
      }
      ctx = null;
      return summarizeSpeech(samples);
    },
    frames() {
      return samples.length;
    },
  };
}
