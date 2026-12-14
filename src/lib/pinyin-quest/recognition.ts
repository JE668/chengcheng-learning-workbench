'use client';

/**
 * 🎤 浏览器语音识别（Web Speech API）封装。
 *
 * 为什么不用 MediaRecorder + 后端 ASR：一年级练习是「当场判断」，
 * 走服务端要多一次上传、要模型、要隐私说明，而 Chrome/Edge/Safari 自带识别
 * 延迟在 1s 内、完全够用。Safari 17+ 用 webkitSpeechRecognition。
 *
 * 两个设计取舍：
 *  1. **不在渲染期探测支持**：首帧就查 window 会与 SSR 输出不一致（hydration mismatch）。
 *     支持性在点击时判断，不支持就返回 unsupported，由界面给出兜底按钮。
 *  2. **识别失败不阻断练习**：返回 error 码，界面显示「家长帮我听」按钮，
 *     让家长点「读对了」，避免设备/网络问题把孩子卡住。
 */
import { useCallback, useEffect, useRef, useState } from 'react';

type RecognitionCtor = new () => RecognitionLike;

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

interface RecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

/** 取构造函数：标准名优先，Safari 用 webkit 前缀。 */
function getCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type MicError = 'unsupported' | 'no-speech' | 'denied' | 'network' | 'aborted' | 'unknown';

export interface MicOutcome {
  /** 识别到的文字（可能为空） */
  text: string;
  /** 失败原因，成功时为 null */
  error: MicError | null;
}

export function micErrorMessage(error: MicError): string {
  switch (error) {
    case 'unsupported':
      return '这个浏览器不支持语音识别，用「家长帮我听」来判吧～';
    case 'denied':
      return '麦克风没有开权限：点地址栏的小锁 → 允许麦克风，再试一次。';
    case 'no-speech':
      return '没有听到声音，靠近一点、大声一点再读一次吧～';
    case 'network':
      return '识别服务没连上，先让家长帮你听一次，网络好了再试。';
    case 'aborted':
      return '这次录音被中断了，再来一次吧。';
    default:
      return '没听清，再读一次吧～';
  }
}

/**
 * 一次识别。返回 Promise，永不 reject（失败也 resolve 成 { error }），
 * 这样调用方不需要 try/catch。
 */
export function recognizeOnce(timeoutMs = 8000): Promise<MicOutcome> {
  const Ctor = getCtor();
  if (!Ctor) return Promise.resolve({ text: '', error: 'unsupported' });
  return new Promise<MicOutcome>((resolve) => {
    let settled = false;
    let rec: RecognitionLike | null = null;
    const done = (outcome: MicOutcome) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        rec?.abort();
      } catch {
        /* 已结束 */
      }
      resolve(outcome);
    };
    const timer = window.setTimeout(() => done({ text: '', error: 'no-speech' }), timeoutMs);
    try {
      rec = new Ctor();
    } catch {
      done({ text: '', error: 'unsupported' });
      return;
    }
    rec.lang = 'zh-CN';
    rec.continuous = false;
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    rec.onresult = (event) => {
      let best = '';
      const first = event.results[0];
      if (first) for (let i = 0; i < first.length; i++) best = best || first[i].transcript || '';
      done({ text: best.trim(), error: best.trim() ? null : 'no-speech' });
    };
    rec.onerror = (event) => {
      const raw = event.error ?? '';
      const map: Record<string, MicError> = {
        'no-speech': 'no-speech',
        'not-allowed': 'denied',
        'service-not-allowed': 'denied',
        network: 'network',
        aborted: 'aborted',
        'audio-capture': 'unknown',
      };
      done({ text: '', error: map[raw] ?? 'unknown' });
    };
    rec.onend = () => done({ text: '', error: 'no-speech' });
    try {
      rec.start();
    } catch {
      done({ text: '', error: 'unsupported' });
    }
  });
}

export interface SpeechToText {
  /** 正在录音/识别 */
  busy: boolean;
  /** 最近一次错误，供界面提示 */
  error: MicError | null;
  listen: () => Promise<MicOutcome>;
  reset: () => void;
}

/** 组件用的小 hook：状态搬运 + 卸载时释放麦克风。 */
export function useSpeechToText(): SpeechToText {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MicError | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const listen = useCallback(async () => {
    setBusy(true);
    setError(null);
    const outcome = await recognizeOnce();
    if (!aliveRef.current) return outcome;
    setBusy(false);
    setError(outcome.error);
    return outcome;
  }, []);

  const reset = useCallback(() => setError(null), []);

  return { busy, error, listen, reset };
}
