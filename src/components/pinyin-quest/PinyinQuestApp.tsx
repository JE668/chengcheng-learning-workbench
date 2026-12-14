'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import { ClayCard } from '@/components/design-system';
import EarStage from './EarStage';
import SpellStage from './SpellStage';
import SentenceStage from './SentenceStage';
import BossStage from './BossStage';
import MockExam from './MockExam';
import { PAPERS, getPaper, type PairRound, type Paper } from '@/lib/pinyin-quest/data';
import { dailySeed, scoreStage, type StageScore } from '@/lib/pinyin-quest/rules';
import {
  getProgressServerSnapshot,
  getProgressSnapshot,
  paperDoneOn,
  planIndexFor,
  practiceStreak,
  recentForPaper,
  recordMistake,
  recordRun,
  resetProgress,
  subscribeProgress,
  todayPlan,
  weakPairs,
  weekPlan,
  weekPracticeDays,
  type RunMode,
} from '@/lib/pinyin-quest/storage';

type StageKind = 'paper' | 'mock' | 'ear' | 'spell' | 'sentence' | 'boss' | 'pair';

interface StageState {
  kind: StageKind;
  paper: Paper;
  /** kind === 'pair' 时只练这一组对立对 */
  pair?: PairRound;
}

export default function PinyinQuestApp({ today }: { today: string }) {
  const progress = useSyncExternalStore(
    subscribeProgress,
    getProgressSnapshot,
    getProgressServerSnapshot
  );
  const [stage, setStage] = useState<StageState | null>(null);
  const [result, setResult] = useState<{ score: StageScore; paper: Paper; kind: StageKind } | null>(
    null
  );
  const [confirmReset, setConfirmReset] = useState(false);

  const plan = useMemo(() => todayPlan(new Date(today + 'T00:00:00')), [today]);
  const planDayIndex = planIndexFor(new Date(today + 'T00:00:00'));
  const streak = practiceStreak(progress, new Date(today + 'T00:00:00'));
  const weekDays = weekPracticeDays(progress, new Date(today + 'T00:00:00'));
  const weak = weakPairs(progress, 4);
  const planPaper = getPaper(plan.paperId);
  const seedFor = (kind: string, paperId: string) => dailySeed(today, kind + ':' + paperId);

  function start(next: StageState) {
    setResult(null);
    setStage(next);
  }

  function finish(kind: StageKind, paper: Paper, score: StageScore) {
    const mode = kind === 'pair' ? 'ear' : (kind as RunMode);
    recordRun({
      date: today,
      paperId: paper.id,
      mode,
      score: score.score,
      stars: score.stars,
      correct: score.correct,
      total: score.total,
    });
    for (const mistake of score.mistakes) {
      recordMistake({ ...mistake, date: today });
    }
    setResult({ score, paper, kind });
  }

  if (stage) {
    const seed = seedFor(stage.kind, stage.paper.id);
    return (
      <div className="pb-8">
        {stage.kind === 'ear' && (
          <EarStage
            paper={stage.paper}
            seed={seed}
            onDone={(report) => finish('ear', stage.paper, scoreStage(report, 40))}
            onExit={() => setStage(null)}
          />
        )}
        {stage.kind === 'pair' && stage.pair && (
          <EarStage
            paper={{ ...stage.paper, initials: [stage.pair], finals: [] }}
            seed={seed}
            onDone={(report) => finish('pair', stage.paper, scoreStage(report, 40))}
            onExit={() => setStage(null)}
          />
        )}
        {stage.kind === 'spell' && (
          <SpellStage
            paper={stage.paper}
            seed={seed}
            onDone={(report) => finish('spell', stage.paper, scoreStage(report, 40))}
            onExit={() => setStage(null)}
          />
        )}
        {stage.kind === 'sentence' && (
          <SentenceStage
            paper={stage.paper}
            onDone={(report) => finish('sentence', stage.paper, scoreStage(report, 20))}
            onExit={() => setStage(null)}
          />
        )}
        {stage.kind === 'boss' && (
          <BossStage
            seed={seed}
            onDone={(report) => finish('boss', stage.paper, scoreStage(report, 100))}
            onExit={() => setStage(null)}
          />
        )}
        {(stage.kind === 'paper' || stage.kind === 'mock') && (
          <MockExam
            paper={stage.paper}
            seed={seed}
            onDone={(score) => finish(stage.kind, stage.paper, score)}
            onExit={() => setStage(null)}
          />
        )}
      </div>
    );
  }

  if (result) {
    const recent = recentForPaper(progress, result.paper.id);
    return (
      <div className="mx-auto max-w-2xl pb-8">
        <ClayCard theme="gradient-gold-yellow" className="p-6 text-center">
          <p className="text-sm font-bold text-amber-900">
            {result.paper.title} · {result.kind === 'mock' ? '全真模拟' : '本关成绩'}
          </p>
          <p className="my-2 text-6xl font-black text-amber-950">{result.score.score}</p>
          <p className="text-3xl">
            {'⭐'.repeat(result.score.stars)}
            <span className="text-amber-200">{'⭐'.repeat(3 - result.score.stars)}</span>
          </p>
          <p className="mt-2 text-sm font-bold text-amber-800">
            答对 {result.score.correct}/{result.score.total} 题
          </p>
          {recent.length > 0 && (
            <p className="mt-1 text-xs text-amber-700">最近五次：{recent.join(' → ')}</p>
          )}
        </ClayCard>

        {weak.length > 0 && (
          <ClayCard theme="violet" surface className="mt-4 p-5">
            <p className="mb-2 text-sm font-black text-violet-800">这几组最容易听混，练一遍再走</p>
            <ul className="space-y-2">
              {weak.map((m) => (
                <li
                  key={m.pair + m.shown}
                  className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm"
                >
                  <span className="font-bold text-slate-700">
                    {m.pair.replace('-', ' — ')}　把 {m.answer} 听成 {m.shown}
                  </span>
                  <span className="text-xs text-rose-600">错 {m.count} 次</span>
                </li>
              ))}
            </ul>
          </ClayCard>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => start({ kind: result.kind, paper: result.paper })}
            className="rounded-2xl bg-rose-600 py-3 text-base font-black text-white shadow"
          >
            再练一遍
          </button>
          <button
            type="button"
            onClick={() => {
              setResult(null);
              setStage(null);
            }}
            className="rounded-2xl bg-white py-3 text-base font-black text-violet-700 shadow"
          >
            回地图
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl pb-8">
      <ClayCard theme="gradient-pink-violet" className="p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-white md:text-3xl">拼音闯关 · 一周集训</h1>
            <p className="mt-1 text-sm font-bold text-white/85">
              五份练习卷 15 关 · 下周拼音闯关比赛
            </p>
          </div>
          <div className="rounded-2xl bg-white/20 px-3 py-2 text-center text-white">
            <p className="text-2xl font-black">{streak}</p>
            <p className="text-[11px] font-bold">连续天数</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {weekPlan().map((day, i) => {
            const done = weekDays.includes(dateOfWeek(today, i));
            const isToday = i === planDayIndex;
            return (
              <div
                key={day.label}
                className={[
                  'rounded-xl py-2 text-center text-[11px] font-bold',
                  isToday ? 'bg-white text-violet-700' : 'bg-white/15 text-white/90',
                ].join(' ')}
              >
                <p>{day.label}</p>
                <p className="text-base">{done ? '✅' : day.kind === 'mock' ? '🏁' : '·'}</p>
              </div>
            );
          })}
        </div>
      </ClayCard>

      <ClayCard theme="violet" surface className="mt-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-black text-violet-500">今天的任务 · {plan.label}</p>
            <p className="mt-0.5 text-lg font-black text-violet-900">{plan.focus}</p>
            <p className="text-xs font-bold text-gray-500">
              {planPaper.title} · 约 {plan.minutes} 分钟 ·{' '}
              {paperDoneOn(progress, planPaper.id, today) ? '今天已练过' : '还没开始'}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              start({
                kind: plan.kind === 'mock' ? 'mock' : 'paper',
                paper: planPaper,
              })
            }
            className="shrink-0 rounded-2xl bg-violet-600 px-5 py-3 text-base font-black text-white shadow"
          >
            {plan.kind === 'mock' ? '开始模拟' : '开始练习'}
          </button>
        </div>
      </ClayCard>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <DrillButton
          label="👂 听辨"
          hint="声韵母双胞胎"
          onClick={() => start({ kind: 'ear', paper: PAPERS[0] })}
        />
        <DrillButton
          label="🧩 拼词"
          hint="声母+韵母+声调"
          onClick={() => start({ kind: 'spell', paper: PAPERS[0] })}
        />
        <DrillButton
          label="🎤 读句子"
          hint="跟读自动判分"
          onClick={() => start({ kind: 'sentence', paper: PAPERS[0] })}
        />
        <DrillButton
          label="🔥 擂台"
          hint="60 秒四选一"
          onClick={() => start({ kind: 'boss', paper: PAPERS[0] })}
        />
      </div>

      <ClayCard theme="cyan" surface className="mt-4 p-5">
        <p className="mb-2 text-sm font-black text-cyan-900">五份练习卷</p>
        <ul className="space-y-2">
          {PAPERS.map((paper) => {
            const recent = recentForPaper(progress, paper.id, 5);
            const done = paperDoneOn(progress, paper.id, today);
            return (
              <li
                key={paper.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-800">
                    {paper.title} {done && <span className="text-emerald-600">✓</span>}
                  </p>
                  <p className="truncate text-xs text-gray-500">
                    {paper.words.map((w) => w.han).join(' · ')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs font-bold text-violet-600">
                    {recent.length ? recent[recent.length - 1] + ' 分' : '未练'}
                  </span>
                  <button
                    type="button"
                    onClick={() => start({ kind: 'paper', paper })}
                    className="rounded-xl bg-cyan-600 px-3 py-2 text-xs font-black text-white shadow"
                  >
                    练
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </ClayCard>

      {weak.length > 0 && (
        <ClayCard theme="gold" surface className="mt-4 p-5">
          <p className="mb-2 text-sm font-black text-amber-900">错音榜 · 这几组要单独练</p>
          <ul className="space-y-2">
            {weak.map((m) => {
              const pair = findPair(m.pair);
              return (
                <li
                  key={m.pair + m.shown}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2"
                >
                  <span className="text-sm font-bold text-slate-700">
                    {m.pair.replace('-', ' — ')}　{m.answer} 听成 {m.shown}
                    <span className="ml-1 text-xs text-rose-600">×{m.count}</span>
                  </span>
                  <button
                    type="button"
                    disabled={!pair}
                    onClick={() => pair && start({ kind: 'pair', paper: PAPERS[0], pair })}
                    className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-black text-white shadow disabled:opacity-50"
                  >
                    练这组
                  </button>
                </li>
              );
            })}
          </ul>
        </ClayCard>
      )}

      <div className="mt-6 text-center">
        {confirmReset ? (
          <div className="flex items-center justify-center gap-2 text-xs">
            <span className="text-gray-600">清空本机所有练习记录？</span>
            <button
              type="button"
              onClick={() => {
                resetProgress();
                setConfirmReset(false);
              }}
              className="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white"
            >
              确定清空
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg bg-gray-200 px-3 py-1.5 font-bold text-gray-700"
            >
              取消
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="text-xs font-bold text-gray-400 hover:text-gray-600"
          >
            清空练习记录
          </button>
        )}
      </div>
    </div>
  );
}

function dateOfWeek(mondayIso: string, offset: number): string {
  const d = new Date(mondayIso + 'T00:00:00');
  const monday = new Date(d);
  const day = monday.getDay();
  monday.setDate(monday.getDate() + (day === 0 ? -6 : 1 - day) + offset);
  const y = monday.getFullYear();
  const m = String(monday.getMonth() + 1).padStart(2, '0');
  const dd = String(monday.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + dd;
}

function findPair(key: string): PairRound | null {
  for (const paper of PAPERS) {
    const hit = [...paper.initials, ...paper.finals].find((p) => p.key === key);
    if (hit) return hit;
  }
  return null;
}

function DrillButton({
  label,
  hint,
  onClick,
}: {
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-3xl bg-white p-4 text-left shadow-sm transition hover:shadow-md active:scale-95"
    >
      <p className="text-sm font-black text-slate-800">{label}</p>
      <p className="text-[11px] text-gray-500">{hint}</p>
    </button>
  );
}
