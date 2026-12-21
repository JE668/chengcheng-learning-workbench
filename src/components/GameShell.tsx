'use client';

import { prandAt } from '@/lib/deco-random';
import { useState, useMemo, useRef } from 'react';
import Image from 'next/image';
import { games, mokoChars } from '@/lib/moko';
import { addMokoBond, bondStatus, bondXpForScore, getMokoBond } from '@/lib/moko-bond';
import MokoCoach from '@/components/games/MokoCoach';
import { sfxComplete, sfxClick } from '@/lib/sfx';
import { getGameLevel, setGameLevel, recordGameResult, getGameBest } from '@/lib/game-difficulty';
import {
  invalidateGameStatsCache,
  loadMergedBondXp,
  loadMergedGameStats,
  loadMergedRecentScores,
} from '@/lib/game-stats-client';
import { getRecentResults, seedFromUrl } from '@/lib/ga-engine';
import { beginGameRun, endGameRun, getActiveGameRun, getGameActions } from '@/lib/game-run-client';
import { playTts } from '@/lib/speak';
import { useMountEffect, useUpdateEffect } from '@/lib/use-mount-effect';
import { buildScoreTrend } from '@/lib/score-trend';
import { loadRecap } from '@/lib/game-recap';
import GameRecap from '@/components/games/GameRecap';
import Link from 'next/link';
import { markQuestStage } from '@/lib/game-quest';
import { canFocus, focusLink, readFocusTag } from '@/lib/game-focus';
import {
  focusLine,
  lastFocusRun,
  recentFocusRuns,
  recordFocusRun,
  type FocusRun,
} from '@/lib/game-focus-log';
import FocusTrend from '@/components/games/FocusTrend';

// 游戏外壳：所有小游戏共用的一层「街机框」。
//
// 第一版是白卡 + 一排关卡按钮，玩起来像作业表单。这一版把外壳做成街机舞台：
//  - 顶部是带星空的游戏标题屏（镇守萌可站在屏幕里说话）；
//  - 关卡是一条「关卡链」，第 N 关是链上的节点，选中时放大发光；
//  - 开始键做成按压式实体按钮（有厚度、按下会陷下去）；
//  - 结算页保留成绩、最近五次、镇守萌可台词，放进同一块屏幕里。
// 星星坐标来自 prandAt（编译期确定的伪随机），首帧与 SSR 一致。

export default function GameShell({
  gameId,
  title,
  mokoKey,
  levels,
  children,
  onScore,
  quest,
}: {
  gameId: string;
  title: string;
  mokoKey: string;
  levels?: { name: string; tag: string }[];
  children: (props: {
    onFinish: (score: number) => void;
    started: boolean;
    level: number;
  }) => React.ReactNode;
  onScore?: () => void;
  /** 从「今日三关」进来时带上：结算时把这一站记进当天的路线进度 */
  quest?: { day: string; index: number } | null;
}) {
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  /** 正在向服务端领这一局的种子（POST /api/games/run）；回来之前不挂载游戏组件 */
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  const [score, setScore] = useState(0);
  const [msg, setMsg] = useState('');
  /** 🧸 镇守萌可的收官台词（结算页展示+语音同源） */
  const [mokoMsg, setMokoMsg] = useState('');
  const [level, setLevel] = useState(1);
  /** 🎮 GA 风格：结算页展示最近五次成绩（last-five-results），null=无记录 */
  const [recent, setRecent] = useState<number[] | null>(null);
  /** 📋 上一局的复盘（由 useGaRun.finish 落盘，结算页读出来） */
  const [recapLines, setRecapLines] = useState<string[]>([]);
  /** 上一局最常错的题型（复盘里的 weakTag），用来给「只练这一类」铺路 */
  const [recapTag, setRecapTag] = useState<string | null>(null);
  /** 🎯 练习局：URL 带 ?focus=<题型> 进来，只练这一类、不计分 */
  const [focusTag, setFocusTag] = useState('');
  /** 这一类上一次练到几题（练习局留痕，首帧 null，挂载后补） */
  const [focusLast, setFocusLast] = useState<FocusRun | null>(null);
  /** 📈 这一类最近 5 次练习（旧 → 新），折线图用 */
  const [focusRuns, setFocusRuns] = useState<FocusRun[]>([]);
  /**
   * 服务端台账里的历史最高分（跨设备）：localStorage 只覆盖本机，
   * 换台设备进来时这里才是真纪录；0 = 还没读到 / 服务端没有记录。
   */
  const [serverBest, setServerBest] = useState(0);
  /** 💞 和镇守萌可的默契值（localStorage；首帧 0，挂载后补真实值避免水合不一致） */
  const [bondXp, setBondXp] = useState(0);
  /** 本局结算时加的默契（用于结算页的「默契 +N / 升级」） */
  const [bondGain, setBondGain] = useState<{
    gained: number;
    after: ReturnType<typeof bondStatus>;
    leveledUp: boolean;
  } | null>(null);
  const moko = mokoChars[mokoKey] || mokoChars.lemei;
  const maxLevels = levels?.length ?? 1;
  const mission = games.find((g) => g.id === gameId)?.mission ?? '';
  /** 练习局：不发种子、不记难度、不发积分，只在本机留痕。 */
  const practice = focusTag !== '';
  const bond = bondStatus(bondXp);

  // 五彩纸屑粒子：用 useMemo 算一次随机参数，避免每帧重算（purity 规则）
  const confetti = useMemo(
    () =>
      Array.from({ length: 12 }).map((_, i) => ({
        key: i,
        left: prandAt(i, 0) * 100 + '%',
        background: ['#FF5DA0', '#C084FC', '#60A5FA', '#FACC15', '#22D3EE', '#6EE7B7'][i % 6],
        animationDelay: prandAt(i, 1) * 0.5 + 's',
        animationDuration: 2 + prandAt(i, 2) * 2 + 's',
        width: 6 + prandAt(i, 3) * 8 + 'px',
        height: 6 + prandAt(i, 4) * 8 + 'px',
      })),
    []
  );

  // 星空：18 颗，坐标与闪烁节奏都由 prandAt 决定（不随渲染抖动）。
  const stars = useMemo(
    () =>
      Array.from({ length: 18 }).map((_, i) => ({
        key: i,
        left: prandAt(i, 10) * 100 + '%',
        top: prandAt(i, 11) * 100 + '%',
        size: 1.5 + prandAt(i, 12) * 2.5 + 'px',
        opacity: 0.2 + prandAt(i, 13) * 0.6,
        delay: prandAt(i, 14) * 3 + 's',
      })),
    []
  );

  // 自适应难度：开局默认档位取该游戏记忆的档位（跨局生效，纯偏好）。
  // 用 useUpdateEffect（内部 useEffect + 空依赖抑制）表达「跟 gameId 变化重取偏好」，
  // 不直接在渲染里读 localStorage，否则 SSR 与客户端首帧会不一致。
  useMountEffect(() => {
    setBondXp(getMokoBond(mokoKey).xp);
    // 🎯 「只练这一类」从 URL 进来：读一次，之后整局都是练习局。
    const tag = readFocusTag();
    setFocusTag(tag);
    if (tag) {
      setFocusLast(lastFocusRun(gameId, tag));
      setFocusRuns(recentFocusRuns(gameId, tag));
    }
  });

  // 与镇守萌可的默契值同样只在挂载后读（localStorage 是客户端专属）。
  useUpdateEffect(() => {
    setLevel(getGameLevel(gameId));
    setBondXp(getMokoBond(mokoKey).xp);
    // 换设备 / 清缓存后档位与最高分从台账补回来。
    // 只增不减（Math.max）：本机刚打完、还没被这次拉取看到的那一局不会被抹掉。
    void loadMergedGameStats()
      .then((stats) => {
        const s = stats[gameId];
        if (!s) return;
        setServerBest(s.best);
        setLevel((prev) => Math.max(prev, s.level));
      })
      .catch(() => {
        // 统计层拿不到数据只是没有跨设备纪录，不能影响开局。
      });
    // 💞 默契值同样从台账补：换设备后不该从 Lv.1「初识伙伴」重来。
    void loadMergedBondXp(mokoKey)
      .then((xp) => {
        if (xp > 0) setBondXp(xp);
      })
      .catch(() => {
        // 默契值读不到就沿用本机的，不影响玩法。
      });
  }, [gameId, mokoKey]);

  async function handleFinish(finalScore: number) {
    setScore(finalScore);
    try {
      sfxComplete();
    } catch {}
    setFinished(true);
    setStarted(false);
    // 📋 复盘先读出来：useGaRun.finish 在调 onFinish 之前就已经落盘
    const recap = loadRecap(gameId);
    setRecapLines(recap?.lines ?? []);
    setRecapTag(recap?.weakTag ?? null);
    // 🧭 今日三关：赢一局就记一站（记在结算开头，早退分支也漏不了）
    if (quest && !practice) markQuestStage(quest.day, quest.index);
    // 依据本次成绩调整下一局的难度档位（发挥好升档、退步降档）。练习局不动档位。
    if (!practice) setLevel(recordGameResult(gameId, finalScore, maxLevels));
    // 这一局的 settled 记录刚写进台账：作废统计缓存，冒险地图下次打开重拉。
    invalidateGameStatsCache();
    // 🎮 刷新「最近五次成绩」复盘条：本机刚落库的那一次 + 台账里的历史（换设备也不空）
    if (!practice)
      void loadMergedRecentScores(gameId)
        .then(setRecent)
        .catch(() => setRecent(getRecentResults(gameId)));
    // 💞 和镇守萌可的默契：每局都会成长，升级时在台词里告诉孩子。
    // 练习局不攒默契：默契是「一起闯关」攒的，练习不算闯关。
    const bondUpdate = practice
      ? { gained: 0, after: bond, leveledUp: false }
      : addMokoBond(mokoKey, bondXpForScore(finalScore));
    if (!practice) {
      setBondGain({
        gained: bondUpdate.gained,
        after: bondUpdate.after,
        leveledUp: bondUpdate.leveledUp,
      });
      setBondXp(bondUpdate.after.xp);
    }
    // 🧸 镇守萌可收官台词：按成绩给三档情绪（破纪录/不错/再接再厉）。
    // 结算页文案与语音同源；这里不 await，结算卡先出来、语音随后到。
    const best = Math.max(getGameBest(gameId), serverBest);
    const mood =
      finalScore > 0 && finalScore >= best ? 'record' : finalScore > 0 ? 'good' : 'tryagain';
    const m = mokoChars[mokoKey] || mokoChars.lemei;
    const mokoLine = practice
      ? `${m.name}说：这一局只练「${focusTag}」，练稳了再回正式关！`
      : mood === 'record'
        ? `${m.name}说：哇！${finalScore} 分是新纪录！${m.line}`
        : mood === 'good'
          ? `${m.name}说：${finalScore} 分真不错，我们下次挑战更高！`
          : `${m.name}说：没关系，${m.name}陪你再玩一次！`;
    const spokenLine = bondUpdate.leveledUp
      ? `${mokoLine} ${m.name}和你升级成「${bondUpdate.after.title}」啦！`
      : mokoLine;
    setMokoMsg(spokenLine);
    // ⚠️ playTts 的返回值不保证是 Promise（三层 TTS 策略里部分分支返回 void，
    // 测试环境下 mock 也可能缺 then）——用 Promise.resolve 包一层再 void，
    // 语音失败/未返回都不影响结算卡。
    void Promise.resolve(playTts(spokenLine, 'zh', { wsRate: 0.85 }));
    // 🎲 服务端权威判分：客户端只交「哪一局 + 作答流水」，分数由服务端用开局种子重放算出
    // （POST /api/games/run 发种子 → 这里 POST /api/games/run/finish）。
    if (practice) {
      // 练习局不进台账：不发积分，也不改难度；只把「这一类这次对几题」留在本机。
      const prev = lastFocusRun(gameId, focusTag);
      const total = recap?.total ?? 0;
      const correct = recap?.correct ?? 0;
      if (total > 0) {
        const saved = recordFocusRun(gameId, focusTag, correct, total);
        if (saved) setFocusLast(saved);
        setFocusRuns(recentFocusRuns(gameId, focusTag));
      }
      setMsg(focusLine(focusTag, prev, correct, total));
      onScore?.();
      return;
    }
    const run = getActiveGameRun();
    if (!run || run.gameId !== gameId) {
      // 没有服务端台账（离线 / 单测直接挂载）：只在本机留痕。
      setMsg(`游戏结束！获得 ${finalScore} 积分（本次仅本地记录）`);
      onScore?.();
      return;
    }
    try {
      const res = await fetch('/api/games/run/finish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: run.runId, actions: getGameActions() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        score?: number;
        message?: string;
        error?: string;
      };
      if (res.ok && data && data.ok) {
        // 分数以服务端重放结果为准（时间奖励按服务端时钟算，和本地可能差一两秒）。
        const serverScore = typeof data.score === 'number' ? data.score : finalScore;
        if (serverScore !== finalScore) setScore(serverScore);
        setMsg(data.message || `获得 ${serverScore} 积分！`);
      } else {
        setMsg(data?.error || `游戏结束！获得 ${finalScore} 积分（本次仅本地记录）`);
      }
      onScore?.();
    } catch {
      setMsg(`游戏结束！获得 ${finalScore} 积分（本次仅本地记录）`);
    } finally {
      endGameRun();
    }
  }

  /**
   * 开局前先向服务端领一局台账：runId + seed 落库，本局所有作答事件随后按同一份
   * 种子规则重放。网络失败（离线 / 测试环境没有 fetch）时照常开局 —— 此时
   * getActiveGameRun() 为空，游戏退回 URL ?seed= 或本地时间种子，只是不入账。
   */
  async function startRun(targetLevel: number) {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    try {
      sfxClick();
    } catch {}
    if (practice) {
      // 练习局不领台账：题目顺序由 ?focus= 重排过，跟服务端重放的原序对不上。
      endGameRun();
      startingRef.current = false;
      setStarting(false);
      setStarted(true);
      return;
    }
    try {
      const urlSeed = seedFromUrl();
      const res = await fetch('/api/games/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId,
          level: targetLevel,
          seed: urlSeed === undefined ? undefined : urlSeed,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { runId?: string; seed?: number };
        if (typeof data.runId === 'string' && typeof data.seed === 'number') {
          beginGameRun({ runId: data.runId, gameId, seed: data.seed, level: targetLevel });
        } else {
          endGameRun();
        }
      } else {
        endGameRun();
      }
    } catch {
      endGameRun();
    }
    startingRef.current = false;
    setStarting(false);
    setStarted(true);
  }

  // 复盘条：最近几次 + 本次的涨跌/平均（纯函数，SSR 与客户端同口径）
  const trend = recent && recent.length > 0 ? buildScoreTrend(recent, score) : null;

  return (
    <div className="mx-auto max-w-3xl">
      {/* ── 顶屏：星空 + 萌可 + 标题 ─────────────────────────── */}
      <div className="mb-4 rounded-[2rem] bg-gradient-to-b from-[#2b1055] via-[#5b2a86] to-[#a4508b] p-1 shadow-2xl">
        <div className="relative overflow-hidden rounded-[1.9rem] bg-gradient-to-b from-[#1b1140]/95 via-[#241552]/95 to-[#3b1f63]/95 px-5 py-5">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            {stars.map((s) => (
              <span
                key={s.key}
                className="absolute rounded-full bg-white animate-[mokoBounce_3s_ease-in-out_infinite]"
                style={{
                  left: s.left,
                  top: s.top,
                  width: s.size,
                  height: s.size,
                  opacity: s.opacity,
                  animationDelay: s.delay,
                }}
              />
            ))}
          </div>
          <div className="relative flex items-center gap-3">
            <div className="relative shrink-0">
              <Image
                src={moko.img || '/moko/lemei.webp'}
                alt={moko.name}
                width={112}
                height={112}
                loading="eager"
                className="h-16 w-16 rounded-full border-4 border-white/70 object-cover shadow-lg md:h-24 md:w-24"
              />
              <span className="absolute -bottom-1 -right-1 rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black text-[#3b1f63]">
                萌可
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black tracking-[0.35em] text-white/40">MINI GAME</p>
              <h1 className="truncate text-2xl font-black text-white drop-shadow md:text-3xl">
                {title}
              </h1>
              <p className="mt-1 inline-block max-w-full line-clamp-2 rounded-xl bg-black/25 px-3 py-1 text-xs font-bold text-white/75">
                {moko.name}：{moko.line}
              </p>
              {practice && (
                <p
                  data-testid="ga-practice"
                  data-tag={focusTag}
                  className="mt-1 inline-block rounded-full bg-emerald-300/20 px-3 py-0.5 text-[11px] font-black text-emerald-200 ring-1 ring-emerald-300/40"
                >
                  {'🎯 练习局 · 只练「' + focusTag + '」 · 不计分'}
                  {focusLast && (
                    <span
                      data-testid="ga-practice-last"
                      className="ml-2 rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-black text-white/80"
                    >
                      {'上次 ' + focusLast.correct + '/' + focusLast.total}
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 关卡链 ────────────────────────────────────────────── */}
      {!started && !finished && (
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-b from-[#1b1140] to-[#2b1b4d] p-5 shadow-xl">
          {/* 📜 萌可委托：把「做题」包进萌可的小故事，孩子是在帮萌可的忙 */}
          {mission && (
            <div className="mb-5 rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/10">
              <p className="mb-1 text-[11px] font-black tracking-[0.2em] text-amber-300">
                📜 萌可委托
              </p>
              <p className="text-sm font-bold leading-relaxed text-white/90">{mission}</p>
              <div className="mt-2 flex items-center gap-2">
                <span className="shrink-0 text-[11px] font-black text-violet-100">
                  {'💞 和' + moko.name + '的默契 Lv.' + bond.level + ' · ' + bond.title}
                </span>
                <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/15">
                  <span
                    className="block h-full rounded-full bg-gradient-to-r from-pink-300 to-amber-300"
                    style={{ width: bond.pct + '%' }}
                  />
                </span>
                <span className="shrink-0 text-[11px] font-black text-amber-200">
                  {bond.maxed ? 'MAX' : bond.toNext + ' 升级'}
                </span>
              </div>
            </div>
          )}
          {practice && focusRuns.length > 0 && (
            <FocusTrend runs={focusRuns} tag={focusTag} className="mb-4" />
          )}
          <p className="mb-4 text-center text-[11px] font-black tracking-[0.3em] text-white/40">
            选择关卡
          </p>
          {levels && levels.length > 0 && (
            <div className="relative mb-6 flex items-start justify-center">
              {levels.map((lv, i) => {
                const n = i + 1;
                const active = level === n;
                return (
                  <div key={n} className="flex flex-1 items-start justify-center">
                    {i > 0 && (
                      <span
                        aria-hidden
                        className="mt-7 h-0.5 w-2 shrink-0 rounded-full bg-white/15 sm:w-4"
                      />
                    )}
                    <button
                      onClick={() => {
                        setLevel(n);
                        setGameLevel(gameId, n);
                      }}
                      aria-pressed={active}
                      className="tap group flex max-w-[7.5rem] flex-col items-center px-1"
                    >
                      <span
                        className={`flex h-14 w-14 items-center justify-center rounded-full border-2 text-xl font-black transition-all ${
                          active
                            ? 'scale-110 border-amber-300 bg-gradient-to-b from-amber-300 to-orange-400 text-[#3b1f63] shadow-[0_0_0_6px_rgba(251,191,36,0.18)]'
                            : 'border-white/25 bg-white/10 text-white/70 group-hover:border-white/50'
                        }`}
                      >
                        {n}
                      </span>
                      <span
                        className={`mt-2 block text-xs font-black ${active ? 'text-amber-200' : 'text-white/80'}`}
                      >
                        {lv.name}
                      </span>
                      <span className="mt-0.5 block text-[10px] leading-tight text-white/45">
                        {lv.tag}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <button
            onClick={() => void startRun(level)}
            disabled={starting}
            className="relative mx-auto flex items-center gap-2 rounded-full bg-gradient-to-b from-amber-300 to-orange-400 px-10 py-4 text-lg font-black text-[#3b1f63] shadow-[0_8px_0_#b45309] transition-all active:translate-y-1 active:shadow-[0_3px_0_#b45309] disabled:opacity-70"
          >
            {starting ? '正在准备关卡…' : '开始游戏 ▶'}
          </button>
          <p className="mt-4 text-center text-xs text-white/45">
            准备好接受挑战了吗？完成后可以获得积分哦！
          </p>
        </div>
      )}

      {/* ── 游戏屏 ────────────────────────────────────────────── */}
      {started && (
        <div className="rounded-[2rem] bg-white/95 p-2 shadow-2xl ring-1 ring-white/40">
          {/* 🧸 萌可教练：答对/答错/连击/电量告急都会给反应，攒满能量还能求一次祝福 */}
          <MokoCoach gameId={gameId} mokoKey={mokoKey} />
          {children({ onFinish: handleFinish, started, level })}
        </div>
      )}

      {/* ── 结算屏 ────────────────────────────────────────────── */}
      {finished && (
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-b from-[#1b1140] to-[#2b1b4d] p-1.5 shadow-2xl">
          {confetti.map((c) => (
            <div
              key={c.key}
              className="confetti"
              style={{
                left: c.left,
                background: c.background,
                animationDelay: c.animationDelay,
                animationDuration: c.animationDuration,
                width: c.width,
                height: c.height,
              }}
            />
          ))}
          <div className="celebrate-pop relative rounded-[1.7rem] bg-white p-8 text-center shadow-inner">
            <div className="mb-4 text-7xl">🎉</div>
            <h2 className="mb-2 text-3xl font-extrabold text-violet-900">太棒了！</h2>
            <p className="mb-4 text-xl font-bold text-rose-600">{msg || `获得 ${score} 积分！`}</p>
            {/* 🧸 镇守萌可的收官：立绘+台词（比通用 🎉 多一层「伙伴见证」） */}
            <div className="mb-4 flex items-center justify-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={moko.img || '/moko/lemei.webp'}
                alt={moko.name}
                className="h-12 w-12 animate-bounce rounded-full border-2 border-moko-pink object-cover"
              />
              <p className="max-w-xs rounded-2xl bg-moko-pink/10 px-4 py-2 text-left text-sm font-bold text-violet-900">
                {mokoMsg}
              </p>
            </div>
            {/* 💞 默契成长：和萌可一起玩出来的等级 */}
            {bondGain && (
              <p
                data-testid="moko-bond-result"
                className="mx-auto mb-3 inline-block rounded-full bg-violet-50 px-4 py-1.5 text-xs font-black text-violet-800"
              >
                {'💞 和' +
                  moko.name +
                  '的默契 Lv.' +
                  bondGain.after.level +
                  ' · ' +
                  bondGain.after.title}
                {'（+' + bondGain.gained + '）'}
                {bondGain.leveledUp ? ' 🎉 默契升级！' : ''}
              </p>
            )}
            <p className="mb-2 text-sm text-gray-500">
              🏆 历史最高分：{Math.max(getGameBest(gameId), serverBest, score)} 分
            </p>
            {/* 🎮 最近五次成绩：每次挑战的留痕，孩子能看到自己的轨迹 */}
            {recent && recent.length > 0 && trend && (
              <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
                <span className="text-xs font-bold text-gray-400">最近五次</span>
                {recent.map((s, i) => (
                  <span
                    key={i}
                    className={`rounded-full px-3 py-1 text-xs font-black ${
                      s >= Math.max(getGameBest(gameId), serverBest, score)
                        ? 'bg-moko-yellow/30 text-amber-700'
                        : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {s}
                  </span>
                ))}
              </div>
            )}
            {trend && (
              <p
                data-testid="score-trend"
                data-delta={trend.delta === null ? '' : trend.delta}
                data-avg={trend.avg}
                data-best={trend.best}
                className="mb-4 rounded-2xl bg-gray-50 px-4 py-2 text-xs font-bold text-gray-600"
              >
                {'📈 ' + trend.summary}
              </p>
            )}
            {/* 📋 这局复盘：慢题 / 连击断点 / 薄弱题型 */}
            <GameRecap
              recap={{ lines: recapLines }}
              focusTag={recapTag}
              focusHref={recapTag && canFocus(gameId) ? focusLink(gameId, recapTag) : null}
            />
            {practice && focusRuns.length > 0 && (
              <FocusTrend runs={focusRuns} tag={focusTag} className="mb-4" />
            )}
            <div className="flex flex-wrap justify-center gap-3">
              {practice && (
                <Link
                  href={'/games/' + gameId}
                  data-testid="ga-practice-back"
                  className="tap rounded-full bg-amber-400 px-6 py-3 font-bold text-[#3b1f63] shadow transition hover:scale-105"
                >
                  🎮 回正式关打一局
                </Link>
              )}
              {quest && (
                <Link
                  href={'/games/quest?day=' + quest.day}
                  data-testid="quest-back"
                  className="tap rounded-full bg-emerald-700 px-6 py-3 font-bold text-white shadow transition hover:scale-105"
                >
                  🧭 回今日路线
                </Link>
              )}
              <button
                onClick={() => {
                  setFinished(false);
                  setScore(0);
                  setMsg('');
                  setMokoMsg('');
                  setBondGain(null);
                  setRecapLines([]);
                  setRecapTag(null);
                  void startRun(level);
                }}
                className="tap rounded-full bg-sky-700 px-8 py-3 font-bold text-white shadow transition hover:scale-105"
              >
                {practice ? '🔁 再练一次' : '🔄 再玩一次'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
