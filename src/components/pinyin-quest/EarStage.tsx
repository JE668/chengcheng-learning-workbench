'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GaHud } from '@/components/games/GaHud';
import { QuestScene, QuestBar, QUEST_TILE, QUEST_TILE_RIGHT, QUEST_TILE_WRONG } from './QuestScene';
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
 * 视觉：深色舞台 + 奶油立体字卡（与第 34 个之后的游戏同一套）。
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
    <QuestScene tone="violet">
      <QuestBar
        onBack={() => {
          sfxClick();
          onExit();
        }}
        title={'双胞胎耳力 · ' + paper.title}
        right={idx + 1 + '/' + questions.length}
      />

      <GaHud
        battery={battery}
        maxBattery={6}
        score={score}
        streak={streak}
        extra={question.kind === 'initial' ? '声母' : '韵母'}
        tone="dark"
      />

      <div className="flex flex-1 flex-col justify-center">
        <p className="text-center text-sm font-black text-white/85">听一听，点出你听到的那个音</p>
        <p className="mt-0.5 text-center text-[11px] font-bold text-white/45">
          同一个字，只差一个音，慢慢听
        </p>

        <button
          type="button"
          onClick={() => {
            sfxClick();
            speak(question);
          }}
          className="mx-auto my-4 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-b from-violet-400 to-fuchsia-600 text-4xl text-white shadow-[0_4px_0_#4c1d95] transition active:translate-y-[2px] active:shadow-none"
          aria-label="再听一遍"
        >
          🔊
        </button>

        <div className="grid grid-cols-2 gap-3">
          {question.cards.map((card) => {
            const isPick = picked === card;
            const isAnswer = picked !== null && card === question.answer;
            return (
              <button
                key={card}
                type="button"
                onClick={() => choose(card)}
                disabled={picked !== null}
                className={
                  'flex h-36 items-center justify-center text-5xl font-black ' +
                  (isAnswer ? QUEST_TILE_RIGHT : isPick ? QUEST_TILE_WRONG : QUEST_TILE)
                }
              >
                {card}
              </button>
            );
          })}
        </div>

        <p className="mt-3 h-5 text-center text-sm font-black text-white/85" aria-live="polite">
          {picked === null
            ? ' '
            : picked === question.answer
              ? '答对啦！这个音听得很准 ⚡'
              : '差一点～正确答案是 ' + question.answer + '，再听一遍'}
        </p>

        <div className="mt-4 rounded-2xl bg-black/25 p-3 ring-1 ring-white/10">
          <p className="text-[11px] font-black text-cyan-200">🎧 小耳朵贴士</p>
          <p className="mt-1 text-xs font-bold leading-relaxed text-white/80">
            同一个字只差一个音：先听完再选，不确定就再点一次喇叭。
          </p>
        </div>
      </div>

      {battery <= 0 && (
        <p className="mt-2 rounded-xl bg-black/30 px-3 py-2 text-center text-[11px] font-bold text-amber-200">
          电量用完啦，答对还能充回来 —— 继续答就好，不影响成绩。
        </p>
      )}

      <p className="mt-auto pt-3 text-center text-[11px] font-bold text-white/40">
        答对 +1 电 · 答错 −1 电 · 听错了会再放一遍
      </p>
    </QuestScene>
  );
}
