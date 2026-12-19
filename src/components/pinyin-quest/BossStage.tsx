'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GaHud } from '@/components/games/GaHud';
import { QuestScene, QuestBar, QUEST_TILE, QUEST_TILE_RIGHT, QUEST_TILE_WRONG } from './QuestScene';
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
    <QuestScene tone="rose">
      <QuestBar
        onBack={() => {
          sfxClick();
          onExit();
        }}
        backLabel="← 退出擂台"
        title="混淆擂台 · 60 秒"
        right={idx + 1 + '/' + questions.length}
      />

      <GaHud
        battery={Math.max(0, 10 - idx)}
        maxBattery={10}
        score={correct * 10 + bestCombo * 2}
        streak={combo}
        time={time}
        tone="dark"
      />

      <div className="flex flex-1 flex-col justify-center">
        <div className="mb-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              sfxClick();
              speakPinyin(question.answer.py, 0, question.answer.han);
            }}
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-rose-400 to-rose-600 text-3xl text-white shadow-[0_4px_0_#7a1a3a] transition active:translate-y-[2px] active:shadow-none"
            aria-label="听一遍"
          >
            🔊
          </button>
          <div>
            <p className="text-sm font-black text-white/85">听清楚了，选哪个音节？</p>
            <p className="text-[11px] font-bold text-white/45">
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
                className={
                  'py-4 text-2xl font-black ' +
                  (isAnswer ? QUEST_TILE_RIGHT : isPick ? QUEST_TILE_WRONG : QUEST_TILE)
                }
              >
                {option.py}
              </button>
            );
          })}
        </div>

        <p
          className="mt-3 min-h-[20px] text-center text-sm font-black text-white/85"
          aria-live="polite"
        >
          {picked === null
            ? ' '
            : picked === question.answer.py
              ? '对！连击 ×' + (combo + 1)
              : '听错了，正确是 ' + question.answer.py}
        </p>
      </div>

      <p className="mt-auto pt-3 text-center text-[11px] font-bold text-white/40">
        60 秒 15 题 · 连击 x2 起加分 · 听不清就再点一次喇叭
      </p>
    </QuestScene>
  );
}
