'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClayCard } from '@/components/design-system';
import { GaHud } from '@/components/games/GaHud';
import { makeRng } from '@/lib/ga-engine';
import { useCountdown } from '@/lib/ga-hook';
import { speakPinyin } from '@/lib/speak';
import { sfxClick, sfxCorrect, sfxWrong } from '@/lib/sfx';
import { buildBossQuestions, type StageReport } from '@/lib/pinyin-quest/rules';
import { allSyllables } from '@/lib/pinyin-quest/data';

/**
 * ④ 混淆擂台（BOSS）：60 秒听音四选一，连击翻倍。
 *
 * 比赛有时间和心理压力，这一关专门练「听快、选稳」。60 秒 15 题，
 * 连击 x2/x3 给奖励分，但分数上限仍是 100（口径与其他关一致）。
 */
export default function BossStage({
  seed,
  onDone,
  onExit,
}: {
  seed: number;
  onDone: (report: StageReport) => void;
  onExit: () => void;
}) {
  const questions = useMemo(() => buildBossQuestions(allSyllables(), makeRng(seed), 15), [seed]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correct, setCorrect] = useState(0);
  const correctRef = useRef(0);
  const finishedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onDone({ correct: correctRef.current, total: questions.length, mistakes: [] });
  }, [onDone, questions.length]);

  // 计时只在组件挂载时启动；finish 内部用 finishedRef 兜住重复调用，渲染期不读 ref
  const { time } = useCountdown(60, true, finish);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const question = questions[idx];

  function choose(option: string) {
    if (!question || picked) return;
    setPicked(option);
    const ok = option === question.answer.py;
    if (ok) {
      correctRef.current += 1;
      setCorrect(correctRef.current);
      setCombo((c) => {
        const next = c + 1;
        setBestCombo((b) => Math.max(b, next));
        return next;
      });
      sfxCorrect();
    } else {
      setCombo(0);
      sfxWrong();
      speakPinyin(question.answer.py, 0, question.answer.han);
    }
    timerRef.current = window.setTimeout(
      () => {
        setPicked(null);
        if (idx + 1 >= questions.length) {
          finish();
        } else {
          setIdx(idx + 1);
        }
      },
      ok ? 420 : 1000
    );
  }

  if (!question) return null;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            sfxClick();
            onExit();
          }}
          className="rounded-xl px-3 py-2 text-sm font-bold text-rose-700 hover:bg-rose-100"
        >
          ← 退出擂台
        </button>
        <h2 className="text-base font-black text-rose-900 md:text-lg">混淆擂台 · 60 秒</h2>
        <span className="text-sm font-bold text-gray-500">
          {idx + 1}/{questions.length}
        </span>
      </div>

      <GaHud
        battery={Math.max(0, 10 - idx)}
        maxBattery={10}
        score={correct * 10 + bestCombo * 2}
        streak={combo}
        time={time}
      />

      <ClayCard theme="gradient-pink-rose" className="p-5">
        <div className="mb-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              sfxClick();
              speakPinyin(question.answer.py, 0, question.answer.han);
            }}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-3xl shadow-lg active:scale-95"
            aria-label="听一遍"
          >
            🔊
          </button>
          <div>
            <p className="text-sm font-bold text-rose-800">听清楚了，选哪个音节？</p>
            <p className="text-xs text-rose-700/70">
              连击 x{combo} · 最高 x{bestCombo}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {question.options.map((option) => {
            const isPick = picked === option.py;
            const isAnswer = picked !== null && option.py === question.answer.py;
            return (
              <button
                key={option.py}
                type="button"
                disabled={picked !== null}
                onClick={() => choose(option.py)}
                className={[
                  'rounded-3xl bg-white py-4 text-2xl font-black shadow-sm transition',
                  isAnswer
                    ? 'text-emerald-700 ring-4 ring-emerald-400'
                    : isPick
                      ? 'text-rose-600 ring-4 ring-rose-300'
                      : 'text-slate-800 hover:bg-rose-50 active:scale-95',
                ].join(' ')}
              >
                {option.py}
              </button>
            );
          })}
        </div>

        <p
          className="mt-3 min-h-[20px] text-center text-sm font-bold text-rose-800"
          aria-live="polite"
        >
          {picked === null
            ? ' '
            : picked === question.answer.py
              ? '对！连击 ×' + (combo + 1)
              : '听错了，正确是 ' + question.answer.py}
        </p>
      </ClayCard>
    </div>
  );
}
