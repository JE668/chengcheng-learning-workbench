'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { FeltButton, FeltCard } from '@/components/design-system';
import GaHud from '@/components/games/GaHud';
import MokoCoach from '@/components/games/MokoCoach';
import { seedFromUrl } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import {
  MISTAKE_QUEST_GAME_ID,
  MISTAKE_QUEST_PERFECT_BONUS,
  MISTAKE_QUEST_RUN,
  type QuestPublicQuestion,
} from '@/lib/mistake-quest';
import { sfxClick, sfxComplete, sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useMountEffect } from '@/lib/use-mount-effect';

const SUBJECT_EMOJI: Record<string, string> = { 语文: '💗', 数学: '🔵', 英语: '💛' };

type Phase = 'loading' | 'error' | 'ready';

/**
 * 🎮 错题闯关（服务端权威判分版）：把「今天到期的错题」做成一局 GA 闯关。
 *
 * 开局 POST /api/mistake-quest/run：服务端把本局题目快照落库，只回不含答案的题面；
 * 每次选择 POST /api/mistake-quest/answer：服务端判对错、记流水、写回 SM-2 复习计划；
 * 通关 POST /api/mistake-quest/finish：服务端按快照 + 流水重放算分并发当天一次积分。
 * 客户端不再看到答案，也不能自报分数；选项顺序仍由种子确定性洗牌。
 */
export default function MistakeQuestPage() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [runId, setRunId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuestPublicQuestion[]>([]);
  const [dueTotal, setDueTotal] = useState(0);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<number, boolean>>({});
  const [reveals, setReveals] = useState<Record<number, { answer: string; wrong: string | null }>>(
    {}
  );
  const [finished, setFinished] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [reward, setReward] = useState<string | null>(null);
  const [lastGain, setLastGain] = useState(0);
  const [pending, setPending] = useState(false);
  const [answerError, setAnswerError] = useState<string | null>(null);
  /** 已经计入本地 GA 计分的题：网络重试拿到幂等回放时不再重复 run.answer */
  const answeredRef = useRef<Set<number>>(new Set());

  const run = useGaRun({
    gameId: MISTAKE_QUEST_GAME_ID,
    ...MISTAKE_QUEST_RUN,
    onFinish: (score) => {
      setFinalScore(score);
      setFinished(true);
      sfxComplete();
      void finishQuest();
    },
  });

  async function finishQuest() {
    if (!runId) return;
    try {
      const r = await fetch('/api/mistake-quest/finish', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ runId }),
      });
      if (r.status === 409) {
        setReward('今天的错题闯关奖励已经领过啦，明天再来挑战！');
        return;
      }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json().catch(() => null);
      if (d && typeof d.score === 'number') setFinalScore(d.score);
      setReward(
        d && typeof d.message === 'string' ? d.message : '闯关完成，积分已经记到你的账户上啦！'
      );
    } catch {
      setReward('网络开小差了，积分这次没记上，明天再来挑战吧～');
    }
  }

  async function load() {
    setPhase('loading');
    try {
      const seed = seedFromUrl();
      const r = await fetch('/api/mistake-quest/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(seed === undefined ? {} : { seed }),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = (await r.json()) as {
        runId?: string | null;
        questions?: QuestPublicQuestion[];
        dueTotal?: number;
      };
      setQuestions(Array.isArray(d?.questions) ? d.questions : []);
      setRunId(typeof d?.runId === 'string' ? d.runId : null);
      setDueTotal(Number(d?.dueTotal) || 0);
      setIdx(0);
      setPicked(null);
      setOutcomes({});
      setReveals({});
      setFinished(false);
      setFinalScore(0);
      setReward(null);
      setLastGain(0);
      setPending(false);
      setAnswerError(null);
      answeredRef.current = new Set();
      run.reset();
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  }

  useMountEffect(() => {
    void load();
  });

  const q = questions[idx];
  const reveal = q ? (reveals[q.id] ?? null) : null;
  const isCorrect = q ? outcomes[q.id] === true : false;

  async function pick(option: string) {
    if (!q || picked || pending || !runId) return;
    setPending(true);
    setAnswerError(null);
    try {
      const r = await fetch('/api/mistake-quest/answer', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ runId, index: idx, option }),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = (await r.json()) as {
        correct?: unknown;
        action?: unknown;
        answer?: unknown;
        wrong?: unknown;
      };
      const ok = d.correct === true;
      setPicked(typeof d.action === 'string' ? d.action : option);
      setReveals((prev) => ({
        ...prev,
        [q.id]: {
          answer: typeof d.answer === 'string' ? d.answer : '',
          wrong: typeof d.wrong === 'string' ? d.wrong : null,
        },
      }));
      setOutcomes((prev) => ({ ...prev, [q.id]: ok }));
      if (!answeredRef.current.has(q.id)) {
        answeredRef.current.add(q.id);
        setLastGain(run.answer(ok));
      }
      if (ok) sfxCorrect();
      else sfxWrong();
    } catch {
      setAnswerError('答案没有送到，检查网络后再点一次吧～');
    } finally {
      setPending(false);
    }
  }

  function next() {
    if (!picked) return;
    sfxClick();
    if (idx + 1 >= questions.length) {
      const correctTotal = Object.values(outcomes).filter(Boolean).length;
      run.finish(correctTotal === questions.length ? MISTAKE_QUEST_PERFECT_BONUS : 0);
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
    setLastGain(0);
    setAnswerError(null);
  }

  const correctTotal = Object.values(outcomes).filter(Boolean).length;
  const wrongList = questions
    .filter((x) => outcomes[x.id] === false)
    .map((x) => ({ id: x.id, prompt: x.prompt, answer: reveals[x.id]?.answer ?? '' }));

  return (
    <div className="mx-auto max-w-3xl pb-28 fade-up">
      <div className="mb-4 flex items-center gap-3">
        <Link href="/study/review" className="font-bold text-[#5b4032] hover:underline">
          ‹ 萌可小课堂
        </Link>
      </div>
      <h1 className="page-title mb-2">🎮 错题闯关</h1>
      <p className="mb-6 text-[#6b5040]">
        今天的错题就是这一关的题目：答对前进一关，连对得分更多。
        每一题都会按你的作答，安排下次复习的时间。
      </p>

      {phase === 'loading' && (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-[#6b5040]">
          <span className="moko-loader">
            <span></span>
            <span></span>
            <span></span>
          </span>
          萌可正在给错题排队…
        </div>
      )}

      {phase === 'error' && (
        <FeltCard theme="violet" className="p-10 text-center">
          <div className="mb-3 text-5xl">📡</div>
          <div className="mb-4 text-lg font-black text-[#5b4032]">
            错题本加载失败，请检查网络后重试
          </div>
          <FeltButton variant="mint" onClick={() => void load()}>
            重试 🔄
          </FeltButton>
        </FeltCard>
      )}

      {phase === 'ready' && questions.length === 0 && (
        <FeltCard theme="violet" className="p-10 text-center">
          <div className="mb-3 text-6xl">🎉</div>
          <div className="text-xl font-black text-[#5b4032]">今天没有到期错题，先休息一下吧！</div>
          <p className="mt-2 text-[#6b5040]">去学点新知识，错题本才会长出新的关卡～</p>
          <div className="mt-4">
            <Link href="/study" className="font-bold text-[#5b4032] hover:underline">
              去学习 ›
            </Link>
          </div>
        </FeltCard>
      )}

      {phase === 'ready' && questions.length > 0 && finished && (
        <div className="space-y-4" data-testid="quest-result">
          <FeltCard theme="violet" className="p-6 text-center">
            <div className="mb-2 text-5xl">🏁</div>
            <h2 className="text-2xl font-black text-[#5b4032]">错题闯关完成！</h2>
            <p className="mt-2 font-bold text-[#5b4032]">
              答对 {correctTotal} / {questions.length} 题
            </p>
            <p className="mt-1 text-2xl font-black text-[#b0523a]">本局得分 {finalScore}</p>
            <p className="mt-1 text-sm text-[#6b5040]">{run.summary()}</p>
            {dueTotal > questions.length && (
              <p className="mt-2 text-sm text-[#6b5040]">
                今天还有 {dueTotal - questions.length} 道到期错题，点「再闯一局」继续。
              </p>
            )}
            {reward && (
              <p className="mt-2 text-sm font-bold text-[#5b4032]" data-testid="quest-reward">
                {reward}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <FeltButton variant="mint" onClick={() => void load()}>
                再闯一局 🔁
              </FeltButton>
              <Link
                href="/study/review"
                className="rounded-xl px-3 py-2 font-bold text-[#5b4032] hover:underline"
              >
                回小课堂
              </Link>
              <Link
                href="/study"
                className="rounded-xl px-3 py-2 font-bold text-[#5b4032] hover:underline"
              >
                学习首页
              </Link>
            </div>
          </FeltCard>
          {wrongList.length > 0 && (
            <FeltCard className="p-5">
              <h3 className="mb-2 font-black text-[#5b4032]">📒 这一局要记住的题</h3>
              <ul className="space-y-2">
                {wrongList.map((x) => (
                  <li key={x.id} className="rounded-xl bg-[#fdeee9] px-3 py-2 text-sm">
                    <span className="font-bold text-[#4f3a2c]">{x.prompt}</span>
                    <span className="ml-2 font-bold text-[#2f6b55]">→ {x.answer}</span>
                  </li>
                ))}
              </ul>
            </FeltCard>
          )}
        </div>
      )}

      {phase === 'ready' && questions.length > 0 && !finished && q && (
        <div className="space-y-4">
          <div className="flex gap-1.5" aria-hidden>
            {questions.map((qq, i) => {
              const cls =
                outcomes[qq.id] === true
                  ? 'bg-[#7fbf9e]'
                  : outcomes[qq.id] === false
                    ? 'bg-[#e98a8a]'
                    : i === idx
                      ? 'bg-[#b99ad6]'
                      : 'bg-[#f0e2d3]';
              return <span key={qq.id} className={'h-2 flex-1 rounded-full ' + cls} />;
            })}
          </div>
          <GaHud
            battery={run.battery}
            maxBattery={run.maxBattery}
            score={run.score}
            streak={run.streak}
            extra={'第 ' + (idx + 1) + '/' + questions.length + ' 题'}
          />
          <MokoCoach gameId={MISTAKE_QUEST_GAME_ID} mokoKey="curiousping" />
          <FeltCard className="p-5">
            <div className="mb-3 flex items-center gap-2 text-sm">
              <span aria-hidden>{SUBJECT_EMOJI[q.subject] ?? '📘'}</span>
              <span className="font-bold text-[#5b4032]">{q.subject}</span>
              {q.kind && <span className="text-[#6b5040]">· {q.kind}</span>}
            </div>
            <div className="mb-4 text-xl font-black text-[#4f3a2c]">{q.prompt}</div>
            <div className="grid gap-2 sm:grid-cols-2" data-testid="quest-options">
              {q.options.map((opt) => {
                const isAnswer = reveal !== null && opt === reveal.answer;
                const isPicked = picked === opt;
                let cls =
                  'border-[#e3d6ec] bg-white text-[#5b4032] hover:border-[#b99ad6] hover:bg-[#f3ecfa]';
                if (picked) {
                  if (isAnswer) cls = 'border-emerald-500 bg-[#e9f5ee] text-emerald-900';
                  else if (isPicked) cls = 'border-rose-500 bg-[#fdeee9] text-rose-900';
                  else cls = 'border-[#f0dcc8] bg-[#fdf3e7] text-[#8a7565]';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={picked !== null || pending}
                    onClick={() => pick(opt)}
                    className={
                      'rounded-2xl border-2 px-4 py-3 text-left text-lg font-bold transition ' + cls
                    }
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {answerError && (
              <p className="mt-3 text-sm font-bold text-[#9a4632]" role="alert">
                {answerError}
              </p>
            )}
            {picked && reveal && (
              <div
                className="mt-4 rounded-2xl bg-[#f3ecfa] p-4"
                data-testid="quest-feedback"
                role="status"
              >
                {isCorrect ? (
                  <p className="font-black text-[#2f6b55]">✅ 答对啦！+{lastGain} 分</p>
                ) : (
                  <p className="font-black text-[#9a4632]">
                    ❌ 差一点点～正确答案是「{reveal.answer}」。
                    {reveal.wrong ? `上次你写的是「${reveal.wrong}」。` : ''}
                  </p>
                )}
                <p className="mt-1 text-xs text-[#6b5040]">
                  答对的题会隔几天再见；答错的题明天还会回来找你复习。
                </p>
              </div>
            )}
            <div className="mt-4 flex justify-end">
              {picked && (
                <FeltButton variant="mint" onClick={next}>
                  {idx + 1 >= questions.length ? '看看闯关成绩 🏁' : '下一题 ▶'}
                </FeltButton>
              )}
            </div>
          </FeltCard>
        </div>
      )}
    </div>
  );
}
