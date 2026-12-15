'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ClayButton, ClayCard } from '@/components/design-system';
import GaHud from '@/components/games/GaHud';
import MokoCoach from '@/components/games/MokoCoach';
import { dateStr } from '@/lib/date';
import { seedFromUrl } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import {
  buildQuest,
  questSeed,
  MISTAKE_QUEST_GAME_ID,
  MISTAKE_QUEST_PERFECT_BONUS,
  MISTAKE_QUEST_RUN,
  type QuestMistakeSource,
  type QuestQuestion,
} from '@/lib/mistake-quest';
import { sfxClick, sfxComplete, sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useOfflineStore } from '@/lib/stores';
import { useMountEffect } from '@/lib/use-mount-effect';

const SUBJECT_EMOJI: Record<string, string> = { 语文: '💗', 数学: '🔵', 英语: '💛' };

type Phase = 'loading' | 'error' | 'ready';

/**
 * 🎮 错题闯关（2026-12-16）：把「今天到期的错题」做成一局 GA 闯关。
 *
 * 和 /study/review「萌可小课堂」的区别：小课堂是「先自己讲一遍」的复盘本；
 * 这里是限时闯关视角 —— 一题一关、电量/连击/得分即时反馈（GaHud + MokoCoach），
 * 每个选择都会立刻写回 SM-2 复习计划（/api/mistakes/review），
 * 通关后按当天一次发积分奖励（/api/tasks/game-complete，服务端白名单 gameId）。
 * 选项顺序由「当天种子 + 错题 id」确定性洗牌，刷新不跳位。
 */
export default function MistakeQuestPage() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [questions, setQuestions] = useState<QuestQuestion[]>([]);
  const [dueTotal, setDueTotal] = useState(0);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<number, boolean>>({});
  const [finished, setFinished] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [reward, setReward] = useState<string | null>(null);
  const [lastGain, setLastGain] = useState(0);

  const run = useGaRun({
    gameId: MISTAKE_QUEST_GAME_ID,
    ...MISTAKE_QUEST_RUN,
    onFinish: (score) => {
      setFinalScore(score);
      setFinished(true);
      sfxComplete();
      void claimQuestReward(score);
    },
  });

  async function claimQuestReward(score: number) {
    try {
      const r = await fetch('/api/tasks/game-complete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ gameId: MISTAKE_QUEST_GAME_ID, score }),
      });
      if (r.status === 409) {
        setReward('今天的错题闯关奖励已经领过啦，明天再来挑战！');
        return;
      }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json().catch(() => null);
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
      const r = await fetch('/api/mistakes');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = (await r.json()) as { due?: QuestMistakeSource[] };
      const due = Array.isArray(d?.due) ? d.due : [];
      const seed = seedFromUrl() ?? questSeed(dateStr());
      setQuestions(buildQuest(due, seed));
      setDueTotal(due.length);
      setIdx(0);
      setPicked(null);
      setOutcomes({});
      setFinished(false);
      setFinalScore(0);
      setReward(null);
      setLastGain(0);
      run.reset();
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  }

  useMountEffect(() => {
    void load();
  });

  async function recordReview(id: number, correct: boolean) {
    const errorType = correct ? undefined : 'concept';
    try {
      const r = await fetch('/api/mistakes/review', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, correct, errorType }),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
    } catch {
      // 网络错误：入离线队列，联网后由 OfflineSync 重放（与 /study/review 同一套）
      useOfflineStore
        .getState()
        .addAction({ type: 'mistake-review', payload: { id, correct, errorType } });
    }
  }

  const q = questions[idx];

  function pick(option: string) {
    if (!q || picked) return;
    const ok = option === q.answer;
    setPicked(option);
    setOutcomes((prev) => ({ ...prev, [q.id]: ok }));
    setLastGain(run.answer(ok));
    if (ok) sfxCorrect();
    else sfxWrong();
    void recordReview(q.id, ok);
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
  }

  const correctTotal = Object.values(outcomes).filter(Boolean).length;
  const wrongList = questions.filter((x) => outcomes[x.id] === false);

  return (
    <div className="mx-auto max-w-3xl pb-28 fade-up">
      <div className="mb-4 flex items-center gap-3">
        <Link href="/study/review" className="font-bold text-violet-900 hover:underline">
          ‹ 萌可小课堂
        </Link>
      </div>
      <h1 className="page-title mb-2">🎮 错题闯关</h1>
      <p className="mb-6 text-gray-600">
        今天的错题就是这一关的题目：答对前进一关，连对得分更多。
        每一题都会按你的作答，安排下次复习的时间。
      </p>

      {phase === 'loading' && (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-gray-500">
          <span className="moko-loader">
            <span></span>
            <span></span>
            <span></span>
          </span>
          萌可正在给错题排队…
        </div>
      )}

      {phase === 'error' && (
        <ClayCard theme="violet" className="p-10 text-center">
          <div className="mb-3 text-5xl">📡</div>
          <div className="mb-4 text-lg font-black text-violet-900">
            错题本加载失败，请检查网络后重试
          </div>
          <ClayButton variant="mint" onClick={() => void load()}>
            重试 🔄
          </ClayButton>
        </ClayCard>
      )}

      {phase === 'ready' && questions.length === 0 && (
        <ClayCard theme="violet" className="p-10 text-center">
          <div className="mb-3 text-6xl">🎉</div>
          <div className="text-xl font-black text-violet-900">今天没有到期错题，先休息一下吧！</div>
          <p className="mt-2 text-gray-500">去学点新知识，错题本才会长出新的关卡～</p>
          <div className="mt-4">
            <Link href="/study" className="font-bold text-violet-900 hover:underline">
              去学习 ›
            </Link>
          </div>
        </ClayCard>
      )}

      {phase === 'ready' && questions.length > 0 && finished && (
        <div className="space-y-4" data-testid="quest-result">
          <ClayCard theme="violet" className="p-6 text-center">
            <div className="mb-2 text-5xl">🏁</div>
            <h2 className="text-2xl font-black text-violet-900">错题闯关完成！</h2>
            <p className="mt-2 font-bold text-gray-700">
              答对 {correctTotal} / {questions.length} 题
            </p>
            <p className="mt-1 text-2xl font-black text-rose-600">本局得分 {finalScore}</p>
            <p className="mt-1 text-sm text-gray-500">{run.summary()}</p>
            {dueTotal > questions.length && (
              <p className="mt-2 text-sm text-gray-500">
                今天还有 {dueTotal - questions.length} 道到期错题，点「再闯一局」继续。
              </p>
            )}
            {reward && (
              <p className="mt-2 text-sm font-bold text-violet-900" data-testid="quest-reward">
                {reward}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <ClayButton variant="mint" onClick={() => void load()}>
                再闯一局 🔁
              </ClayButton>
              <Link
                href="/study/review"
                className="rounded-xl px-3 py-2 font-bold text-violet-900 hover:underline"
              >
                回小课堂
              </Link>
              <Link
                href="/study"
                className="rounded-xl px-3 py-2 font-bold text-violet-900 hover:underline"
              >
                学习首页
              </Link>
            </div>
          </ClayCard>
          {wrongList.length > 0 && (
            <ClayCard className="p-5">
              <h3 className="mb-2 font-black text-violet-900">📒 这一局要记住的题</h3>
              <ul className="space-y-2">
                {wrongList.map((x) => (
                  <li key={x.id} className="rounded-xl bg-rose-50 px-3 py-2 text-sm">
                    <span className="font-bold text-gray-800">{x.prompt}</span>
                    <span className="ml-2 font-bold text-emerald-700">→ {x.answer}</span>
                  </li>
                ))}
              </ul>
            </ClayCard>
          )}
        </div>
      )}

      {phase === 'ready' && questions.length > 0 && !finished && q && (
        <div className="space-y-4">
          <div className="flex gap-1.5" aria-hidden>
            {questions.map((qq, i) => {
              const cls =
                outcomes[qq.id] === true
                  ? 'bg-emerald-400'
                  : outcomes[qq.id] === false
                    ? 'bg-rose-400'
                    : i === idx
                      ? 'bg-violet-400'
                      : 'bg-gray-200';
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
          <ClayCard className="p-5">
            <div className="mb-3 flex items-center gap-2 text-sm">
              <span aria-hidden>{SUBJECT_EMOJI[q.subject] ?? '📘'}</span>
              <span className="font-bold text-violet-900">{q.subject}</span>
              {q.kind && <span className="text-gray-500">· {q.kind}</span>}
            </div>
            <div className="mb-4 text-xl font-black text-gray-800">{q.prompt}</div>
            <div className="grid gap-2 sm:grid-cols-2" data-testid="quest-options">
              {q.options.map((opt) => {
                const isAnswer = opt === q.answer;
                const isPicked = picked === opt;
                let cls =
                  'border-violet-200 bg-white text-violet-900 hover:border-violet-400 hover:bg-violet-50';
                if (picked) {
                  if (isAnswer) cls = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                  else if (isPicked) cls = 'border-rose-500 bg-rose-50 text-rose-900';
                  else cls = 'border-gray-200 bg-gray-50 text-gray-400';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={picked !== null}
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
            {picked && (
              <div
                className="mt-4 rounded-2xl bg-violet-50 p-4"
                data-testid="quest-feedback"
                role="status"
              >
                {picked === q.answer ? (
                  <p className="font-black text-emerald-700">✅ 答对啦！+{lastGain} 分</p>
                ) : (
                  <p className="font-black text-rose-700">
                    ❌ 差一点点～正确答案是「{q.answer}」。
                    {q.wrong ? `上次你写的是「${q.wrong}」。` : ''}
                  </p>
                )}
                <p className="mt-1 text-xs text-gray-500">
                  答对的题会隔几天再见；答错的题明天还会回来找你复习。
                </p>
              </div>
            )}
            <div className="mt-4 flex justify-end">
              {picked && (
                <ClayButton variant="mint" onClick={next}>
                  {idx + 1 >= questions.length ? '看看闯关成绩 🏁' : '下一题 ▶'}
                </ClayButton>
              )}
            </div>
          </ClayCard>
        </div>
      )}
    </div>
  );
}
