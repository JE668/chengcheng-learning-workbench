'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClayCard } from '@/components/design-system';
import { GaHud } from '@/components/games/GaHud';
import { makeRng } from '@/lib/ga-engine';
import { speakPinyin } from '@/lib/speak';
import { sfxCorrect, sfxWrong, sfxClick } from '@/lib/sfx';
import { buildEarQuestions, type EarQuestion, type StageReport } from '@/lib/pinyin-quest/rules';
import type { Paper } from '@/lib/pinyin-quest/data';

/**
 * ① 双胞胎耳力：听一个音，两张卡里选。
 *
 * 机制（GA「选择立即影响结果」）：答对 +1 电、答错 −1 电；电量见底仍能继续，
 * 只影响「能不能一直听下去」，不扣分——一年级不要用失败感做阻力。
 */
export default function EarStage({
  paper,
  seed,
  onDone,
  onExit,
}: {
  paper: Paper;
  seed: number;
  onDone: (report: StageReport) => void;
  onExit: () => void;
}) {
  const questions = useMemo(() => buildEarQuestions(paper, makeRng(seed)), [paper, seed]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [battery, setBattery] = useState(6);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const correctRef = useRef(0);
  const mistakesRef = useRef<StageReport['mistakes']>([]);
  const finishedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const question = questions[idx];

  const speak = useCallback((q: EarQuestion) => {
    speakPinyin(q.py, 0, q.han);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onDone({ correct: correctRef.current, total: questions.length, mistakes: mistakesRef.current });
  }, [onDone, questions.length]);

  function choose(card: string) {
    if (picked || !question) return;
    setPicked(card);
    const ok = card === question.answer;
    if (ok) {
      correctRef.current += 1;
      setScore((s) => s + 10);
      setBattery((b) => Math.min(6, b + 1));
      setStreak((s) => s + 1);
      sfxCorrect();
    } else {
      mistakesRef.current.push({ pair: question.key, shown: card, answer: question.answer });
      setBattery((b) => Math.max(0, b - 1));
      setStreak(0);
      sfxWrong();
      speak(question);
    }
    const next = idx + 1;
    timerRef.current = window.setTimeout(
      () => {
        setPicked(null);
        if (next >= questions.length) {
          finish();
        } else {
          setIdx(next);
          const q = questions[next];
          if (q) speak(q);
        }
      },
      ok ? 620 : 1250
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
          className="rounded-xl px-3 py-2 text-sm font-bold text-violet-700 hover:bg-violet-100"
        >
          ← 返回
        </button>
        <h2 className="text-base font-black text-violet-900 md:text-lg">
          双胞胎耳力 · {paper.title}
        </h2>
        <span className="text-sm font-bold text-gray-500">
          {idx + 1}/{questions.length}
        </span>
      </div>

      <GaHud
        battery={battery}
        maxBattery={6}
        score={score}
        streak={streak}
        extra={question.kind === 'initial' ? '声母' : '韵母'}
      />

      <ClayCard theme="violet" surface className="p-5 text-center">
        <p className="mb-1 text-sm font-bold text-violet-700">听一听，点出你听到的那个音</p>
        <p className="mb-4 text-xs text-gray-500">同一个字，只差一个音，慢慢听</p>
        <button
          type="button"
          onClick={() => {
            sfxClick();
            speak(question);
          }}
          className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-4xl text-white shadow-lg transition active:scale-95"
          aria-label="再听一遍"
        >
          🔊
        </button>

        <div className="grid grid-cols-2 gap-4">
          {question.cards.map((card) => {
            const isPick = picked === card;
            const isAnswer = picked !== null && card === question.answer;
            return (
              <button
                key={card}
                type="button"
                onClick={() => choose(card)}
                disabled={picked !== null}
                className={[
                  'flex h-32 items-center justify-center rounded-4xl text-5xl font-black transition',
                  isAnswer
                    ? 'bg-emerald-100 text-emerald-700 ring-4 ring-emerald-400'
                    : isPick
                      ? 'bg-rose-100 text-rose-600 ring-4 ring-rose-300 animate-[mokoShake_0.4s_ease-in-out]'
                      : 'bg-white text-violet-800 shadow-md hover:scale-[1.02] active:scale-95',
                ].join(' ')}
              >
                {card}
              </button>
            );
          })}
        </div>

        <p className="mt-4 h-5 text-sm font-bold" aria-live="polite">
          {picked === null
            ? ' '
            : picked === question.answer
              ? '答对啦！这个音听得很准 ⚡'
              : '差一点～正确答案是 ' + question.answer + '，再听一遍'}
        </p>
      </ClayCard>

      {battery <= 0 && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-center text-xs font-bold text-amber-700">
          电量用完啦，答对还能充回来 —— 继续答就好，不影响成绩。
        </p>
      )}
    </div>
  );
}
