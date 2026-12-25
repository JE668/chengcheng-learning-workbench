'use client';

import { useState } from 'react';
import { playTts } from '@/lib/speak';
import { useRecorder } from './useRecorder';
import { useUpdateEffect } from '@/lib/use-mount-effect';

/**
 * 🔁 萌可复读机（2026-10-19 ③号升级）
 *
 * 三步循环：听范读 → 我来读 → 对比听。挂在古诗/课文朗读场景，
 * 让孩子模仿 TTS 范读并自我对比——朗读 fluency 训练的核心闭环。
 *
 * 设计：
 * - 范读：走 playTts 四层链（静态诗句命中 L0 零延迟）
 * - 录音：useRecorder（maxMs 12s，覆盖最长诗句）
 * - 对比：自己的录音 + 范读并排两个播放钮，孩子自己当小老师
 * - 状态机 idle(听范读) → recording → compare；任意步可重做
 */
export function RepeatMachine({
  text,
  lang = 'zh' as const,
  label,
}: {
  text: string;
  lang?: 'zh' | 'en';
  label?: string;
}) {
  const [phase, setPhase] = useState<'idle' | 'recording' | 'compare'>('idle');
  const [playingModel, setPlayingModel] = useState(false);
  const rec = useRecorder({ maxMs: 12000 });

  const playModel = async () => {
    setPlayingModel(true);
    try {
      await playTts(text, lang, { wsRate: 0.75, pauseMs: 200 });
    } finally {
      setPlayingModel(false);
    }
  };

  const startRecord = async () => {
    const ok = await rec.start();
    if (ok) setPhase('recording');
  };

  // 录音自动停（到 maxMs）后进入对比阶段
  useUpdateEffect(() => {
    if (phase === 'recording' && !rec.recording && rec.audioUrl) {
      setPhase('compare');
    }
  }, [phase, rec.recording, rec.audioUrl]);

  const reset = () => {
    // useRecorder 无 reset API；audioUrl 由 hook 内部管理生命周期，
    // 这里只回到第一步（新录音会覆盖旧 URL）
    setPhase('idle');
  };

  return (
    <div className="rounded-2xl p-4 bg-white border-2 border-[#f0dcc8] shadow-[0_4px_0_#ecd6c1]">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-2xl">🔁</span>
        <span className="font-black text-[#5b4032]">{label ?? '萌可复读机'}</span>
        <span className="text-xs text-[#6b5040] ml-auto">听范读 → 我来读 → 对比听</span>
      </div>

      {/* 三步指示条 */}
      <div className="flex items-center gap-1 mb-4 text-xs font-bold">
        {[
          { key: 'idle', icon: '👂', label: '1 听范读' },
          { key: 'recording', icon: '🎙️', label: '2 我来读' },
          { key: 'compare', icon: '🔍', label: '3 对比听' },
        ].map((st, i) => (
          <span key={st.key} className="flex items-center gap-1">
            <span
              className={`px-2 py-1 rounded-full ${
                phase === st.key
                  ? 'bg-[#8a67ad] text-white scale-105'
                  : 'bg-[#f6e7d6] text-[#6b5040]'
              } transition`}
            >
              {st.icon} {st.label}
            </span>
            {i < 2 && <span className="text-[#6b5040]">→</span>}
          </span>
        ))}
      </div>

      <div className="text-lg font-black text-[#5b4032] mb-4 text-center px-2">{text}</div>

      {phase === 'idle' && (
        <div className="flex justify-center gap-3">
          <button
            onClick={() => void playModel()}
            disabled={playingModel}
            className="px-5 py-2.5 rounded-full bg-[#b0523a] text-white font-black shadow-[0_3px_0_rgba(150,96,66,0.4)] transition disabled:opacity-60"
          >
            {playingModel ? '🔊 范读中…' : '🔊 听范读'}
          </button>
          <button
            onClick={() => void startRecord()}
            className="px-5 py-2.5 rounded-full bg-[#b0523a] text-white font-black shadow-[0_3px_0_rgba(150,96,66,0.4)] transition"
          >
            🎙️ 我来读
          </button>
        </div>
      )}

      {phase === 'recording' && (
        <div className="text-center">
          <div className="text-4xl mb-2 animate-pulse">🎙️</div>
          <div className="text-[#b0523a] font-black mb-3">正在录你的朗读…（读完自动停）</div>
          <button
            onClick={() => rec.stop()}
            className="px-6 py-2 rounded-full bg-[#f0e2d3] text-[#5b4032] font-black active:scale-95 transition"
          >
            ⏹ 说完了
          </button>
        </div>
      )}

      {phase === 'compare' && rec.audioUrl && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => {
                const a = new Audio(rec.audioUrl!);
                void a.play();
              }}
              className="px-4 py-3 rounded-2xl bg-[#84c9a9]/20 text-[#2f6b55] font-black border-2 border-[#f0dcc8] shadow-[0_3px_0_#ecd6c1] transition"
            >
              🎧 听我的
            </button>
            <button
              onClick={() => void playModel()}
              disabled={playingModel}
              className="px-4 py-3 rounded-2xl bg-[#b99ad6]/15 text-[#5b4032] font-black border-2 border-[#f0dcc8] shadow-[0_3px_0_#ecd6c1] transition disabled:opacity-60"
            >
              🔊 再听范读
            </button>
          </div>
          <div className="flex justify-center gap-3">
            <button
              onClick={() => void startRecord()}
              className="px-5 py-2 rounded-full bg-[#b0523a] text-white font-bold text-sm shadow-[0_3px_0_rgba(150,96,66,0.4)] transition"
            >
              🎙️ 再读一遍
            </button>
            <button
              onClick={reset}
              className="px-5 py-2 rounded-full bg-[#f0e2d3] text-[#6b5040] font-bold text-sm transition active:scale-95"
            >
              ✅ 完成
            </button>
          </div>
        </div>
      )}

      {rec.micError && (
        <div className="mt-3 text-xs text-red-400 text-center">
          🎤 {rec.micError}（需要设备麦克风权限）
        </div>
      )}
    </div>
  );
}
