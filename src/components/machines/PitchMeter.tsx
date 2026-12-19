'use client';

/**
 * 🎤 音高尺：让孩子对着麦克风念一遍，屏幕上实时画出音高曲线，
 * 录完再和四条标准声调比一比，告诉他「刚才念得像第几声」。
 *
 * 麦克风只给建议，最终放哪个炉子还是孩子自己决定 —— 权限被拒、
 * 设备没有、浏览器不支持时整块退回纯手动，游戏照常玩。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MATCH_THRESHOLD,
  TONE_SHAPE,
  bestTone,
  contourPoints,
  detectPitch,
  normalizeContour,
  type ToneNo,
} from '@/lib/pitch-tone';

export interface PitchResult {
  tone: ToneNo;
  similarity: number;
  contour: number[];
}

export interface PitchMeterProps {
  disabled?: boolean;
  onResult: (result: PitchResult | null) => void;
}

/** 录音时长：一个声调念完大约 0.6~1 秒，留一点余量 */
const LISTEN_MS = 1600;
const W = 240;
const H = 84;
const SHAPE_TEXT: Record<ToneNo, string> = {
  1: '又高又平',
  2: '往上扬',
  3: '先降再升',
  4: '一路往下',
};

type Phase = 'idle' | 'listen' | 'done' | 'error';

export function PitchMeter({ disabled = false, onResult }: PitchMeterProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [wave, setWave] = useState<number[]>([]);
  const [hz, setHz] = useState<number | null>(null);
  const [result, setResult] = useState<PitchResult | null>(null);
  const [err, setErr] = useState('');

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const endedRef = useRef(false);
  const samplesRef = useRef<Array<number | null>>([]);

  const release = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx) {
      try {
        void ctx.close();
      } catch {
        /* 关不掉就算了，浏览器会自己回收 */
      }
    }
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) stream.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    return () => {
      endedRef.current = true;
      release();
    };
  }, [release]);

  const finish = useCallback(() => {
    endedRef.current = true;
    release();
    const r = bestTone(samplesRef.current);
    setResult(r);
    setPhase('done');
    onResult(r);
  }, [onResult, release]);

  const start = useCallback(async () => {
    if (disabled || phase === 'listen') return;
    setErr('');
    setResult(null);
    setWave([]);
    setHz(null);
    samplesRef.current = [];
    endedRef.current = false;
    const md = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
    if (!md || typeof md.getUserMedia !== 'function') {
      setPhase('error');
      setErr('这个浏览器没有麦克风接口，用耳朵听也一样能玩～');
      onResult(null);
      return;
    }
    try {
      const stream = await md.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AC =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) throw new Error('no-audio-context');
      const ctx = new AC();
      ctxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const rate = ctx.sampleRate;
      setPhase('listen');
      const t0 = performance.now();
      const tick = () => {
        if (endedRef.current) return;
        analyser.getFloatTimeDomainData(buf);
        const f = detectPitch(buf, rate);
        samplesRef.current.push(f);
        setHz(f);
        setWave(normalizeContour(samplesRef.current.slice(-24)));
        if (performance.now() - t0 >= LISTEN_MS) {
          finish();
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setPhase('error');
      setErr('没拿到麦克风。在浏览器弹窗里点「允许」再试，或者直接用耳朵判断。');
      onResult(null);
    }
  }, [disabled, finish, onResult, phase]);

  const skip = () => {
    endedRef.current = true;
    release();
    setPhase('idle');
    setWave([]);
    setHz(null);
    setResult(null);
    onResult(null);
  };

  const listening = phase === 'listen';
  const matched = result !== null && result.similarity >= MATCH_THRESHOLD;
  const line = wave.length > 1 ? contourPoints(wave, W, H) : contourPoints([0.5, 0.5], W, H);

  return (
    <div data-testid="pitch-meter" className="rounded-2xl bg-white/5 p-2 ring-1 ring-white/10">
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="pitch-start"
          aria-label="对麦克风念一遍，测一测音高"
          onClick={() => {
            void start();
          }}
          disabled={disabled || listening}
          className="flex shrink-0 items-center gap-1 rounded-full bg-[#f6c56b] px-3 py-1.5 text-xs font-black text-[#4a2a12] shadow-[0_3px_0_#b07a34] transition hover:-translate-y-0.5 active:translate-y-0.5 disabled:opacity-60"
        >
          <span aria-hidden>{listening ? '👂' : '🎤'}</span>
          <span>{listening ? '听你说…' : '我念一遍'}</span>
        </button>
        <p
          data-testid="pitch-hint"
          className="min-w-0 flex-1 text-[11px] font-bold leading-snug text-amber-100/75"
        >
          {err
            ? err
            : listening
              ? '慢慢念，把声音拖长一点，曲线才好看得清。'
              : result
                ? '你刚才的音高' + SHAPE_TEXT[result.tone] + '，最像' + result.tone + ' 声。'
                : '按一下 🎤，对着麦克风念出这个字，看看你的音高是什么形状。'}
        </p>
        {phase === 'error' ? (
          <button
            type="button"
            data-testid="pitch-skip"
            onClick={skip}
            className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-black text-amber-100 ring-1 ring-white/20"
          >
            知道了
          </button>
        ) : null}
      </div>

      <svg
        aria-hidden
        viewBox={'0 0 ' + W + ' ' + H}
        className="mt-1.5 h-16 w-full rounded-xl bg-black/30"
      >
        {[0.25, 0.5, 0.75].map((y) => (
          <line
            key={y}
            x1={0}
            x2={W}
            y1={H * y}
            y2={H * y}
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
          />
        ))}
        {[1, 2, 3, 4].map((t) => (
          <polyline
            key={t}
            points={contourPoints(TONE_SHAPE[t as ToneNo], W, H)}
            fill="none"
            stroke={result && result.tone === t ? 'rgba(253,224,71,0.9)' : 'rgba(255,255,255,0.12)'}
            strokeWidth={result && result.tone === t ? 2 : 1}
            strokeDasharray="4 4"
          />
        ))}
        <polyline
          data-testid="pitch-wave"
          points={line}
          fill="none"
          stroke={matched ? '#6ee7b7' : '#fdba74'}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="mt-1 flex items-center justify-between text-[10px] font-bold text-amber-100/70">
        <span data-testid="pitch-hz" className="tabular-nums">
          {hz ? hz + ' Hz' : '—'}
        </span>
        <span
          data-testid="pitch-result"
          data-tone={result ? result.tone : ''}
          data-sim={result ? Math.round(result.similarity * 100) : ''}
          className="tabular-nums"
        >
          {result
            ? (matched ? '很像第' + result.tone + '声 · ' : '不太像 · ') +
              Math.round(result.similarity * 100) +
              '%'
            : '还没测'}
        </span>
      </div>
    </div>
  );
}
