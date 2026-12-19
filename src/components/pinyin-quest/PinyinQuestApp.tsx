'use client';

import { useState, useSyncExternalStore } from 'react';
import { seedFromUrl } from '@/lib/ga-engine';
import EarStage from './EarStage';
import SpellStage from './SpellStage';
import SentenceStage from './SentenceStage';
import BossStage from './BossStage';
import MockExam from './MockExam';
import {
  QuestScene,
  starText,
  QUEST_BTN,
  QUEST_BTN_GHOST,
  QUEST_TILE,
  QUEST_TILE_DEAD,
} from './QuestScene';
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

/**
 * 拼音闯关首页（GA 改造后）：五关依次解锁，每关三扇门。
 *
 * 旧版是「一周集训」：周历 + 今天的任务 + 连续天数，孩子漏一天就跟不上。
 * 现在把关卡进度交给 `buildQuest(progress)` 从成绩台账推出来：
 * 听辨 / 拼词 / 擂台三扇门各拿 ≥1 星 = 这一关过关，上一关过关才开下一关。
 *
 * 视觉：从浅色 ClayCard 换成和第 34 个游戏之后的关卡同一套深色舞台。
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
    const nextAttempt = attempt + 1;
    setAttempt(nextAttempt);
    const seed = seedFromUrl() ?? runSeed(paper.id, gate, nextAttempt);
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
    // 结算页要靠 stage 让位才渲染得出来：这里必须一起把 stage 清掉，
    // 否则 `if (stage)` 分支会一直返回答题界面，孩子永远看不到成绩。
    setStage(null);
  }

  if (stage) {
    const levelNo = stage.levelNo;
    return (
      <div className="mx-auto max-w-2xl">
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
    const gate = gateOf(result.kind);
    return (
      <div className="mx-auto max-w-2xl">
        <QuestScene tone={result.cleared ? 'mint' : 'violet'} testid="quest-result">
          <div className="text-center">
            <p className="text-xs font-black text-white/70">
              第 {result.levelNo} 关 · {result.paper.title} ·{' '}
              {result.kind === 'mock' ? '整卷模拟' : GATE_META[gate].label}
            </p>
            <p className="mt-1 text-6xl font-black tabular-nums text-amber-300">
              {result.score.score}
            </p>
            <p className="mt-1 text-3xl">
              <span className="text-amber-300">{'★'.repeat(result.score.stars)}</span>
              <span className="text-white/20">
                {'☆'.repeat(Math.max(0, 3 - result.score.stars))}
              </span>
            </p>
            <p className="mt-1 text-sm font-bold text-white/80">
              答对 {result.score.correct}/{result.score.total} 题
            </p>
            {recent.length > 0 && (
              <p className="mt-0.5 text-[11px] font-bold text-white/50">
                最近五次：{recent.join(' → ')}
              </p>
            )}
          </div>

          <div className="mt-3 rounded-2xl bg-black/25 p-3 text-center">
            <p className="text-xs font-black text-white/70" data-testid="quest-result-gates">
              {result.gates
                .map((g) => GATE_META[g.gate].emoji + ' ' + starText(g.stars))
                .join('　')}
            </p>
            <p className="mt-1 text-sm font-black text-amber-200" data-testid="quest-result-clear">
              {result.cleared ? '🏅 这一关过关了' : '再拿一星就能过关'}
            </p>
          </div>

          {weak.length > 0 && (
            <div className="mt-3 rounded-2xl bg-white/10 p-3 ring-1 ring-white/15">
              <p className="mb-1.5 text-xs font-black text-white/85">
                这几组最容易听混，练一遍再走
              </p>
              <ul className="space-y-1.5">
                {weak.map((m) => (
                  <li
                    key={m.pair + m.shown}
                    className="flex items-center justify-between gap-2 rounded-xl bg-black/25 px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-bold text-white/80">
                      {m.pair.replace('-', ' — ')}　把 {m.answer} 听成 {m.shown}
                    </span>
                    <span className="shrink-0 text-rose-300">错 {m.count} 次</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => start(result.kind, result.paper, result.levelNo)}
              className={QUEST_BTN + ' py-2.5'}
            >
              再闯一次
            </button>
            {nextPaper ? (
              <button
                type="button"
                onClick={() => start('ear', nextPaper, result.levelNo + 1)}
                className={QUEST_BTN + ' py-2.5'}
                data-testid="quest-next-level"
              >
                下一关 · {nextPaper.title}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setResult(null)}
                className={QUEST_BTN_GHOST + ' py-2.5'}
              >
                回地图
              </button>
            )}
          </div>
          {nextPaper && (
            <button
              type="button"
              onClick={() => setResult(null)}
              className={QUEST_BTN_GHOST + ' mt-2 w-full py-2'}
            >
              回地图
            </button>
          )}
        </QuestScene>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <QuestScene testid="pinyin-quest" tone="violet">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-black leading-tight md:text-2xl">拼音闯关 · 五关大冒险</h1>
            <p className="mt-1 text-xs font-bold text-white/65">
              五份练习卷 · 每关三门：听辨 / 拼词 / 擂台
            </p>
          </div>
          <div className="shrink-0 rounded-2xl bg-black/30 px-3 py-1.5 text-center ring-1 ring-white/15">
            <p
              className="text-2xl font-black tabular-nums text-amber-300"
              data-testid="quest-stars"
            >
              {board.stars}
            </p>
            <p className="text-[10px] font-bold text-white/55">星星 / {board.maxStars}</p>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <p className="text-xs font-black text-white/85" data-testid="quest-cleared">
            已通关 {board.cleared}/{board.total} 关
            {board.finished ? ' · 五关全通，拼音毕业啦 🎓' : ''}
          </p>
          <div className="ml-auto flex gap-1.5">
            {board.levels.map((level) => (
              <span
                key={level.no}
                data-testid={'quest-pip-' + level.no}
                data-cleared={level.cleared ? '1' : '0'}
                className={
                  'h-2 w-6 rounded-full ' +
                  (level.cleared ? 'bg-amber-300' : level.unlocked ? 'bg-white/45' : 'bg-white/15')
                }
              />
            ))}
          </div>
        </div>

        {next && (
          <div
            className="mt-3 flex items-center gap-3 rounded-2xl bg-[#fff4dc] p-3 text-[#2a1a3a] shadow-[0_4px_0_rgba(0,0,0,0.35)]"
            data-testid="quest-next"
          >
            <span className="text-2xl leading-none">{GATE_META[next.gate].emoji}</span>
            <div className="min-w-0">
              <p className="text-[10px] font-black tracking-wide text-amber-700">下一关要闯的门</p>
              <p className="truncate text-sm font-black">
                第 {next.no} 关 · {GATE_META[next.gate].label}
              </p>
              <p className="truncate text-[11px] font-bold text-[#7a5a3a]">
                {getPaper(next.paperId).title} · {GATE_META[next.gate].hint}
              </p>
            </div>
            <button
              type="button"
              onClick={() => start(next.gate, getPaper(next.paperId), next.no)}
              className={QUEST_BTN + ' ml-auto shrink-0 px-4 py-2'}
              data-testid="quest-next-go"
            >
              开始闯关
            </button>
          </div>
        )}

        <div className="mt-3 space-y-2">
          {board.levels.map((level) => {
            const paper = getPaper(level.paperId);
            const mockOpen = level.gates.filter((g) => g.gate !== 'boss').every((g) => g.stars > 0);
            const bossLock = level.gates.find((g) => g.gate === 'boss')?.lockReason;
            return (
              <div
                key={level.paperId}
                data-testid={'quest-level-' + level.no}
                data-unlocked={level.unlocked ? '1' : '0'}
                data-cleared={level.cleared ? '1' : '0'}
                data-stars={level.stars}
                className={
                  'rounded-2xl p-2.5 ring-1 transition ' +
                  (level.unlocked
                    ? 'bg-white/8 ring-white/15'
                    : 'bg-black/25 ring-white/10 opacity-75')
                }
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-sm font-black text-[#3a2408] shadow-[0_2px_0_#8a5a2d]">
                    {level.no}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black">
                      第 {level.no} 关 · {level.title}
                      {level.cleared ? ' 🏅' : level.unlocked ? '' : ' 🔒'}
                    </p>
                    <p className="truncate text-[11px] font-bold text-white/50">{level.tag}</p>
                  </div>
                  <span className="shrink-0 text-xs font-black tabular-nums text-amber-300">
                    {level.stars}/9
                  </span>
                </div>

                {!level.unlocked && (
                  <p className="mt-1.5 rounded-xl bg-black/30 px-2.5 py-1.5 text-[11px] font-bold text-white/55">
                    先过关第 {level.no - 1} 关（三扇门各拿一星）就能开这一关
                  </p>
                )}

                <div className="mt-2 grid grid-cols-3 gap-1.5">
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
                        className={'px-1 py-2 text-center ' + (open ? QUEST_TILE : QUEST_TILE_DEAD)}
                      >
                        <p className="text-base leading-none">{gate.emoji}</p>
                        <p className="mt-1 text-[11px] font-black">{gate.label}</p>
                        <p
                          className={
                            'text-[10px] font-black ' + (open ? 'text-amber-600' : 'text-white/25')
                          }
                        >
                          {starText(gate.stars)}
                        </p>
                        <p
                          className={
                            'text-[10px] font-bold ' + (open ? 'text-[#6a4a2a]' : 'text-white/25')
                          }
                        >
                          {!open ? '🔒 未开' : gate.stars > 0 ? gate.best + ' 分' : '还没闯'}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {level.unlocked && (
                  <div className="mt-1.5 flex gap-1.5">
                    <button
                      type="button"
                      disabled={!mockOpen}
                      onClick={() => start('mock', paper, level.no)}
                      className={QUEST_BTN + ' flex-1 py-1.5 text-[11px]'}
                      data-testid={'quest-mock-' + level.no}
                    >
                      📝 整卷模拟（40/40/20）
                    </button>
                    <button
                      type="button"
                      onClick={() => start('sentence', paper, level.no)}
                      className={QUEST_BTN_GHOST + ' flex-1 py-1.5 text-[11px]'}
                      data-testid={'quest-sentence-' + level.no}
                    >
                      🎤 跟读句子
                    </button>
                  </div>
                )}

                {level.unlocked && bossLock && (
                  <p className="mt-1 text-[10px] font-bold text-white/45">🔥 擂台：{bossLock}</p>
                )}
              </div>
            );
          })}
        </div>

        {weak.length > 0 && (
          <div className="mt-3 rounded-2xl bg-[#fff4dc] p-3 text-[#2a1a3a] shadow-[0_4px_0_rgba(0,0,0,0.35)]">
            <p className="mb-1.5 text-xs font-black text-amber-800">错音榜 · 这几组要单独练</p>
            <ul className="space-y-1.5">
              {weak.map((m) => {
                const pair = findPair(m.pair);
                return (
                  <li
                    key={m.pair + m.shown}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5"
                  >
                    <span className="text-xs font-bold text-[#4a3a5a]">
                      {m.pair.replace('-', ' — ')}　{m.answer} 听成 {m.shown}
                      <span className="ml-1 text-rose-600">×{m.count}</span>
                    </span>
                    <button
                      type="button"
                      disabled={!pair}
                      onClick={() => pair && start('pair', PAPERS[0], 1, pair)}
                      className={QUEST_BTN + ' shrink-0 px-2.5 py-1 text-[11px]'}
                    >
                      练这组
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-4 text-center">
          {confirmReset ? (
            <div className="flex items-center justify-center gap-2 text-xs">
              <span className="text-white/60">清空本机所有闯关记录？</span>
              <button
                type="button"
                onClick={() => {
                  resetProgress();
                  setConfirmReset(false);
                }}
                className="rounded-lg bg-rose-500 px-2.5 py-1 font-black text-white"
              >
                确定清空
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg bg-white/15 px-2.5 py-1 font-black text-white/80"
              >
                取消
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="text-[11px] font-bold text-white/35 hover:text-white/60"
            >
              清空闯关记录
            </button>
          )}
        </div>
      </QuestScene>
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
    const hit = [...paper.initials, ...paper.finals].find((pp) => pp.key === key);
    if (hit) return hit;
  }
  return null;
}
