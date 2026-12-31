'use client';

/**
 * ⚡ 口算达人 · 口算电站（2026-12-22 GA 重做）
 *
 * 旧版是一张白卡 + 60 秒倒计时；新版把同样的规则装进一台「萌可发电站」：
 * - 计分与服务端重放规则一字不改：答对 10 + min(30, 连对×2)，答错断连击、
 *   该题排到队尾再出（verifyOralMaster 仍按同一种子、同一键盘输入重放判分）；
 * - 反馈看得见：答对「并网成功」+浮动加分、答错「漏电」抖动；右侧发电机
 *   五格能量灯随连对点亮，满 5 格过载（齿轮转起来）——这是奖励手感，
 *   不改分，也不会让服务端与客户端算出两个数；
 * - 60 秒硬时钟照旧；电量见底也不提前结束（冲刺型游戏）。
 *
 * 修掉的旧毛病：旧版自己还有一层「▶ 开始挑战」的 ready 屏，而 GameShell
 * 已经先让玩家点过一次开始；现在挂载即开工（GameShell 负责挂载时机）。
 * 倒计时副作用原先依赖每次渲染都会换身份的 finish（useGaRun 每次返回新对象），
 * 导致每次按键都把 1 秒计时器重置；现在 endRun 只依赖稳定的 ga.finish / ga.isFinished。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { sfxCorrect, sfxClick, sfxWrong } from '@/lib/sfx';
import { makeRng, timeSeed } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import {
  OralQuestion,
  Rng,
  genQ,
  KEYS,
  TOTAL_SECONDS,
  BATTERY,
  oralTag,
} from '@/lib/game-rules/oral-master';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

const PREVIEW_SEED = 20261222;
const PIPS = 5;
const TIP_START = '电站开工！敲出答案，再按 ✓ 并网。';

/** 键盘上的特殊键用语义 testid；数字键直接用 oral-key-<数字> */
function keyId(k: string): string {
  if (k === '退') return 'oral-back';
  if (k === '✓') return 'oral-submit';
  return 'oral-key-' + k;
}

export default function OralMaster({
  onFinish,
  level = 0,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.max(0, Math.min(2, Math.floor(level || 0)));
  // 计分本身的 10+连对加成由 ga.bonus 入账，ga.answer 只记成绩与电量（与旧版一致）
  const ga = useGaRun({
    gameId: 'oral-master',
    onFinish,
    base: 0,
    bonusPerStreak: 0,
    maxBattery: BATTERY,
    regen: 0.4,
  });
  const { answer: gaAnswer, bonus: gaBonus, finish: gaFinish, isFinished: gaIsFinished } = ga;

  // 首帧确定性（SSR 一致性）：固定种子出一题，挂载后换成真种子
  const [q, setQ] = useState<OralQuestion>(() => genQ(makeRng(PREVIEW_SEED + lv), lv));
  const [input, setInput] = useState('');
  const [combo, setCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [left, setLeft] = useState(TOTAL_SECONDS);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);
  const [tip, setTip] = useState(TIP_START);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);
  const [over, setOver] = useState(false);
  const [ready, setReady] = useState(false);

  const rngRef = useRef<Rng>(makeRng(PREVIEW_SEED + lv));
  const qRef = useRef<OralQuestion>(q);
  const pendingRef = useRef<OralQuestion[]>([]);
  const inputRef = useRef('');
  const comboRef = useRef(0);
  const leftRef = useRef(TOTAL_SECONDS);
  const overRef = useRef(false);
  const popKeyRef = useRef(0);
  const flashTimerRef = useRef<number | null>(null);
  const popTimerRef = useRef<number | null>(null);

  const endRun = useCallback(() => {
    if (overRef.current || gaIsFinished()) return;
    overRef.current = true;
    setOver(true);
    gaFinish();
  }, [gaIsFinished, gaFinish]);

  // 60 秒硬时钟：只依赖稳定的 endRun 与 over，不会因为按键重渲染而被重置
  useEffect(() => {
    if (over) return;
    const id = window.setInterval(() => {
      leftRef.current = Math.max(0, leftRef.current - 1);
      setLeft(leftRef.current);
      if (leftRef.current <= 0) {
        window.clearInterval(id);
        endRun();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [over, endRun]);

  // 清掉上一帧视觉窗口（与「过载」一样至多 260 / 700 毫秒，不打断操作）
  useMountEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
      flashTimerRef.current = null;
      popTimerRef.current = null;
    };
  });

  useMountEffect(() => {
    const seedNow = getGameSeed('oral-master') ?? timeSeed();
    rngRef.current = makeRng(seedNow);
    pendingRef.current = [];
    setPendingCount(0);
    comboRef.current = 0;
    setCombo(0);
    inputRef.current = '';
    setInput('');
    setCorrectCount(0);
    setWrongCount(0);
    leftRef.current = TOTAL_SECONDS;
    setLeft(TOTAL_SECONDS);
    overRef.current = false;
    setOver(false);
    setFlash(null);
    setTip(TIP_START);
    setPop(null);
    ga.reset();
    const first = genQ(rngRef.current, lv);
    qRef.current = first;
    setQ(first);
    setReady(true);
  });

  function bump(text: string) {
    popKeyRef.current += 1;
    setPop({ key: popKeyRef.current, text });
    if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
    popTimerRef.current = window.setTimeout(() => {
      setPop(null);
      popTimerRef.current = null;
    }, 700);
  }

  /** 出下一题：优先重出答错的（学当场的），否则新生成 */
  function nextQ() {
    const next =
      pendingRef.current.length > 0 ? pendingRef.current.shift()! : genQ(rngRef.current, lv);
    setPendingCount(pendingRef.current.length);
    qRef.current = next;
    setQ(next);
    inputRef.current = '';
    setInput('');
  }

  function submit() {
    if (overRef.current || inputRef.current === '') return;
    const val = Number(inputRef.current);
    if (!Number.isFinite(val)) return;
    const cur = qRef.current;
    recordGameAction(val);
    if (val === cur.answer) {
      const gained = 10 + Math.min(30, comboRef.current * 2);
      gaAnswer(true, oralTag(cur));
      gaBonus(gained);
      comboRef.current += 1;
      setCombo(comboRef.current);
      setCorrectCount((c) => c + 1);
      setFlash('ok');
      bump('+' + gained);
      setTip('并网成功！⚡ 连对 ' + comboRef.current + ' 题，电网更亮了。');
      try {
        sfxCorrect();
        navigator.vibrate?.(30);
      } catch {
        /* 没有震动/音效也照样能玩 */
      }
      nextQ();
    } else {
      // 答错：断连击，题回队尾，当场重学会
      gaAnswer(false, oralTag(cur));
      comboRef.current = 0;
      setCombo(0);
      setWrongCount((w) => w + 1);
      setFlash('bad');
      pendingRef.current.push(cur);
      setTip(
        '漏电了！这道题排到队尾（' + pendingRef.current.length + ' 道错题待重做），等会儿再来找它。'
      );
      try {
        sfxWrong();
        navigator.vibrate?.([40, 40, 40]);
      } catch {
        /* 静默降级 */
      }
      nextQ();
    }
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setFlash(null);
      flashTimerRef.current = null;
    }, 260);
  }

  function press(k: string) {
    if (overRef.current) return;
    if (k === '退') {
      const next = inputRef.current.slice(0, -1);
      inputRef.current = next;
      setInput(next);
      return;
    }
    if (k === '✓') {
      submit();
      return;
    }
    // 最多 4 位数（50×9=450，口算范围足够）
    if (inputRef.current.length >= 4) return;
    sfxClick();
    const next = inputRef.current + k;
    inputRef.current = next;
    setInput(next);
  }

  const pips = Math.min(PIPS, combo);
  const charged = pips >= PIPS;
  const timePct = Math.max(0, Math.min(100, Math.round((left / TOTAL_SECONDS) * 100)));
  const levelName = lv === 0 ? '10 以内加法' : lv === 1 ? '20 以内加减' : '50 以内加减 + 乘法口诀';

  return (
    <div
      data-testid="oral-master"
      className="mx-auto w-full max-w-lg select-none rounded-3xl p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3"
      style={{ background: 'radial-gradient(120% 100% at 50% 0%, #12314d, #0c1b2e 55%, #060c16)' }}
    >
      {/* ── HUD ─────────────────────────────────────── */}
      <div
        data-testid="ga-hud"
        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-white/10 px-3 py-2 text-white"
      >
        <div className="flex items-center gap-1.5 text-xs font-black">
          <span className="text-base">🔋</span>
          <span>电量</span>
          <span data-testid="oral-battery" className="tabular-nums text-amber-300">
            {Math.round(ga.battery * 10) / 10}
          </span>
        </div>
        <div className="text-xs font-black">
          连对{' '}
          <span data-testid="oral-streak" data-count={combo} className="tabular-nums text-cyan-300">
            {combo}
          </span>
        </div>
        <div className="text-xs font-black">
          对{' '}
          <span
            data-testid="oral-correct"
            data-count={correctCount}
            className="tabular-nums text-emerald-300"
          >
            {correctCount}
          </span>{' '}
          · 错{' '}
          <span
            data-testid="oral-wrong"
            data-count={wrongCount}
            className="tabular-nums text-rose-300"
          >
            {wrongCount}
          </span>
        </div>
        <div className="text-xs font-black">
          ⏱️{' '}
          <span
            data-testid="oral-timer"
            data-count={left}
            className={(left <= 10 ? 'text-rose-300' : 'text-amber-200') + ' tabular-nums'}
          >
            {left}s
          </span>
        </div>
        <div data-testid="oral-score" className="tabular-nums text-sm font-black text-amber-200">
          积分 {ga.score}
        </div>
      </div>

      <div
        data-testid="oral-timebar"
        data-count={left}
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10"
      >
        <div
          className={
            'h-full rounded-full transition-[width] duration-1000 ease-linear ' +
            (left <= 10 ? 'bg-rose-400' : 'bg-cyan-300')
          }
          style={{ width: timePct + '%' }}
        />
      </div>

      {/* ── 发电机：连对点亮能量灯，满 5 格过载 ─────────── */}
      <div
        data-testid="oral-generator"
        data-charged={charged ? 1 : 0}
        className={
          'mt-2 rounded-2xl p-2.5 text-center ring-1 transition ' +
          (charged ? 'bg-amber-300/15 ring-amber-300/60' : 'bg-white/5 ring-white/10')
        }
      >
        <div className="flex items-center justify-center gap-2">
          <span aria-hidden className={'text-2xl ' + (charged ? 'inline-block animate-spin' : '')}>
            ⚙️
          </span>
          <div
            data-testid="oral-pips"
            data-count={pips}
            data-charged={charged ? 1 : 0}
            className="flex items-center gap-1.5"
          >
            {Array.from({ length: PIPS }, (_, i) => (
              <span
                key={i}
                data-testid={'oral-pip-' + i}
                data-lit={i < pips ? 1 : 0}
                className={
                  'h-3 w-6 rounded-full transition ' +
                  (i < pips
                    ? charged
                      ? 'bg-amber-300 shadow-[0_0_8px_#fcd34d]'
                      : 'bg-cyan-300'
                    : 'bg-white/15')
                }
              />
            ))}
          </div>
          <span aria-hidden className={'text-2xl ' + (charged ? 'inline-block animate-spin' : '')}>
            ⚙️
          </span>
        </div>
        <p
          data-testid="oral-tip"
          key={tip}
          className="mt-1 text-[11px] font-bold leading-relaxed text-cyan-100/85"
        >
          {tip}
        </p>
      </div>

      {/* ── 题目卡 ───────────────────────────────────── */}
      <div
        data-testid="oral-card"
        data-ready={ready ? '1' : '0'}
        data-flash={flash ?? 'idle'}
        className={
          'relative mt-2 rounded-2xl bg-[#f7f2e4] p-3 text-[#102030] shadow-lg transition ' +
          (flash === 'ok'
            ? 'scale-[1.01] ring-4 ring-emerald-400'
            : flash === 'bad'
              ? 'animate-[mokoShake_0.4s_ease-in-out] ring-4 ring-rose-400'
              : 'ring-1 ring-white/20')
        }
      >
        <div className="flex items-center justify-between gap-2 text-[11px] font-black text-[#5b6b7a]">
          <span>口算电站 · 第 {correctCount + wrongCount + 1} 题</span>
          <span className="rounded-full bg-[#102030] px-2 py-0.5 text-[10px] text-amber-200">
            {levelName}
          </span>
        </div>
        <div
          data-testid="oral-question"
          className="mt-1 text-center text-4xl font-black tracking-wide tabular-nums"
        >
          {q.prompt} ={' '}
          <span
            data-testid="oral-answer"
            data-length={input.length}
            className="inline-block min-w-[2ch] rounded-lg bg-[#102030] px-2 text-amber-200 tabular-nums"
          >
            {input || '?'}
          </span>
        </div>
        <p className="mt-1 text-center text-[11px] font-bold text-[#5b6b7a]">
          敲出答案再按 ✓ 并网
          {pendingCount > 0 ? ' · 队尾还有 ' + pendingCount + ' 道错题待重做' : ''}
        </p>
        {pop && (
          <span
            key={pop.key}
            data-testid="oral-pop"
            className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-600 px-2.5 py-0.5 text-sm font-black text-white shadow"
          >
            {pop.text}
          </span>
        )}
      </div>

      {/* ── 数字键盘 ─────────────────────────────────── */}
      <div
        data-testid="oral-pad"
        data-over={over ? 1 : 0}
        className="mt-2 grid grid-cols-3 gap-1.5"
      >
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            data-testid={keyId(k)}
            data-key={k}
            disabled={over}
            onClick={() => press(k)}
            className={
              'h-14 rounded-2xl text-2xl font-black transition active:translate-y-0.5 active:shadow-none disabled:opacity-40 ' +
              (k === '✓'
                ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-white shadow-[0_3px_0_#065f46]'
                : k === '退'
                  ? 'bg-white/15 text-cyan-100 shadow-[0_3px_0_#1e3a5f]'
                  : 'bg-gradient-to-b from-[#e6f6ff] to-[#9fd4ef] text-[#0c2238] shadow-[0_3px_0_#4f8fb5]')
            }
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}
