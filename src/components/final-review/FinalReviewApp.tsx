'use client';

import { useSyncExternalStore, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { FeltCard, FeltButton } from '@/components/design-system';
import { sfxClick, sfxCorrect, sfxWrong, sfxComplete } from '@/lib/sfx';
import { seedFromUrl } from '@/lib/ga-engine';
import { dateStr } from '@/lib/date';
import {
  FINAL_REVIEW_SUBJECT_META,
  judgeQuestion,
  levelsBySubject,
  runSeed,
  startRun,
  summarizeRun,
  type FinalReviewDifficulty,
  type FinalReviewLevel,
  type FinalReviewRun,
  type FinalReviewSubject,
  type RunSummary,
} from '@/lib/final-review';
import {
  bestStars,
  clearedCount,
  getProgressServerSnapshot,
  getProgressSnapshot,
  recentForLevel,
  recordRun,
  subscribeProgress,
} from '@/lib/final-review/progress';
import { QuestionVisual } from './QuestionVisual';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function hasAdvanced(level: FinalReviewLevel): level is FinalReviewLevel & {
  advancedQuestions: NonNullable<FinalReviewLevel['advancedQuestions']>;
} {
  return (level.advancedQuestions?.length ?? 0) > 0;
}

function difficultyLabel(difficulty: FinalReviewDifficulty): string {
  return difficulty === 'advanced' ? '🔥 提升' : '🌱 基础';
}

interface Stage {
  level: FinalReviewLevel;
  run: FinalReviewRun;
}

function Stars({ count, size = 'text-lg' }: { count: number; size?: string }) {
  return (
    <span className={`inline-flex tracking-widest ${size}`} aria-label={`${count} 颗星`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < count ? 'text-[#f2a66a]' : 'text-[#e7d2bd]'}>
          {i < count ? '★' : '☆'}
        </span>
      ))}
    </span>
  );
}

/**
 * 期末冲刺（GA 改造）：选择学科 → 选一关 → 一题一反馈 → 结算复盘 + 最近五次成绩。
 *
 * 规则在 lib/final-review（纯函数，?seed= 可复现同一局选项顺序），
 * 本组件只负责把状态画出来；进度用 useSyncExternalStore 顶掉 effect 里 setState。
 */
export default function FinalReviewApp() {
  const progress = useSyncExternalStore(
    subscribeProgress,
    getProgressSnapshot,
    getProgressServerSnapshot
  );
  const [subject, setSubject] = useState<FinalReviewSubject>('math');
  const [stage, setStage] = useState<Stage | null>(null);
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [attempts, setAttempts] = useState<Record<string, number>>({});

  const levels = levelsBySubject(subject);

  function startLevel(level: FinalReviewLevel, difficulty: FinalReviewDifficulty = 'basic') {
    if (difficulty === 'advanced' && !hasAdvanced(level)) return;
    const attemptKey = level.id + ':' + difficulty;
    const nextAttempt = (attempts[attemptKey] ?? 0) + 1;
    setAttempts((prev) => ({ ...prev, [attemptKey]: nextAttempt }));
    const seed = seedFromUrl() ?? runSeed(level.id, nextAttempt, difficulty);
    setStage({ level, run: startRun(level, seed, difficulty) });
    setIndex(0);
    setPicks([]);
    setSummary(null);
    sfxClick();
  }

  function backToMap() {
    setStage(null);
    setSummary(null);
    setPicks([]);
    setIndex(0);
  }

  function answer(option: number) {
    if (!stage || picks.length > index) return;
    const q = stage.run.questions[index];
    setPicks((prev) => (prev.length > index ? prev : [...prev, option]));
    if (judgeQuestion(q, option)) sfxCorrect();
    else sfxWrong();
  }

  function next() {
    if (!stage) return;
    if (index + 1 < stage.run.questions.length) {
      setIndex(index + 1);
      sfxClick();
      return;
    }
    const result = summarizeRun(stage.run, picks);
    setSummary(result);
    recordRun({
      date: dateStr(),
      levelId: stage.level.id,
      difficulty: result.difficulty,
      correct: result.correct,
      total: result.total,
      stars: result.stars,
    });
    if (result.stars >= 1) sfxComplete();
    else sfxWrong();
  }

  // ---------------------------------------------------------------- 结算视图
  if (stage && summary) {
    const difficulty = summary.difficulty;
    const recent = recentForLevel(progress, stage.level.id, difficulty, 5);
    const sameSubject = levelsBySubject(stage.level.subject);
    const at = sameSubject.findIndex((l) => l.id === stage.level.id);
    const candidate = at >= 0 ? sameSubject[at + 1] : undefined;
    const nextLevel =
      difficulty === 'advanced'
        ? candidate && hasAdvanced(candidate)
          ? candidate
          : undefined
        : candidate;
    const message =
      summary.stars === 3
        ? '全部答对，期末稳啦！'
        : summary.stars === 2
          ? '很接近满分，看看错题就更稳了。'
          : summary.stars === 1
            ? '过关啦！再把错题订正一遍会更好。'
            : '别灰心，读读解析，再练一次一定进步！';
    return (
      <div data-testid="final-review-result">
        <PageHeader title="本局成绩 🏁" subtitle={stage.level.title} />
        <FeltCard tone="cream" className="mb-4 p-5 text-center">
          <p
            data-testid="result-difficulty"
            data-difficulty={difficulty}
            className={`mx-auto mb-2 inline-block rounded-full px-3 py-0.5 text-xs font-black ${
              difficulty === 'advanced'
                ? 'bg-[#ffe3c8] text-[#9a4a12]'
                : 'bg-[#d9f0e2] text-[#225c48]'
            }`}
          >
            {difficultyLabel(difficulty)}
          </p>
          <div className="mb-2 text-5xl" aria-hidden>
            {summary.stars === 3
              ? '🏆'
              : summary.stars === 2
                ? '🎉'
                : summary.stars === 1
                  ? '👍'
                  : '🌱'}
          </div>
          <div data-testid="result-stars">
            <Stars count={summary.stars} size="text-4xl" />
          </div>
          <p data-testid="result-score" className="mt-2 text-lg font-black text-[#4f3a2c]">
            答对 {summary.correct} / {summary.total} 题
          </p>
          <p className="mt-1 text-sm font-bold text-[#6b5040]">{message}</p>
          {recent.length > 0 && (
            <div className="mt-4" data-testid="recent-results">
              <p className="mb-1.5 text-xs font-black tracking-wide text-[#8a6a52]">最近五次成绩</p>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {recent.map((r, i) => (
                  <span
                    key={i}
                    className="rounded-full bg-white/85 px-2.5 py-1 text-xs font-bold text-[#5b4032] ring-1 ring-[#ecd6c1]"
                  >
                    {r.correct}/{r.total} ·{' '}
                    {[0, 1, 2].map((i) => (i < r.stars ? '★' : '☆')).join('')}
                  </span>
                ))}
              </div>
            </div>
          )}
        </FeltCard>

        <div className="mb-4 flex flex-wrap gap-2">
          <FeltButton
            data-testid="retry-level"
            variant="brand"
            onClick={() => startLevel(stage.level, difficulty)}
          >
            🔁 再练一次
          </FeltButton>
          {nextLevel && (
            <FeltButton
              data-testid="next-level"
              variant="mint"
              onClick={() => startLevel(nextLevel, difficulty)}
            >
              ▶ 下一关：{nextLevel.title}
            </FeltButton>
          )}
          <FeltButton data-testid="back-to-map" variant="outline" onClick={backToMap}>
            🗺️ 返回地图
          </FeltButton>
        </div>

        {summary.wrong.length === 0 ? (
          <FeltCard
            tone="mint"
            className="p-4 text-center font-bold text-[#225c48]"
            data-testid="result-perfect"
          >
            🌟 全部答对，没有错题需要订正！
          </FeltCard>
        ) : (
          <div data-testid="wrong-review">
            <h2 className="mb-2 text-base font-black text-[#4f3a2c]">
              📒 错题小本本（{summary.wrong.length} 题）
            </h2>
            <ul className="flex flex-col gap-2.5">
              {summary.wrong.map((w) => (
                <li key={w.question.id}>
                  <FeltCard tone="sand" className="p-4 text-left">
                    <p className="text-base font-black leading-relaxed text-[#4f3a2c]">
                      {w.question.prompt}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold">
                      <span className="text-[#9a5a28]">
                        你的选择：{w.picked >= 0 ? w.question.options[w.picked] : '没有作答'}
                      </span>
                      <span className="text-[#225c48]">
                        正确答案：{w.question.options[w.question.answer]}
                      </span>
                    </div>
                    <p className="mt-1.5 rounded-xl bg-white/70 px-3 py-2 text-sm leading-relaxed text-[#5b4032]">
                      💡 {w.question.explain}
                    </p>
                  </FeltCard>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------- 答题视图
  if (stage) {
    const total = stage.run.questions.length;
    const q = stage.run.questions[index];
    const picked = picks[index];
    const answered = picked !== undefined;
    const isCorrect = answered && judgeQuestion(q, picked);
    const isLast = index + 1 >= total;
    const difficulty = stage.run.difficulty ?? 'basic';
    return (
      <div data-testid="final-review-quiz">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <FeltButton variant="ghost" size="sm" onClick={backToMap} data-testid="quiz-back">
            ← 返回地图
          </FeltButton>
          <div className="text-base font-black text-[#4f3a2c]">
            {stage.level.emoji} {stage.level.title}
            <span
              data-testid="quiz-difficulty"
              data-difficulty={difficulty}
              className={`ml-2 inline-block rounded-full px-2.5 py-0.5 align-middle text-xs font-black ${
                difficulty === 'advanced'
                  ? 'bg-[#ffe3c8] text-[#9a4a12]'
                  : 'bg-[#d9f0e2] text-[#225c48]'
              }`}
            >
              {difficultyLabel(difficulty)}
            </span>
          </div>
        </div>
        <FeltCard tone="cream" className="mb-3 p-3">
          <div className="mb-1.5 flex items-center justify-between text-sm font-black text-[#6b5040]">
            <span data-testid="quiz-progress-text">
              第 {index + 1} / {total} 题
            </span>
            <span className="text-xs font-bold text-[#8a6a52]">{stage.level.tag}</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f0e2d3]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#a9d8bf] to-[#7fbf9e] transition-all duration-300"
              style={{ width: `${((index + 1) / total) * 100}%` }}
            />
          </div>
        </FeltCard>
        <FeltCard tone="cream" className="p-4 md:p-5" data-testid="quiz-card">
          <h2 className="mb-3 text-lg font-black leading-relaxed text-[#4f3a2c] md:text-xl">
            {q.prompt}
          </h2>
          <QuestionVisual visual={q.visual} />
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="group" aria-label="选项">
            {q.options.map((opt, i) => {
              const show = answered && (i === q.answer || i === picked);
              const cls =
                answered && i === q.answer
                  ? 'bg-[#d9f0e2] text-[#225c48] ring-[#7fbf9e] shadow-[0_3px_0_#9ed1bb]'
                  : answered && i === picked
                    ? 'bg-[#ffe3a7] text-[#7a4a00] ring-[#e8b86a] shadow-[0_3px_0_#e8c48a]'
                    : answered
                      ? 'bg-white/60 text-[#8a6a52] ring-[#f0e2d3] opacity-80'
                      : 'bg-white text-[#4f3a2c] ring-[#ecd6c1] shadow-[0_3px_0_#ecd6c1] hover:ring-[#f2a66a] active:translate-y-0.5';
              return (
                <button
                  key={i}
                  type="button"
                  data-testid={`option-${i}`}
                  data-state={show ? (i === q.answer ? 'correct' : 'wrong') : 'idle'}
                  disabled={answered}
                  aria-pressed={answered && i === picked}
                  onClick={() => answer(i)}
                  className={`flex min-h-[3.25rem] items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-lg font-black ring-2 transition ${cls}`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/70 text-sm font-black text-[#6b5040]">
                    {OPTION_LETTERS[i]}
                  </span>
                  <span className="min-w-0 break-words">{opt}</span>
                </button>
              );
            })}
          </div>
          {answered && (
            <div
              className={`mt-4 rounded-2xl px-4 py-3 ring-1 ${isCorrect ? 'bg-[#d9f0e2] text-[#225c48] ring-[#9ed1bb]' : 'bg-[#fff7e6] text-[#7a4a00] ring-[#e8c48a]'}`}
              role="status"
              data-testid="answer-feedback"
            >
              <p className="text-base font-black">
                {isCorrect ? '🎉 答对啦！' : '💪 再想一想～'}
                {!isCorrect && <span className="font-bold">正确答案：{q.options[q.answer]}</span>}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[#5b4032]">💡 {q.explain}</p>
            </div>
          )}
          {answered && (
            <div className="mt-4">
              <FeltButton
                data-testid="next-question"
                variant="brand"
                size="lg"
                fullWidth
                onClick={next}
              >
                {isLast ? '看成绩 🏁' : '下一题 →'}
              </FeltButton>
            </div>
          )}
        </FeltCard>
      </div>
    );
  }

  // ---------------------------------------------------------------- 地图视图
  const levelIds = levels.map((l) => l.id);
  const cleared = clearedCount(progress, levelIds, 'basic');
  const advancedLevels = levels.filter((l) => hasAdvanced(l));
  const clearedAdvanced = clearedCount(
    progress,
    advancedLevels.map((l) => l.id),
    'advanced'
  );
  const totalStars = levels.reduce(
    (n, l) => n + bestStars(progress, l.id, 'basic') + bestStars(progress, l.id, 'advanced'),
    0
  );
  const maxStars = levels.reduce((n, l) => n + (hasAdvanced(l) ? 6 : 3), 0);
  return (
    <div data-testid="final-review-map">
      <PageHeader
        title="期末冲刺 📝"
        subtitle="一年级上册 · 数学十大专项 + 两套模拟卷，语文八大专项 + 一套模拟卷 · 每关分「基础 / 提升」两档"
      />
      <div className="mb-3 flex gap-2" role="tablist" aria-label="选择学科">
        {(['math', 'chinese'] as FinalReviewSubject[]).map((s) => {
          const meta = FINAL_REVIEW_SUBJECT_META[s];
          const active = subject === s;
          return (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`final-review-tab-${s}`}
              onClick={() => {
                setSubject(s);
                sfxClick();
              }}
              className={`min-h-[2.75rem] flex-1 rounded-2xl px-4 py-2 text-base font-black transition ${
                active
                  ? 'bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] text-[#4a2c1c] shadow-[0_3px_0_#c97c48]'
                  : 'bg-white/80 text-[#6b5040] ring-1 ring-[#ecd6c1]'
              }`}
            >
              {meta.emoji} {meta.label}
            </button>
          );
        })}
      </div>
      <FeltCard
        tone="cream"
        className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4"
      >
        <div className="text-sm font-black text-[#4f3a2c]">
          🌱 基础过关{' '}
          <span data-testid="final-review-cleared" className="text-[#2f6b55]">
            {cleared}
          </span>{' '}
          / {levels.length} 关
        </div>
        <div className="text-sm font-black text-[#4f3a2c]">
          🔥 提升过关{' '}
          <span data-testid="final-review-cleared-advanced" className="text-[#bf5f3a]">
            {clearedAdvanced}
          </span>{' '}
          / {advancedLevels.length} 关
        </div>
        <div className="text-sm font-black text-[#4f3a2c]">
          已得星星{' '}
          <span data-testid="final-review-stars" className="text-[#bf5f3a]">
            {totalStars}
          </span>{' '}
          / {maxStars} 颗
        </div>
      </FeltCard>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {levels.map((level) => {
          const basicStars = bestStars(progress, level.id, 'basic');
          const advStars = bestStars(progress, level.id, 'advanced');
          const tone = level.subject === 'math' ? 'felt-sky' : 'felt-rose';
          const advancedCount = level.advancedQuestions?.length ?? 0;
          return (
            <div
              key={level.id}
              data-testid={`final-review-level-card-${level.id}`}
              className={`felt-card felt-stitched ${tone} rounded-[1.5rem] p-4 text-[#4f3a2c]`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/75 text-2xl"
                    aria-hidden
                  >
                    {level.emoji}
                  </span>
                  <span className="text-base font-black leading-tight">{level.title}</span>
                </div>
                <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-black text-[#7a4a2a]">
                  {level.kind === 'paper' ? '模拟卷' : '专项'}
                </span>
              </div>
              <p className="mt-2 text-xs font-bold leading-relaxed text-[#6b5040]">{level.tag}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid={`final-review-level-${level.id}`}
                  data-difficulty="basic"
                  data-stars={basicStars}
                  onClick={() => startLevel(level, 'basic')}
                  className="flex flex-col items-start gap-1.5 rounded-2xl bg-white/85 p-3 text-left ring-1 ring-[#ecd6c1] transition hover:-translate-y-0.5 hover:ring-[#7fbf9e] active:translate-y-0.5"
                >
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#d9f0e2] px-2 py-0.5 text-[11px] font-black text-[#225c48]">
                    🌱 基础
                  </span>
                  <Stars count={basicStars} size="text-base" />
                  <span className="text-[11px] font-bold leading-snug text-[#6b5040]">
                    {level.questions.length} 题 · {basicStars >= 1 ? '已过关' : '去挑战 →'}
                  </span>
                </button>
                {advancedCount > 0 && (
                  <button
                    type="button"
                    data-testid={`final-review-level-${level.id}-advanced`}
                    data-difficulty="advanced"
                    data-stars={advStars}
                    onClick={() => startLevel(level, 'advanced')}
                    className="flex flex-col items-start gap-1.5 rounded-2xl bg-[#fff7ec] p-3 text-left ring-1 ring-[#f2c9a0] transition hover:-translate-y-0.5 hover:ring-[#ee8f6b] active:translate-y-0.5"
                  >
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#ffe3c8] px-2 py-0.5 text-[11px] font-black text-[#9a4a12]">
                      🔥 提升
                    </span>
                    <Stars count={advStars} size="text-base" />
                    <span className="text-[11px] font-bold leading-snug text-[#6b5040]">
                      {advancedCount} 题 · {advStars >= 1 ? '已过关' : '去挑战 →'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-center text-xs leading-relaxed text-[#8a6a52]">
        题目依据人教版 / 部编版一年级上册教材与期末常见题型自编；数学模拟卷 B
        的计算题参考了中山卷公开首页片段，整卷并非原卷。
        「基础」练熟课本上的每个专项，「提升」练两步思考、逆向题和易错辨析。
      </p>
    </div>
  );
}
