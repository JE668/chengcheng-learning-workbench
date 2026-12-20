'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMountEffect } from '@/lib/use-mount-effect';
import { buildTagPractice, type PracticeChar } from '@/lib/story-quiz';
import type { StoryQuiz } from '@/lib/story';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { recordTagMisses } from '@/lib/game-tags-log';
import { recordFocusRun, recentFocusRuns, type FocusRun } from '@/lib/game-focus-log';
import { recordRunLog } from '@/lib/game-weekly';
import FocusTrend from '@/components/games/FocusTrend';

// 故事题的「只练这一类」：把同一题型（tag）的远征题凑成 6 题，答完给一次成绩。
// 不领服务端台账、不发积分；错的题按题型记进成长册，练完记一条练习局成绩（画折线用）。
// 首帧不读 URL / localStorage —— 挂载后再补（useMountEffect），SSR 与客户端首帧一致。

const PRACTICE_GAME = 'story-capture';
const PRACTICE_COUNT = 6;
const START_SEED = 20261220;

export type { PracticeChar };

export default function StoryPracticeClient({ chars }: { chars: PracticeChar[] }) {
  const [ready, setReady] = useState(false);
  const [tag, setTag] = useState('');
  const [seed, setSeed] = useState(START_SEED);
  const [questions, setQuestions] = useState<StoryQuiz[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [done, setDone] = useState(false);
  const [runs, setRuns] = useState<FocusRun[]>([]);

  useMountEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const t = (sp.get('tag') ?? '').trim().slice(0, 12);
    setTag(t);
    setQuestions(buildTagPractice(chars, t, START_SEED, PRACTICE_COUNT));
    if (t) setRuns(recentFocusRuns(PRACTICE_GAME, t));
    setReady(true);
  });

  const q = questions[Math.min(idx, Math.max(0, questions.length - 1))];
  const isLast = idx + 1 >= questions.length;

  function choose(i: number) {
    if (picked !== null || done || !q) return;
    setPicked(i);
    if (i === q.answer) {
      sfxCorrect();
      setCorrect((n) => n + 1);
    } else {
      sfxWrong();
      recordTagMisses(PRACTICE_GAME, [{ q: 1, ok: false, tag: q.tag ?? tag, ms: 0, streak: 0 }]);
    }
  }

  function next() {
    if (picked === null) return;
    if (!isLast) {
      setIdx(idx + 1);
      setPicked(null);
      return;
    }
    const total = questions.length;
    recordFocusRun(PRACTICE_GAME, tag, correct, total);
    recordRunLog(PRACTICE_GAME, correct, total, correct * 10);
    setRuns(recentFocusRuns(PRACTICE_GAME, tag));
    setDone(true);
  }

  function again() {
    const ns = (seed + 7919) >>> 0 || 1;
    setSeed(ns);
    setQuestions(buildTagPractice(chars, tag, ns, PRACTICE_COUNT));
    setIdx(0);
    setPicked(null);
    setCorrect(0);
    setDone(false);
  }

  const okNow = picked !== null && q ? picked === q.answer : false;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6" data-testid="story-practice">
      <div className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#191340] p-5 text-white ring-1 ring-white/10">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#4a2f86_0%,#241a55_55%,#191340_100%)]" />
        <div className="relative">
          <div className="flex items-center justify-between gap-2">
            <Link href="/growth" className="text-sm font-bold text-white/70 hover:text-white">
              ← 回成长册
            </Link>
            <Link href="/story" className="text-xs font-bold text-white/60 hover:text-white">
              📖 回故事页
            </Link>
          </div>

          <h1 className="mt-3 font-serif text-3xl font-black tracking-wide text-amber-100">
            🎯 只练这一类
          </h1>
          {tag !== '' && (
            <p className="mt-1 text-sm font-bold text-white/70" data-testid="practice-tag">
              {'题型：' + tag + ' · 共 ' + (questions.length || PRACTICE_COUNT) + ' 题'}
            </p>
          )}

          {!ready && (
            <p className="mt-4 rounded-2xl bg-white/5 px-4 py-6 text-center text-sm font-bold text-white/60">
              正在备课…
            </p>
          )}

          {ready && tag === '' && (
            <p
              className="mt-4 rounded-2xl bg-white/5 px-4 py-5 text-sm font-bold text-white/70"
              data-testid="practice-notag"
            >
              没说练哪一类题。回成长册点「练这一类」过来就有了。
            </p>
          )}

          {ready && tag !== '' && questions.length === 0 && (
            <div
              className="mt-4 rounded-2xl bg-white/5 px-4 py-5 text-sm font-bold text-white/70"
              data-testid="practice-empty"
            >
              <p>
                {'「' +
                  tag +
                  '」这一类只出现在读故事的时候，没法单独出题。去故事页读一集，答对就能把它带回家。'}
              </p>
              <Link
                href="/story"
                className="mt-3 inline-block rounded-full bg-white/15 px-4 py-2 text-xs font-black text-amber-100 ring-1 ring-white/15 hover:bg-white/20"
              >
                去读故事 →
              </Link>
            </div>
          )}

          {ready && !done && q && (
            <div className="mt-4" data-testid="practice-play">
              <p
                className="text-xs font-black text-amber-200"
                data-testid="practice-progress"
                data-idx={idx}
                data-total={questions.length}
              >
                {'第 ' + (idx + 1) + ' / ' + questions.length + ' 题 · 已答对 ' + correct + ' 题'}
              </p>
              <p
                className="mt-3 rounded-2xl bg-white/10 px-4 py-3 text-base font-bold leading-relaxed ring-1 ring-white/10"
                data-testid="practice-question"
              >
                {q.q}
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {q.options.map((opt, i) => {
                  const state =
                    picked === null
                      ? 'idle'
                      : i === q.answer
                        ? 'right'
                        : i === picked
                          ? 'wrong'
                          : 'idle';
                  const tone =
                    state === 'right'
                      ? 'bg-emerald-500/25 text-emerald-50 ring-emerald-300/60'
                      : state === 'wrong'
                        ? 'bg-rose-500/25 text-rose-50 ring-rose-300/60'
                        : 'bg-white/10 text-white ring-white/15 hover:bg-white/20';
                  return (
                    <button
                      key={i}
                      type="button"
                      data-testid={'practice-opt-' + i}
                      data-state={state}
                      disabled={picked !== null}
                      onClick={() => choose(i)}
                      className={
                        'rounded-2xl px-4 py-3 text-left text-base font-black ring-1 transition disabled:cursor-default ' +
                        tone
                      }
                    >
                      {String.fromCharCode(65 + i) + '. ' + opt}
                    </button>
                  );
                })}
              </div>

              {picked !== null && (
                <div
                  className="mt-3 rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/10"
                  data-testid="practice-feedback"
                  data-ok={okNow ? 'true' : 'false'}
                >
                  <p className="text-sm font-black text-white">
                    {okNow ? '✅ 答对啦！' : '❌ 再想想：正确答案是「' + q.options[q.answer] + '」'}
                  </p>
                  {q.explain && <p className="mt-1 text-xs font-bold text-white/70">{q.explain}</p>}
                  <button
                    type="button"
                    data-testid="practice-next"
                    onClick={next}
                    className="mt-3 w-full rounded-full bg-amber-300 px-4 py-2.5 text-sm font-black text-[#2a1650] hover:bg-amber-200"
                  >
                    {isLast ? '看结果 →' : '下一题 →'}
                  </button>
                </div>
              )}

              {runs.length > 0 && <FocusTrend runs={runs} tag={tag} className="mt-4" />}
            </div>
          )}

          {ready && done && (
            <div
              className="mt-4 rounded-2xl bg-white/10 px-4 py-4 ring-1 ring-white/10"
              data-testid="practice-done"
              data-correct={correct}
              data-total={questions.length}
            >
              <p className="text-lg font-black text-amber-100">
                {'🎉 练完啦：答对 ' + correct + ' / ' + questions.length + ' 题'}
              </p>
              <p className="mt-1 text-xs font-bold text-white/70">
                {correct === questions.length
                  ? '这一类型全对了，真厉害！'
                  : correct * 2 >= questions.length
                    ? '已经过了一大半，再练一组就更稳了。'
                    : '错的地方已经记进成长册，回头再练一组。'}
              </p>
              <FocusTrend runs={runs} tag={tag} className="mt-3" />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="practice-again"
                  onClick={again}
                  className="rounded-full bg-amber-300 px-4 py-2 text-sm font-black text-[#2a1650] hover:bg-amber-200"
                >
                  🔁 再练一组
                </button>
                <Link
                  href="/growth"
                  data-testid="practice-back"
                  className="rounded-full bg-white/15 px-4 py-2 text-sm font-bold text-white ring-1 ring-white/15 hover:bg-white/20"
                >
                  📈 回成长册
                </Link>
                <Link
                  href="/story"
                  className="rounded-full bg-white/15 px-4 py-2 text-sm font-bold text-white ring-1 ring-white/15 hover:bg-white/20"
                >
                  📖 去读故事
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
