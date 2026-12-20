'use client';

/**
 * GA 风格闯关的 React 侧胶水（配合 ga-engine 的纯函数）。
 *
 * 为什么要有这一层：13 个游戏原本各写一遍「计分 + 连击 + 计时 + 结算」，
 * 口径不一致（有的 +10、有的 +12、有的按时间加分），改一次规则要动 13 个文件。
 * 这里把「电量 / 连击 / 计分 / 留痕 / 复盘 / 最近五次」收敛成两个 hook：
 *
 *  · useGaRun   —— 一局的运行状态（电量、分数、连击、留痕、结算）
 *  · useCountdown —— 倒计时（到 0 触发结算，暂停时不跑）
 *
 * 设计要点：
 *  1. 计分/连击规则留在 ga-engine（纯函数、可单测），hook 只做状态搬运；
 *  2. 结算**幂等**：电量耗尽、时间到、答完全部题三条路径都可能触发，
 *     finishedRef 保证 onFinish 只被调一次（否则积分会重复入账）；
 *  3. onFinish 存进 ref：父组件每次渲染都传新函数，用 ref 避免依赖抖动
 *     导致 callback 失效；
 *  4. 电量耗尽**不阻断通关**：只要孩子答完全部题仍然能正常结算，
 *     电量只影响「还能不能继续换题」，避免挫败感。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { judgeAnswer, pushRecentResult, RunStats } from './ga-engine';
import { emitGaPulse, MOKO_BLESS_BATTERY, MOKO_CHARGE_MAX, subscribeGaPulse } from './ga-pulse';
import { buildRecap, Recap, saveRecap } from './game-recap';
import { recordTagMisses } from './game-tags-log';
import { recordRunLog } from './game-weekly';

export interface GaRunOptions {
  /** 成绩归属（最近五次成绩的 localStorage 键后缀，与游戏 id 一致） */
  gameId: string;
  /** 电量上限 */
  maxBattery?: number;
  /** 答对回电（连击 ≥3 时翻倍） */
  regen?: number;
  /** 答对基础分 */
  base?: number;
  /** 每层连击奖励分 */
  bonusPerStreak?: number;
}

export interface GaRun {
  battery: number;
  maxBattery: number;
  score: number;
  streak: number;
  /** 电量耗尽（仍可继续答题直到一局结束） */
  lowBattery: boolean;
  /** 萌可能量：每答对 +1，攒满 MOKO_CHARGE_MAX 可发动一次「萌可祝福」 */
  charge: number;
  /** 消耗满格能量回复 MOKO_BLESS_BATTERY 电量；能量不足或已结算返回 false */
  bless: () => boolean;
  /** 记录一次作答（tag 可选：进位/声调/反义词…，用于结算页复盘），返回本次得分增量 */
  answer: (ok: boolean, tag?: string) => number;
  /** 把额外奖励分计入本局（如「剩余时间奖励」） */
  bonus: (extra: number) => void;
  /** 结算（幂等）：写最近五次 + 打复盘日志 + 回调 onFinish */
  finish: (extraScore?: number) => void;
  /** 本局复盘摘要（一行文案） */
  summary: () => string;
  /** 本局结构化复盘（慢题/连击断点/薄弱题型） */
  recap: () => Recap;
  /** 最近五次成绩（旧→新） */
  recent: () => number[];
  /** 是否已结算 */
  isFinished: () => boolean;
  /** 重开一局 */
  reset: () => void;
}

/**
 * 一局的运行状态。onFinish 必须稳定语义：结算时用**当前**回调，
 * 但它不参与 useCallback 依赖（父组件常传内联箭头函数）。
 */
export function useGaRun(opts: GaRunOptions & { onFinish: (score: number) => void }): GaRun {
  const { gameId, maxBattery = 10, regen = 0.5, base = 10, bonusPerStreak = 5 } = opts;
  const [battery, setBattery] = useState(maxBattery);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [charge, setCharge] = useState(0);
  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const batteryRef = useRef(maxBattery);
  const chargeRef = useRef(0);
  const statsRef = useRef<RunStats>(new RunStats());
  const finishedRef = useRef(false);
  const onFinishRef = useRef(opts.onFinish);
  // 在 effect 里同步：渲染期写 ref 会触发 react-hooks/refs，也让并发渲染不安全
  useEffect(() => {
    onFinishRef.current = opts.onFinish;
  }, [opts.onFinish]);

  const answer = useCallback(
    (ok: boolean, tag?: string): number => {
      const r = judgeAnswer({
        ok: ok ? 'correct' : 'wrong',
        streak: streakRef.current,
        base,
        bonusPerStreak,
      });
      streakRef.current = r.streak;
      scoreRef.current += r.scoreDelta;
      setStreak(r.streak);
      setScore(scoreRef.current);
      statsRef.current.mark(statsRef.current.total + 1, ok, r.streak, tag);
      if (ok) {
        chargeRef.current = Math.min(MOKO_CHARGE_MAX, chargeRef.current + 1);
        setCharge(chargeRef.current);
      }
      const gain = ok ? regen + (r.streak >= 3 ? regen : 0) : 0;
      const nextBattery = Math.min(maxBattery, Math.max(0, batteryRef.current - 1 + gain));
      batteryRef.current = nextBattery;
      setBattery(nextBattery);
      // 通知「萌可教练」：答对/答错/连击/能量满格，都要立刻给一句专属反应。
      emitGaPulse({
        type: 'answer',
        gameId,
        ok,
        streak: r.streak,
        charge: chargeRef.current,
        battery: nextBattery,
      });
      return r.scoreDelta;
    },
    [base, bonusPerStreak, gameId, maxBattery, regen]
  );

  /** 萌可祝福：消耗满格能量，给电量续航（每个选择都立刻有回报）。 */
  const bless = useCallback((): boolean => {
    if (finishedRef.current) return false;
    if (chargeRef.current < MOKO_CHARGE_MAX) return false;
    chargeRef.current = 0;
    setCharge(0);
    const nextBattery = Math.min(maxBattery, batteryRef.current + MOKO_BLESS_BATTERY);
    batteryRef.current = nextBattery;
    setBattery(nextBattery);
    emitGaPulse({ type: 'blessed', gameId });
    return true;
  }, [gameId, maxBattery]);

  // 订阅「萌可祝福」请求：只有同一个游戏实例才响应，其它局不受影响。
  useEffect(() => {
    return subscribeGaPulse((pulse) => {
      if (pulse.type === 'bless' && pulse.gameId === gameId) bless();
    });
  }, [bless, gameId]);

  const bonus = useCallback((extra: number) => {
    if (!Number.isFinite(extra) || extra === 0) return;
    scoreRef.current += extra;
    setScore(scoreRef.current);
  }, []);

  const finish = useCallback(
    (extraScore?: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      let final = scoreRef.current;
      if (typeof extraScore === 'number' && Number.isFinite(extraScore)) final += extraScore;
      if (final < 0) final = 0;
      scoreRef.current = final;
      setScore(final);
      const summary = statsRef.current.summary();
      if (summary) console.info('[' + gameId + '] ' + summary);
      pushRecentResult(gameId, final);
      // 📋 本局复盘落盘：结算页（GameShell/游戏自己的结算面板）读出来给孩子看
      saveRecap(gameId, buildRecap(statsRef.current.answers));
      // 📌 顺手把错题按题型记进本周流水，成长册据此排出「最该练的 3 类」
      recordTagMisses(gameId, statsRef.current.answers);
      // 📅 本周正确率周报：把这一局的答对/总题数记进闯关流水
      recordRunLog(gameId, statsRef.current.correct, statsRef.current.total, final);
      onFinishRef.current(final);
    },
    [gameId]
  );

  const summary = useCallback(() => statsRef.current.summary(), []);
  const recap = useCallback(() => buildRecap(statsRef.current.answers), []);
  const recent = useCallback(() => getRecentFor(gameId), [gameId]);
  const isFinished = useCallback(() => finishedRef.current, []);

  const reset = useCallback(() => {
    finishedRef.current = false;
    scoreRef.current = 0;
    streakRef.current = 0;
    statsRef.current.reset();
    batteryRef.current = maxBattery;
    chargeRef.current = 0;
    setScore(0);
    setStreak(0);
    setCharge(0);
    setBattery(maxBattery);
  }, [maxBattery]);

  return {
    battery,
    maxBattery,
    score,
    streak,
    lowBattery: battery <= 0,
    charge,
    bless,
    answer,
    bonus,
    finish,
    summary,
    recap,
    recent,
    isFinished,
    reset,
  };
}

/** 读最近五次（延迟到调用时取，避免 import 期就碰 localStorage）。 */
function getRecentFor(gameId: string): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem('cc:gaRecent:v1:' + gameId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => Number.isFinite(n)) : [];
  } catch {
    return [];
  }
}

/**
 * 倒计时。active=false 时不跑（结算后、未开始时）。
 * onZero 必须稳定：内部存 ref，只在真正归零时调一次。
 */
export function useCountdown(seconds: number, active: boolean, onZero: () => void) {
  const [time, setTime] = useState(seconds);
  const onZeroRef = useRef(onZero);
  useEffect(() => {
    onZeroRef.current = onZero;
  }, [onZero]);
  const firedRef = useRef(false);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      setTime((t) => {
        if (t <= 1) {
          if (!firedRef.current) {
            firedRef.current = true;
            // 定时器回调里触发结算：不在渲染期调用，合法
            onZeroRef.current();
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [active]);

  const resetTimer = useCallback(
    (next?: number) => {
      firedRef.current = false;
      setTime(next ?? seconds);
    },
    [seconds]
  );

  return { time, resetTimer };
}
