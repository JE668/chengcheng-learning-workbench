'use client';

import { useState, useSyncExternalStore } from 'react';
import { ClayCard } from '@/components/design-system';
import { seedFromUrl } from '@/lib/ga-engine';
import EarStage from './EarStage';
import SpellStage from './SpellStage';
import SentenceStage from './SentenceStage';
import BossStage from './BossStage';
import MockExam from './MockExam';
import { PAPERS, getPaper, type PairRound, type Paper } from '@/lib/pinyin-quest/data';
import { runSeed, scoreStage, type StageScore } from '@/lib/pinyin-quest/rules';
import { GATE_META, buildQuest, type QuestGate } from '@/lib/pinyin-quest/quest';
import {
  getProgressServerSnapshot,
  getProgressSnapshot,
  recentForPaper,
  recordMistake,
  recordRun,
  resetProgress,
  subscribeProgress,
  weakPairs,
  type RunMode,
} from '@/lib/pinyin-quest/storage';
import { dateStr } from '@/lib/date';

type StageKind = 'paper' | 'mock' | 'ear' | 'spell' | 'sentence' | 'boss' | 'pair';

interface StageState {
  kind: StageKind;
  paper: Paper;
  /** kind === 'pair' 时只练这一组对立对 */
  pair?: PairRound;
  /** 这一局的种子（?seed= 可复现，否则按「第几局」推） */
  seed: number;
  /** 从哪一关进来的（回地图时定位用） */
  levelNo: number;
}

interface ResultState {
  score: StageScore;
  paper: Paper;
  kind: StageKind;
  levelNo: number;
  /** 本关三扇门此刻的星数（闯完立刻看得到解锁进度） */
  gates: { gate: QuestGate; stars: number }[];
  cleared: boolean;
}

function starText(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
}

/**
 * 拼音闯关首页（GA 改造后）：五关依次解锁，每关三扇门。
 *
 * 旧版是「一周集训」：周历 + 今天的任务 + 连续天数，孩子漏一天就跟不上。
 * 现在把关卡进度交给 `buildQuest(progress)` 从成绩台账推出来：
 * 听辨 / 拼词 / 擂台三扇门各拿 ≥1 星 = 这一关过关，上一关过关才开下一关。
 */
export default function PinyinQuestApp() {
  const progress = useSyncExternalStore(
    subscribeProgress,
    getProgressSnapshot,
    getProgressServerSnapshot
  );
  const [stage, setStage] = useState<StageState | null>(null);
  const [result, setResult] = useState<ResultState | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  /** 第几局：让「再闯一次」换一套题，同时保证同局可复现 */
  const [attempt, setAttempt] = useState(0);

  const board = buildQuest(progress);
  const next = board.nextGate;
  const weak = weakPairs(progress, 4);

  function start(kind: StageKind, paper: Paper, levelNo: number, pair?: PairRound) {
    const gate = kind === 'pair' ? 'ear' : kind;
    const next = attempt + 1;
    setAttempt(next);
    const seed = seedFromUrl() ?? runSeed(paper.id, gate, next);
    setResult(null);
    setStage({ kind, paper, pair, seed, levelNo });
  }

  function finish(kind: StageKind, paper: Paper, levelNo: number, score: StageScore) {
    const mode: RunMode = kind === 'pair' ? 'ear' : kind;
    const today = dateStr(new Date());
    recordRun({
      date: today,
      paperId: paper.id,
      mode,
      score: score.score,
      stars: score.stars,
      correct: score.correct,
      total: score.total,
    });
    for (const mistake of score.mistakes) recordMistake({ ...mistake, date: today });
    // recordRun/recordMistake 已经 commit 到快照，直接从快照重算这一关的星数：
    // 不要在这里手拼一份 runs，否则 60 条截断、星星口径会和地图对不上。
    const after = buildQuest(getProgressSnapshot());
    const level = after.levels.find((l) => l.no === levelNo) ?? after.levels[0];
    setResult({
      score,
      paper,
      kind,
      levelNo,
      gates: level.gates.map((g) => ({ gate: g.gate, stars: g.stars })),
      cleared: level.cleared,
    });
  }

  if (stage) {
    const levelNo = stage.levelNo;
    return (
      <div className="pb-8">
        {stage.kind === 'ear' && (
          <EarStage
            paper={stage.paper}
            seed={stage.seed}
            onDone={(report) => finish('ear', stage.paper, levelNo, scoreStage(report, 40))}
            onExit={() => setStage(null)}
          />
        )}
        {stage.kind === 'pair' && stage.pair && (
          <EarStage
            paper={{ ...stage.paper, initials: [stage.pair], finals: [] }}
            seed={stage.seed}
            onDone={(report) => finish('pair', stage.paper, levelNo, scoreStage(report, 40))}
            onExit={() => setStage(null)}
          />
        )}
        {stage.kind === 'spell' && (
          <SpellStage
            paper={stage.paper}
            seed={stage.seed}
            onDone={(report) => finish('spell', stage.paper, levelNo, scoreStage(report, 40))}
            onExit={() => setStage(null)}
          />
        )}
        {stage.kind === 'sentence' && (
          <SentenceStage
            paper={stage.paper}
            onDone={(report) => finish('sentence', stage.paper, levelNo, scoreStage(report, 20))}
            onExit={() => setStage(null)}
          />
        )}
        {stage.kind === 'boss' && (
          <BossStage
            seed={stage.seed}
            onDone={(report) => finish('boss', stage.paper, levelNo, scoreStage(report, 100))}
            onExit={() => setStage(null)}
          />
        )}
        {(stage.kind === 'paper' || stage.kind === 'mock') && (
          <MockExam
            paper={stage.paper}
            seed={stage.seed}
            onDone={(score) => finish(stage.kind, stage.paper, levelNo, score)}
            onExit={() => setStage(null)}
          />
        )}
      </div>
    );
  }

  if (result) {
    const recent = recentForPaper(progress, result.paper.id);
    const nextNo = result.cleared ? result.levelNo + 1 : null;
    const nextPaper = nextNo ? (PAPERS[nextNo - 1] ?? null) : null;
    return (
      <div className="mx-auto max-w-2xl pb-8" data-testid="quest-result">
        <ClayCard theme="gradient-gold-yellow" className="p-6 text-center">
          <p className="text-sm font-bold text-amber-900">
            第 {result.levelNo} 关 · {result.paper.title} ·{' '}
            {result.kind === 'mock' ? '整卷模拟' : GATE_META[gateOf(result.kind)].label}
          </p>
          <p className="my-2 text-6xl font-black text-amber-950">{result.score.score}</p>
          <p className="text-3xl">
            {starText(result.score.stars).slice(0, result.score.stars)}
            <span className="text-amber-200">
              {starText(result.score.stars).slice(result.score.stars)}
            </span>
          </p>
          <p className="mt-2 text-sm font-bold text-amber-800">
            答对 {result.score.correct}/{result.score.total} 题
          </p>
          {recent.length > 0 && (
            <p className="mt-1 text-xs text-amber-700">最近五次：{recent.join(' → ')}</p>
          )}
          <p className="mt-2 text-sm font-black text-amber-900" data-testid="quest-result-gates">
            {result.gates.map((g) => GATE_META[g.gate].emoji + ' ' + starText(g.stars)).join('　')}
          </p>
          <p className="mt-1 text-xs font-bold text-amber-800" data-testid="quest-result-clear">
            {result.cleared ? '🏅 这一关过关了' : '再拿一星就能过关'}
          </p>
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
            onClick={() => start(result.kind, result.paper, result.levelNo)}
            className="rounded-2xl bg-rose-600 py-3 text-base font-black text-white shadow"
          >
            再闯一次
          </button>
          {nextPaper ? (
            <button
              type="button"
              onClick={() => start('ear', nextPaper, result.levelNo + 1)}
              className="rounded-2xl bg-emerald-600 py-3 text-base font-black text-white shadow"
              data-testid="quest-next-level"
            >
              下一关 · {nextPaper.title}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setResult(null)}
              className="rounded-2xl bg-white py-3 text-base font-black text-violet-700 shadow"
            >
              回地图
            </button>
          )}
        </div>
        {nextPaper && (
          <button
            type="button"
            onClick={() => setResult(null)}
            className="mt-3 w-full rounded-2xl bg-white py-3 text-sm font-black text-violet-700 shadow"
          >
            回地图
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl pb-8" data-testid="pinyin-quest">
      <ClayCard theme="gradient-pink-violet" className="p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-white md:text-3xl">拼音闯关 · 五关大冒险</h1>
            <p className="mt-1 text-sm font-bold text-white/85">
              五份练习卷 · 每关三门：听辨 / 拼词 / 擂台
            </p>
          </div>
          <div className="rounded-2xl bg-white/20 px-3 py-2 text-center text-white">
            <p className="text-2xl font-black" data-testid="quest-stars">
              {board.stars}
            </p>
            <p className="text-[11px] font-bold">星星 / {board.maxStars}</p>
          </div>
        </div>
        <p className="mt-3 text-sm font-bold text-white" data-testid="quest-cleared">
          已通关 {board.cleared}/{board.total} 关
          {board.finished ? ' · 五关全通，拼音毕业啦 🎓' : ''}
        </p>
      </ClayCard>

      {next && (
        <ClayCard theme="violet" surface className="mt-4 p-5" data-testid="quest-next">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black text-violet-500">下一关要闯的门</p>
              <p className="mt-0.5 text-lg font-black text-violet-900">
                第 {next.no} 关 · {GATE_META[next.gate].emoji} {GATE_META[next.gate].label}
              </p>
              <p className="text-xs font-bold text-gray-500">
                {getPaper(next.paperId).title} · {GATE_META[next.gate].hint}
              </p>
            </div>
            <button
              type="button"
              onClick={() => start(next.gate, getPaper(next.paperId), next.no)}
              className="shrink-0 rounded-2xl bg-violet-600 px-5 py-3 text-base font-black text-white shadow"
            >
              开始闯关
            </button>
          </div>
        </ClayCard>
      )}

      <div className="mt-4 space-y-3">
        {board.levels.map((level) => {
          const paper = getPaper(level.paperId);
          const mockOpen = level.gates.filter((g) => g.gate !== 'boss').every((g) => g.stars > 0);
          return (
            <ClayCard
              key={level.paperId}
              theme={level.unlocked ? 'cyan' : 'pink'}
              surface
              className={'p-4' + (level.unlocked ? '' : ' opacity-70')}
              data-testid={'quest-level-' + level.no}
              data-unlocked={level.unlocked ? '1' : '0'}
              data-cleared={level.cleared ? '1' : '0'}
              data-stars={level.stars}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-black text-cyan-900">
                    第 {level.no} 关 · {level.title}
                    {level.cleared ? ' 🏅' : level.unlocked ? '' : ' 🔒'}
                  </p>
                  <p className="truncate text-xs font-bold text-gray-500">{level.tag}</p>
                </div>
                <span className="shrink-0 text-sm font-black text-amber-500">{level.stars}/9</span>
              </div>

              {!level.unlocked && (
                <p className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-xs font-bold text-gray-600">
                  先过关第 {level.no - 1} 关（三扇门各拿一星）就能开这一关
                </p>
              )}

              <div className="mt-3 grid grid-cols-3 gap-2">
                {level.gates.map((gate) => {
                  const open = level.unlocked && gate.unlocked;
                  return (
                    <button
                      key={gate.gate}
                      type="button"
                      disabled={!open}
                      onClick={() => start(gate.gate, paper, level.no)}
                      aria-label={'第 ' + level.no + ' 关 ' + gate.label}
                      data-testid={'quest-gate-' + level.no + '-' + gate.gate}
                      data-stars={gate.stars}
                      className={[
                        'rounded-2xl px-2 py-3 text-center transition',
                        open
                          ? 'bg-white shadow-sm hover:shadow-md active:scale-95'
                          : 'bg-white/50 text-gray-400',
                      ].join(' ')}
                    >
                      <p className="text-lg">{gate.emoji}</p>
                      <p className="text-xs font-black">{gate.label}</p>
                      <p className="text-[11px] font-bold text-amber-500">{starText(gate.stars)}</p>
                      <p className="text-[10px] font-bold text-gray-500">
                        {!open ? '🔒 未开' : gate.stars > 0 ? gate.best + ' 分' : '还没闯'}
                      </p>
                    </button>
                  );
                })}
              </div>

              {level.unlocked && (
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={!mockOpen}
                    onClick={() => start('mock', paper, level.no)}
                    className="flex-1 rounded-xl bg-cyan-600 py-2 text-xs font-black text-white shadow disabled:opacity-40"
                    data-testid={'quest-mock-' + level.no}
                  >
                    📝 整卷模拟（40/40/20）
                  </button>
                  <button
                    type="button"
                    onClick={() => start('sentence', paper, level.no)}
                    className="flex-1 rounded-xl bg-white py-2 text-xs font-black text-cyan-800 shadow"
                    data-testid={'quest-sentence-' + level.no}
                  >
                    🎤 跟读句子
                  </button>
                </div>
              )}

              {level.gates.some((g) => !g.unlocked && g.lockReason) && level.unlocked && (
                <p className="mt-2 text-[11px] font-bold text-gray-500">
                  🔥 擂台：{level.gates.find((g) => g.gate === 'boss')?.lockReason}
                </p>
              )}
            </ClayCard>
          );
        })}
      </div>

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
                    onClick={() => pair && start('pair', PAPERS[0], 1, pair)}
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
            <span className="text-gray-600">清空本机所有闯关记录？</span>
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
            清空闯关记录
          </button>
        )}
      </div>
    </div>
  );
}

/** 关卡里的门 → 结算页的标题用（整卷模拟没有对应的门）。 */
function gateOf(kind: StageKind): QuestGate {
  if (kind === 'spell') return 'spell';
  if (kind === 'boss' || kind === 'mock' || kind === 'paper') return 'boss';
  return 'ear';
}

function findPair(key: string): PairRound | null {
  for (const paper of PAPERS) {
    const hit = [...paper.initials, ...paper.finals].find((p) => p.key === key);
    if (hit) return hit;
  }
  return null;
}
