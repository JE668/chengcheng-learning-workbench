'use client';

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { nowMs, timeSeed } from '@/lib/ga-engine';
import {
  buildShopRun,
  HANZI_BASE_SCORE,
  HANZI_BONUS_PER_STREAK,
  HANZI_LEVELS,
  HANZI_WIN_LANTERN_BONUS,
  leftPart,
  normalizeHanziLevel,
  rightPart,
  type ShopRound,
  radicalTag,
} from '@/lib/game-rules/hanzi-signshop';
import { readFocusTag } from '@/lib/game-focus';

/** 首帧/无种子时的占位局（固定种子，保证 SSR 与客户端首帧一致）。 */
const PREVIEW_SEED = 20261213;

/** 楷体优先，缺字时回退到系统宋体/衬线体。 */
const KAI: CSSProperties = {
  fontFamily: 'var(--font-kai, Kaiti SC), STKaiti, KaiTi, Songti SC, serif',
};

/** 固定星点：不随机，SSR 与客户端首帧一致。 */
const STARS: { left: string; top: string; size: number; opacity: number; delay: string }[] = [
  { left: '4%', top: '6%', size: 3, opacity: 0.8, delay: '0s' },
  { left: '12%', top: '16%', size: 2, opacity: 0.55, delay: '0.4s' },
  { left: '21%', top: '4%', size: 2, opacity: 0.7, delay: '0.9s' },
  { left: '33%', top: '11%', size: 3, opacity: 0.5, delay: '0.2s' },
  { left: '44%', top: '5%', size: 2, opacity: 0.75, delay: '1.1s' },
  { left: '56%', top: '13%', size: 2, opacity: 0.5, delay: '0.6s' },
  { left: '66%', top: '4%', size: 3, opacity: 0.7, delay: '1.4s' },
  { left: '78%', top: '10%', size: 2, opacity: 0.6, delay: '0.3s' },
  { left: '90%', top: '3%', size: 2, opacity: 0.8, delay: '0.8s' },
  { left: '8%', top: '26%', size: 2, opacity: 0.4, delay: '1.2s' },
  { left: '94%', top: '22%', size: 3, opacity: 0.45, delay: '0.5s' },
  { left: '71%', top: '21%', size: 2, opacity: 0.4, delay: '1.6s' },
];

type Phase = 'choose' | 'wrong' | 'ok' | 'won' | 'lost';
type FeedbackKind = 'ok' | 'wrong' | 'timeout';

interface Feedback {
  kind: FeedbackKind;
  text: string;
}

const FEEDBACK_ICON: Record<FeedbackKind, string> = { ok: '✅', wrong: '💡', timeout: '⏳' };

/** 纸面空槽 / 已放部件时的样式。 */
function slotCls(filled: boolean): string {
  return (
    'flex h-14 w-14 items-center justify-center rounded-xl border-2 border-dashed text-4xl font-black leading-none sm:h-16 sm:w-16 sm:text-5xl ' +
    (filled
      ? 'border-[#a66a2e] bg-white/60 text-[#3b2212] shadow-inner'
      : 'border-[#a66a2e]/45 bg-black/[0.05] text-[#a66a2e]/50')
  );
}

export interface HanziSignshopProps {
  onFinish: (score: number) => void;
  level?: number;
}

/**
 * 「识字招牌铺」：看订单 → 左架选管意思的偏旁 → 右架选管读音的部件 → 刷墨挂牌。
 * 每挂错一块熄一盏灯笼；灯笼熄完即收摊，挂满订单上的全部招牌即开张成功。
 * 规则/出题在 @/lib/game-rules/hanzi-signshop，服务端用同一份规则重放校验。
 */
export default function HanziSignshop({ onFinish, level = 1 }: HanziSignshopProps) {
  const lv = normalizeHanziLevel(level);
  const cfg = HANZI_LEVELS[lv - 1];

  const run = useGaRun({
    gameId: 'hanzi-signshop',
    maxBattery: cfg.lanterns,
    regen: 1,
    base: HANZI_BASE_SCORE,
    bonusPerStreak: HANZI_BONUS_PER_STREAK,
    onFinish,
  });

  // 渲染用的 state（首帧用固定种子的占位局；挂载后换成 URL / 服务端种子）
  const [rounds, setRounds] = useState<ShopRound[]>(() =>
    buildShopRun(PREVIEW_SEED, lv, readFocusTag())
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('choose');
  const [pickedLeft, setPickedLeft] = useState<string | null>(null);
  const [pickedRight, setPickedRight] = useState<string | null>(null);
  const [lanterns, setLanterns] = useState(cfg.lanterns);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [patiencePct, setPatiencePct] = useState(100);
  const [pop, setPop] = useState<{ delta: number; key: number } | null>(null);

  // 事件/定时器里读的同步镜像（避免闭包读旧值）
  const roundsRef = useRef<ShopRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const phaseRef = useRef<Phase>('choose');
  const pickedLeftRef = useRef<string | null>(null);
  const pickedRightRef = useRef<string | null>(null);
  const lanternsRef = useRef(cfg.lanterns);
  const patienceEndRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const popSeqRef = useRef(0);
  const finishedRef = useRef(false);
  const timeoutRef = useRef<() => void>(() => {});

  function goPhase(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  /** 登记一个可统一清理的延时任务。 */
  function later(fn: () => void, ms: number) {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((x) => x !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }

  /** 重新开始给当前这一单计时（满格 100%）。 */
  function resetPatience() {
    patienceEndRef.current = nowMs() + cfg.patienceMs;
    setPatiencePct(100);
  }

  /** 复盘用题型标签：拿当前这一单的偏旁，错单和成单都带上。 */
  function currentRadicalTag(): string {
    const r = roundsRef.current[roundIdxRef.current];
    return r ? radicalTag(r.word) : '偏旁';
  }

  /** 答错 / 超时的统一出口：记一次流水 + 熄一盏灯笼；灯笼归零即收摊。 */
  function applyWrong(action: unknown[], text: string, kind: FeedbackKind) {
    if (phaseRef.current !== 'choose') return;
    goPhase('wrong');
    recordGameAction(action);
    run.answer(false, currentRadicalTag());
    try {
      sfxWrong();
      if (typeof navigator.vibrate === 'function') navigator.vibrate([40, 40, 40]);
    } catch {
      /* 声音/震动在部分环境不可用，不影响玩法 */
    }
    const remain = Math.max(0, lanternsRef.current - 1);
    lanternsRef.current = remain;
    setLanterns(remain);
    pickedLeftRef.current = null;
    pickedRightRef.current = null;
    setPickedLeft(null);
    setPickedRight(null);
    setFeedback({ kind, text });
    popSeqRef.current += 1;
    setPop({ delta: -1, key: popSeqRef.current });
    if (remain <= 0) {
      goPhase('lost');
      if (!finishedRef.current) {
        finishedRef.current = true;
        later(() => run.finish(), 1700);
      }
      return;
    }
    later(() => {
      if (phaseRef.current !== 'wrong') return;
      setFeedback(null);
      setPop(null);
      goPhase('choose');
      resetPatience();
    }, 1300);
  }
  /** 客人等不及了：等同于一次答错（提交 ['timeout','timeout'] 让服务端账本对得上）。 */
  function handleTimeout() {
    if (phaseRef.current !== 'choose') return;
    const round = roundsRef.current[roundIdxRef.current];
    if (!round) return;
    applyWrong(
      ['timeout', 'timeout'],
      '客人等不及啦，灯笼熄了一盏……看准偏旁和部件，下次快一点哦！',
      'timeout'
    );
  }

  function pickLeft(id: string) {
    if (phaseRef.current !== 'choose') return;
    const next = pickedLeftRef.current === id ? null : id;
    pickedLeftRef.current = next;
    setPickedLeft(next);
    sfxClick();
  }

  function pickRight(id: string) {
    if (phaseRef.current !== 'choose') return;
    const next = pickedRightRef.current === id ? null : id;
    pickedRightRef.current = next;
    setPickedRight(next);
    sfxClick();
  }

  /** 刷墨挂牌：选齐两件部件后才可触发。 */
  function submit() {
    if (phaseRef.current !== 'choose') return;
    const L = pickedLeftRef.current;
    const R = pickedRightRef.current;
    if (!L || !R) return;
    const round = roundsRef.current[roundIdxRef.current];
    if (!round) return;
    const word = round.word;
    const lp = leftPart(word.left);
    const rp = rightPart(word.right);
    recordGameAction([L, R]);
    if (L === word.left && R === word.right) {
      goPhase('ok');
      const delta = run.answer(true, currentRadicalTag());
      popSeqRef.current += 1;
      setPop({ delta, key: popSeqRef.current });
      try {
        sfxCorrect();
        if (typeof navigator.vibrate === 'function') navigator.vibrate(25);
      } catch {
        /* 同上 */
      }
      setFeedback({
        kind: 'ok',
        text:
          (lp ? lp.glyph : '') +
          ' 管意思 ＋ ' +
          (rp ? rp.glyph : '') +
          ' 管读音 ＝ ' +
          word.char +
          '！',
      });
      const remain = lanternsRef.current;
      const isLast = roundIdxRef.current + 1 >= roundsRef.current.length;
      if (isLast) {
        later(() => {
          if (phaseRef.current !== 'ok') return;
          goPhase('won');
          try {
            sfxStar();
          } catch {
            /* 同上 */
          }
          if (!finishedRef.current) {
            finishedRef.current = true;
            run.bonus(remain * HANZI_WIN_LANTERN_BONUS);
            run.finish();
          }
        }, 1700);
      } else {
        later(() => {
          if (phaseRef.current !== 'ok') return;
          const nextIdx = roundIdxRef.current + 1;
          roundIdxRef.current = nextIdx;
          setRoundIdx(nextIdx);
          pickedLeftRef.current = null;
          pickedRightRef.current = null;
          setPickedLeft(null);
          setPickedRight(null);
          setFeedback(null);
          setPop(null);
          goPhase('choose');
          resetPatience();
        }, 1500);
      }
      return;
    }
    let text: string;
    if (L !== word.left && R !== word.right) {
      text =
        '偏旁和部件都差一点：' +
        word.phrase +
        '和' +
        (lp ? lp.meaning : '它的意思') +
        '有关，读音是 ' +
        word.pinyin +
        '，再试一次！';
    } else if (L !== word.left) {
      text =
        '右边管读音的部件找对啦！可是「' +
        word.phrase +
        '」和' +
        (lp ? lp.meaning : '它的意思') +
        '有关，左边的偏旁再想想～';
    } else {
      text = '左边的偏旁找对啦！这个字读 ' + word.pinyin + '，右边管读音的部件再选选～';
    }
    applyWrong([L, R], text, 'wrong');
  }

  // 挂载后只跑一次：读种子 → 生成这一局的订单 → 归零计时与 run。
  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('hanzi-signshop') ?? timeSeed();
    const next = buildShopRun(seed, lv, readFocusTag());
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    setRoundIdx(0);
    pickedLeftRef.current = null;
    pickedRightRef.current = null;
    setPickedLeft(null);
    setPickedRight(null);
    lanternsRef.current = cfg.lanterns;
    setLanterns(cfg.lanterns);
    setFeedback(null);
    setPop(null);
    goPhase('choose');
    resetPatience();
    run.reset();
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  });

  // 每帧渲染后把最新的超时处理函数交给计时器（计时器只读 ref）。
  useEffect(() => {
    timeoutRef.current = handleTimeout;
  });

  // 选部件阶段的限时条：每 100ms 读截止时间算百分比；归零只触发一次超时处理。
  useEffect(() => {
    if (phase !== 'choose') return;
    const total = cfg.patienceMs;
    const id = window.setInterval(() => {
      const left = patienceEndRef.current - nowMs();
      setPatiencePct(Math.max(0, Math.min(100, Math.round((left / total) * 100))));
      if (left <= 0) {
        window.clearInterval(id);
        timeoutRef.current();
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, roundIdx, cfg.patienceMs]);

  // ── 渲染派生值（只读 state，不读 ref，保证纯度）────────────────────────
  const round = rounds[Math.min(roundIdx, rounds.length - 1)];
  const word = round.word;
  const pickedLeftObj = pickedLeft ? leftPart(pickedLeft) : undefined;
  const pickedRightObj = pickedRight ? rightPart(pickedRight) : undefined;
  const bothPicked = Boolean(pickedLeftObj && pickedRightObj);
  const showSolved = phase === 'ok' || phase === 'won' || phase === 'lost';
  const doneCount = roundIdx + (phase === 'ok' || phase === 'won' ? 1 : 0);
  const landedLeft = pickedLeftObj ?? leftPart(word.left);
  const landedRight = pickedRightObj ?? rightPart(word.right);
  const showSeal = phase === 'ok' || phase === 'won';
  const leftOpts = round.leftOptions;
  const rightOpts = round.rightOptions;
  const leftCols =
    leftOpts.length >= 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : leftOpts.length === 3
        ? 'grid-cols-2 sm:grid-cols-3'
        : 'grid-cols-2';
  const rightCols = rightOpts.length >= 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2';

  let boardCls =
    'border-[#8a5a2d] bg-gradient-to-b from-[#f8dcae] via-[#efc687] to-[#dba55e] text-[#3b2212] shadow-[0_6px_0_#8a5a2d]';
  if (showSolved) {
    boardCls =
      'border-[#c9882c] bg-gradient-to-b from-[#fff7d6] via-[#ffe9a8] to-[#f3c76a] text-[#3b2212] shadow-[0_6px_0_#8a5a2d,0_0_46px_rgba(253,230,138,0.35)]';
  } else if (phase === 'wrong') {
    boardCls =
      'border-rose-500 bg-gradient-to-b from-[#f8dcae] via-[#efc687] to-[#dba55e] text-[#3b2212] shadow-[0_6px_0_#8a5a2d,0_0_0_4px_rgba(244,63,94,0.25)]';
  }

  const tip =
    phase === 'choose'
      ? bothPicked
        ? '选好啦！点下面的「刷墨挂牌」开张！'
        : '左边选一个管意思的偏旁，右边选一个管读音的部件。'
      : phase === 'ok'
        ? '招牌挂上去啦，下一单马上来……'
        : phase === 'wrong'
          ? '灯笼又暗了一点儿，再看一遍订单～'
          : phase === 'lost'
            ? '本局收摊，看看正确写法再来一次！'
            : '收摊啦！';
  return (
    <div
      data-testid="hanzi-signshop"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#180d2b] text-white"
    >
      {/* 夜空：静态星点（全部确定值） */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#4a2a72_0%,#2a1746_46%,#170c2a_100%)]" />
        {STARS.map((s, i) => (
          <span
            key={i}
            className="absolute rounded-full bg-amber-100 animate-[mokoBounce_3.2s_ease-in-out_infinite]"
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

      {/* 手机端底部导航是 fixed 层，木架要留出让位，否则点不到 */}
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        {/* HUD：档位 / 灯笼 / 连对 / 招牌进度 / 铜钱 */}
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div data-testid="lanterns" data-count={lanterns} className="flex items-center gap-2">
            <span className="whitespace-nowrap rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-amber-200/25">
              {cfg.title}
            </span>
            <div className="flex items-end gap-0.5">
              {Array.from({ length: cfg.lanterns }).map((_, i) => (
                <span
                  key={i}
                  className={
                    'text-xl leading-none transition-all sm:text-2xl ' +
                    (i < lanterns
                      ? 'drop-shadow-[0_0_10px_rgba(251,113,60,0.7)] animate-[mokoBounce_2.8s_ease-in-out_infinite]'
                      : 'opacity-25 grayscale')
                  }
                  style={{ animationDelay: i * 0.35 + 's' }}
                >
                  🏮
                </span>
              ))}
            </div>
            <span className="text-[11px] font-black text-amber-100/80">
              灯笼 <span className="tabular-nums text-amber-200">{lanterns}</span>/{cfg.lanterns}
            </span>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3">
            {run.streak >= 2 && (
              <span className="rounded-full bg-orange-500/25 px-2 py-0.5 text-[11px] font-black text-orange-200 ring-1 ring-orange-300/30">
                🔥 连对 {run.streak}
              </span>
            )}
            <span className="text-[11px] font-black text-white/70">
              招牌{' '}
              <span data-testid="signboard-count" className="tabular-nums text-amber-200">
                {doneCount}
              </span>
              /{rounds.length}
            </span>
            <span
              data-testid="hanzi-score"
              className="relative flex items-center gap-1 rounded-full bg-amber-300/15 px-2.5 py-1 text-sm font-black text-amber-100 ring-1 ring-amber-200/30"
            >
              <span aria-hidden="true">🪙</span>
              <span className="tabular-nums">{run.score}</span>
              {pop && (
                <span
                  key={pop.key}
                  className={
                    'pointer-events-none absolute -top-4 right-0 whitespace-nowrap text-xs font-black animate-[fadeUp_0.8s_ease-out_both] ' +
                    (pop.delta > 0 ? 'text-emerald-300' : 'text-rose-300')
                  }
                >
                  {pop.delta > 0 ? '+' + pop.delta : '灯笼 -1'}
                </span>
              )}
            </span>
          </div>
        </div>

        {/* 招牌街：已挂好的招牌逐块点亮 */}
        <div
          className="mb-1.5 flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-amber-200/10 bg-[#2a163f]/70 px-2.5 py-1.5"
          aria-label="招牌街"
        >
          <span className="mr-0.5 shrink-0 text-[10px] font-black tracking-widest text-amber-200/70">
            招牌街
          </span>
          {rounds.map((r, i) => {
            const hung = i < doneCount;
            const justHung = hung && i === doneCount - 1;
            return (
              <span
                key={i}
                className={
                  'flex h-7 min-w-7 shrink-0 items-center justify-center rounded-md border px-1 text-base font-black leading-none transition-all ' +
                  (hung
                    ? 'border-amber-900/50 bg-gradient-to-b from-[#ffe3a9] to-[#e0aa5e] text-[#3f2412] shadow-[0_2px_0_#7a4a1e] ' +
                      (justHung ? 'animate-[celebratePop_0.5s_ease-out]' : '')
                    : 'border-dashed border-white/15 bg-white/[0.04] text-white/25')
                }
                style={KAI}
              >
                {hung ? r.word.char : '·'}
              </span>
            );
          })}
        </div>

        {/* 顾客与订单气泡 */}
        <div className="mb-1.5 flex items-stretch gap-2.5">
          <div className="relative flex w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-white/10 py-1.5 ring-1 ring-white/10 sm:w-20">
            <span
              key={roundIdx}
              className="text-4xl drop-shadow animate-[celebratePop_0.45s_ease-out] sm:text-5xl"
            >
              {word.customerEmoji}
            </span>
            <span className="mt-1 max-w-full truncate px-1 text-[10px] font-black text-amber-100/85">
              {word.customerName}
            </span>
          </div>
          <div className="relative flex-1 rounded-2xl rounded-tl-sm bg-[#fff6e4] px-3.5 py-2 text-[#4a2c15] shadow-[0_3px_0_rgba(0,0,0,0.25)]">
            <span
              aria-hidden="true"
              className="absolute -left-1.5 top-3 h-3 w-3 rotate-45 rounded-sm bg-[#fff6e4]"
            />
            <p className="relative text-sm font-black leading-snug sm:text-base">
              {word.orderLine}
            </p>
            <div className="relative mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span
                className="rounded-md bg-[#4a2c15] px-1.5 py-0.5 text-[11px] font-black leading-none text-amber-100"
                style={KAI}
              >
                {word.pinyin}
              </span>
              <span className="text-[11px] font-bold text-[#7a5230]">「{word.phrase}」</span>
              {phase === 'choose' ? (
                <span className="ml-auto flex items-center gap-1 text-[10px] font-black text-[#7a5230]">
                  <span aria-hidden="true">⏳</span>
                  <span
                    role="progressbar"
                    aria-label="客人耐心"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={patiencePct}
                    className="relative block h-2 w-16 overflow-hidden rounded-full bg-[#e7cba0] sm:w-24"
                  >
                    <span
                      className={
                        'absolute inset-y-0 left-0 rounded-full ' +
                        (patiencePct < 30
                          ? 'bg-rose-500'
                          : patiencePct < 60
                            ? 'bg-amber-500'
                            : 'bg-emerald-500')
                      }
                      style={{ width: patiencePct + '%' }}
                    />
                  </span>
                </span>
              ) : (
                <span className="ml-auto rounded-full bg-[#4a2c15]/10 px-2 py-0.5 text-[10px] font-black text-[#7a5230]">
                  {phase === 'ok' || phase === 'won'
                    ? '招牌已挂好 ✓'
                    : phase === 'lost'
                      ? '已收摊'
                      : '再想想…'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 工作台：遮阳篷 + 吊绳 + 纸面招牌 */}
        <div className="relative flex flex-col items-center">
          <div
            aria-hidden="true"
            className="relative z-10 -mb-1 h-3 w-44 rounded-t-[1rem] bg-[repeating-linear-gradient(90deg,#fb923c_0_12px,#fff1d6_12px_24px)] shadow-sm sm:w-60"
          />
          <div aria-hidden="true" className="flex w-52 justify-between px-3 sm:w-72">
            <span className="h-3 w-0.5 bg-amber-200/50" />
            <span className="h-3 w-0.5 bg-amber-200/50" />
          </div>

          <div
            data-testid="sign-board"
            aria-live="polite"
            className={
              'relative w-full max-w-md rounded-2xl border-[3px] px-3 pb-1.5 pt-2 transition-colors ' +
              (phase === 'wrong' ? 'animate-[mokoShake_0.4s_ease-in-out] ' : '') +
              boardCls
            }
          >
            <span
              aria-hidden="true"
              className="absolute left-2 top-2 h-1.5 w-1.5 rounded-full bg-[#8a5a2d]/50"
            />
            <span
              aria-hidden="true"
              className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#8a5a2d]/50"
            />
            <span
              aria-hidden="true"
              className="absolute bottom-2 left-2 h-1.5 w-1.5 rounded-full bg-[#8a5a2d]/50"
            />
            <span
              aria-hidden="true"
              className="absolute bottom-2 right-2 h-1.5 w-1.5 rounded-full bg-[#8a5a2d]/50"
            />

            {showSeal && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -top-3 z-10 flex h-12 w-12 rotate-[10deg] items-center justify-center rounded-full border-[3px] border-[#c0392b] bg-[#fff3d6]/85 text-[11px] font-black leading-none tracking-wider text-[#c0392b] shadow-sm animate-[celebratePop_0.5s_ease-out_both]"
                style={KAI}
              >
                招牌
              </span>
            )}
            {phase === 'ok' && (
              <>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-5 top-3 text-lg text-amber-500 animate-[mokoBounce_0.9s_ease-in-out_infinite]"
                >
                  ✦
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-6 right-7 text-sm text-amber-500 animate-[mokoBounce_1.1s_ease-in-out_infinite]"
                >
                  ✦
                </span>
              </>
            )}

            {showSolved ? (
              <div
                key={'solved-' + roundIdx}
                className="flex flex-col items-center gap-1 py-1.5 animate-[celebratePop_0.5s_ease-out]"
              >
                <span
                  className="text-5xl font-black leading-none text-[#3b2212] drop-shadow-[0_2px_0_rgba(255,255,255,0.55)] sm:text-6xl"
                  style={KAI}
                >
                  {word.char}
                </span>
                <span className="text-center text-[11px] font-black leading-snug text-[#7a5230] sm:text-xs">
                  {landedLeft ? landedLeft.glyph : ''} 管意思 ＋{' '}
                  {landedRight ? landedRight.glyph : ''} 管读音 ＝ {word.char} · {word.pinyin}
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-3 pb-1 pt-2">
                <div className="flex flex-col items-center gap-1">
                  <div className={slotCls(Boolean(pickedLeftObj))} style={KAI}>
                    {pickedLeftObj ? pickedLeftObj.glyph : '？'}
                  </div>
                  <span className="max-w-[6.5rem] text-center text-[10px] font-black leading-tight text-[#7a5230]">
                    {pickedLeftObj
                      ? pickedLeftObj.name + ' · ' + pickedLeftObj.hint
                      : '偏旁 · 管意思'}
                  </span>
                </div>
                <span aria-hidden="true" className="pb-5 text-2xl font-black text-[#8a5a2d]">
                  ＋
                </span>
                <div className="flex flex-col items-center gap-1">
                  <div className={slotCls(Boolean(pickedRightObj))} style={KAI}>
                    {pickedRightObj ? pickedRightObj.glyph : '？'}
                  </div>
                  <span className="max-w-[6.5rem] text-center text-[10px] font-black leading-tight text-[#7a5230]">
                    {pickedRightObj
                      ? pickedRightObj.glyph + ' · 读 ' + pickedRightObj.pin
                      : '部件 · 管读音'}
                  </span>
                </div>
              </div>
            )}

            <div className="mt-1 flex min-h-[2rem] items-center justify-center px-1 text-center">
              {feedback ? (
                <p
                  role="status"
                  className={
                    'text-xs font-black leading-snug sm:text-sm ' +
                    (feedback.kind === 'ok' ? 'text-emerald-800' : 'text-rose-700')
                  }
                >
                  {FEEDBACK_ICON[feedback.kind]} {feedback.text}
                </p>
              ) : (
                <p className="text-[11px] font-bold leading-snug text-[#8a5a2d] sm:text-xs">
                  {tip}
                </p>
              )}
            </div>
          </div>

          {/* 刷墨挂牌按钮 / 操作提示 */}
          <div className="mt-2 flex h-10 w-full max-w-md items-center justify-center">
            {phase === 'choose' && bothPicked ? (
              <button
                data-testid="brush-btn"
                type="button"
                onClick={submit}
                className="rounded-full border-2 border-amber-200 bg-gradient-to-b from-amber-300 to-orange-500 px-6 py-1.5 text-sm font-black text-[#3b1f12] sm:text-base shadow-[0_5px_0_#9a3412] transition-transform animate-[celebratePop_0.35s_ease-out] active:translate-y-1 active:shadow-[0_1px_0_#9a3412] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                🖌 刷墨挂牌
              </button>
            ) : (
              <p className="text-[11px] font-bold text-amber-100/70">
                {phase === 'choose' ? '① 左架选偏旁　② 右架选部件　③ 刷墨挂牌' : tip}
              </p>
            )}
          </div>
        </div>

        {/* 两排木架：左「管意思」偏旁 / 右「管读音」部件 */}
        <div className="mt-0.5 grid grid-cols-2 gap-2">
          <div
            data-testid="left-rack"
            role="group"
            aria-label="左架：管意思的偏旁"
            className="rounded-2xl bg-[#3a1f1a]/90 p-1.5 shadow-[inset_0_2px_6px_rgba(0,0,0,0.35)] ring-1 ring-amber-900/60"
          >
            <p className="mb-1 flex items-center gap-1 text-[11px] font-black leading-none text-amber-200 sm:text-xs">
              <span aria-hidden="true">👈</span>管意思
              <span className="font-bold text-amber-200/60">· 偏旁</span>
            </p>
            <div className={'grid gap-1.5 ' + leftCols}>
              {leftOpts.map((opt, idx) => {
                const selected = pickedLeft === opt.id;
                const span2 = leftOpts.length === 3 && idx === 2 ? 'col-span-2 sm:col-span-1' : '';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={'left-option-' + opt.id}
                    aria-pressed={selected}
                    disabled={phase !== 'choose'}
                    onClick={() => pickLeft(opt.id)}
                    className={
                      'flex flex-col items-center justify-center rounded-xl border px-1 pb-1 pt-1.5 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-1 focus-visible:ring-offset-[#3a1f1a] disabled:cursor-default ' +
                      span2 +
                      ' ' +
                      (selected
                        ? '-translate-y-1 border-amber-200 bg-gradient-to-b from-[#fff7d6] to-[#fde047] text-[#3b1f12] shadow-[0_6px_0_#b45309,0_0_0_3px_rgba(252,211,77,0.4)]'
                        : 'border-[#c99a5b] bg-gradient-to-b from-[#fff3dc] to-[#f2d3a0] text-[#4a2a16] shadow-[0_4px_0_#8a5a2d] hover:-translate-y-0.5 enabled:active:translate-y-0.5 enabled:active:shadow-[0_2px_0_#8a5a2d]') +
                      (!selected && phase !== 'choose' ? ' opacity-60' : '')
                    }
                  >
                    <span className="text-2xl font-black leading-none sm:text-3xl" style={KAI}>
                      {opt.glyph}
                    </span>
                    <span className="mt-0.5 text-[10px] font-black leading-tight sm:text-[11px]">
                      {opt.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div
            data-testid="right-rack"
            role="group"
            aria-label="右架：管读音的部件"
            className="rounded-2xl bg-[#1f2a4a]/90 p-1.5 shadow-[inset_0_2px_6px_rgba(0,0,0,0.35)] ring-1 ring-indigo-900/60"
          >
            <p className="mb-1 flex items-center gap-1 text-[11px] font-black leading-none text-sky-200 sm:text-xs">
              <span aria-hidden="true">👉</span>管读音
              <span className="font-bold text-sky-200/60">· 部件</span>
            </p>
            <div className={'grid gap-1.5 ' + rightCols}>
              {rightOpts.map((opt, idx) => {
                const selected = pickedRight === opt.id;
                const span2 = rightOpts.length === 3 && idx === 2 ? 'col-span-2 sm:col-span-1' : '';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={'right-option-' + opt.id}
                    aria-pressed={selected}
                    disabled={phase !== 'choose'}
                    onClick={() => pickRight(opt.id)}
                    className={
                      'flex flex-col items-center justify-center rounded-xl border px-1 pb-1 pt-1.5 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-1 focus-visible:ring-offset-[#1f2a4a] disabled:cursor-default ' +
                      span2 +
                      ' ' +
                      (selected
                        ? '-translate-y-1 border-sky-200 bg-gradient-to-b from-[#eff6ff] to-[#7dd3fc] text-[#0c2c4a] shadow-[0_6px_0_#0369a1,0_0_0_3px_rgba(125,211,252,0.4)]'
                        : 'border-[#93b4d8] bg-gradient-to-b from-[#eef6ff] to-[#c3ddf6] text-[#16324f] shadow-[0_4px_0_#4b6d94] hover:-translate-y-0.5 enabled:active:translate-y-0.5 enabled:active:shadow-[0_2px_0_#4b6d94]') +
                      (!selected && phase !== 'choose' ? ' opacity-60' : '')
                    }
                  >
                    <span className="text-2xl font-black leading-none sm:text-3xl" style={KAI}>
                      {opt.glyph}
                    </span>
                    <span className="mt-0.5 text-[10px] font-black leading-tight sm:text-[11px]">
                      {opt.pin}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 收摊 / 开张提示（短暂显示，随后由 GameShell 的结算卡接管） */}
      {(phase === 'won' || phase === 'lost') && (
        <div
          data-testid="hanzi-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#fff6e4] p-5 text-center text-[#4a2c15] shadow-2xl">
            <div className="text-5xl">{phase === 'won' ? '🏮🎉' : '🌙'}</div>
            <h3 className="mt-2 text-xl font-black">
              {phase === 'won' ? '整条街都亮起来啦！' : '灯笼全灭，今天收摊……'}
            </h3>
            <p className="mt-1.5 text-sm font-bold leading-relaxed text-[#7a5230]">
              {phase === 'won'
                ? '成功挂出 ' +
                  rounds.length +
                  ' 块招牌，还剩 ' +
                  lanterns +
                  ' 盏灯笼，奖励 +' +
                  lanterns * HANZI_WIN_LANTERN_BONUS +
                  ' 分！'
                : '已挂出 ' +
                  roundIdx +
                  ' 块招牌。看看「' +
                  word.char +
                  '」的偏旁和声旁，再来挑战一次吧！'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
