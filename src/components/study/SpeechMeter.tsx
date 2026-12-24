'use client';

/**
 * 🎙️ 说话体检卡：录音时显示实时音高条，录完给三星 + 一条改进建议。
 *
 * 只做「看见自己的声音」，不打分排名、不传服务器，全部在浏览器里算完就扔。
 */
import { contourPoints } from '@/lib/pitch-tone';
import {
  EMPTY_SPEECH,
  scoreSpeech,
  speechVerdict,
  voicedSeconds,
  type SpeechStats,
} from '@/lib/speech-meter';

const W = 260;
const H = 72;

export interface SpeechMeterProps {
  /** 这一轮的最终统计；null 表示还没录 */
  stats: SpeechStats | null;
  /** 录音进行中的实时统计，用来画跳动曲线 */
  live?: SpeechStats | null;
  recording?: boolean;
  /** 卡片标题（背诗场景叫「背诗体检」） */
  title?: string;
  /** 没录时的提示语，不同场景说法不同 */
  idleHint?: string;
}

export function SpeechMeter({
  stats,
  live,
  recording = false,
  title = '说话体检',
  idleHint = '按「开始录音」说 3 句话，录完这里会告诉你哪里可以更好。',
}: SpeechMeterProps) {
  const shown = recording ? (live ?? EMPTY_SPEECH) : stats;
  const score = stats ? scoreSpeech(stats) : null;
  const contour = shown && shown.contour.length > 1 ? shown.contour : [0.5, 0.5];

  return (
    <div
      data-testid="speech-meter"
      className="mt-4 rounded-2xl bg-white/80 p-3 text-left ring-1 ring-[#e3d6ec]"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-black text-[#5b4032]">
          {recording ? '🎙️ 正在听你说…' : '🎙️ ' + title}
        </p>
        <span
          data-testid="speech-seconds"
          className="text-xs font-bold text-[#6b5040] tabular-nums"
        >
          {recording
            ? '已说 ' + voicedSeconds(shown ?? EMPTY_SPEECH) + ' 秒'
            : stats
              ? '说了 ' + voicedSeconds(stats) + ' 秒'
              : '还没录'}
        </span>
      </div>

      <svg
        aria-hidden
        viewBox={'0 0 ' + W + ' ' + H}
        className="mt-2 h-20 w-full rounded-xl bg-[#f3ecfa]"
      >
        {[0.25, 0.5, 0.75].map((y) => (
          <line
            key={y}
            x1={0}
            x2={W}
            y1={H * y}
            y2={H * y}
            stroke="rgba(124,58,237,0.12)"
            strokeWidth={1}
          />
        ))}
        <polyline
          data-testid="speech-curve"
          points={contourPoints(contour, W, H)}
          fill="none"
          stroke={score && score.stars === 3 ? '#3f8a6c' : '#ee8f6b'}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {stats ? (
        <div className="mt-2">
          <div className="flex items-center gap-2">
            <span data-testid="speech-stars" data-stars={score!.stars} className="text-lg">
              {'⭐'.repeat(score!.stars) + '☆'.repeat(3 - score!.stars)}
            </span>
            <span data-testid="speech-verdict" className="text-sm font-black text-[#5b4032]">
              {speechVerdict(score!)}
            </span>
          </div>
          <ul className="mt-1 space-y-1">
            {score!.tips.map((t, i) => (
              <li key={i} data-testid={'speech-tip-' + i} className="text-xs text-[#6b5040]">
                · {t}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p data-testid="speech-hint" className="mt-2 text-xs text-[#6b5040]">
          {recording ? '大声说、慢慢说，说得越连贯越好听。' : idleHint}
        </p>
      )}
    </div>
  );
}
