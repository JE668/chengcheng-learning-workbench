'use client';

import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  buildMoneyRun,
  formatFen,
  MONEY_BASE_SCORE,
  MONEY_BONUS_PER_STREAK,
  MONEY_LEVELS,
  MONEY_OPTIMAL_BONUS,
  MONEY_WIN_HEART_BONUS,
  normalizeMoneyLevel,
  type MoneyRound,
  moneyTag,
} from '@/lib/game-rules/money-shop';
import { readFocusTag } from '@/lib/game-focus';

/** 首帧/无种子时的占位局（固定种子，保证 SSR 与客户端首帧一致）。 */
const PREVIEW_SEED = 20261218;

/** 挂在店顶的灯泡：全部是确定值，SSR 与客户端首帧一致。 */
const BULBS: { left: string; delay: string }[] = [
  { left: '6%', delay: '0s' },
  { left: '18%', delay: '0.3s' },
  { left: '31%', delay: '0.6s' },
  { left: '44%', delay: '0.9s' },
  { left: '57%', delay: '1.2s' },
  { left: '70%', delay: '0.45s' },
  { left: '83%', delay: '0.75s' },
  { left: '94%', delay: '1.05s' },
];

type Phase = 'serve' | 'wrong' | 'ok' | 'won' | 'lost';

/** 钱箱里的三种硬币（分）。 */
const COIN_KEYS: { value: number; label: string; sub: string; cls: string }[] = [
  {
    value: 100,
    label: '1 元',
    sub: '硬币',
    cls: 'from-amber-200 via-yellow-300 to-amber-400 text-[#5a3a08] shadow-[0_4px_0_#a16207]',
  },
  {
    value: 50,
    label: '5 角',
    sub: '硬币',
    cls: 'from-slate-100 via-slate-200 to-slate-300 text-[#334155] shadow-[0_4px_0_#64748b]',
  },
  {
    value: 10,
    label: '1 角',
    sub: '硬币',
    cls: 'from-orange-200 via-amber-300 to-orange-400 text-[#5a3a08] shadow-[0_4px_0_#9a3412]',
  },
];

export interface MoneyShopProps {
  onFinish: (score: number) => void;
  level?: number;
}

/**
 * 「算术便利店」：顾客递来纸币 → 从钱箱取 1 元 / 5 角 / 1 角 硬币凑出找零。
 * 钱数对才算收下；档位越高，允许的硬币枚数越少（店长档必须最省）。
 * 好评掉光即打烊。规则/出题在 @/lib/game-rules/money-shop，服务端用同一份规则重放校验。
 */
export default function MoneyShop({ onFinish, level = 1 }: MoneyShopProps) {
  const lv = normalizeMoneyLevel(level);
  const cfg = MONEY_LEVELS[lv - 1];

  const run = useGaRun({
    gameId: 'money-shop',
    maxBattery: cfg.hearts,
    regen: 0,
    base: MONEY_BASE_SCORE,
    bonusPerStreak: MONEY_BONUS_PER_STREAK,
    onFinish,
  });

  // 渲染用 state（首帧用固定种子的占位局；挂载后换成 URL / 服务端种子）
  const [rounds, setRounds] = useState<MoneyRound[]>(() =>
    buildMoneyRun(PREVIEW_SEED, lv, readFocusTag())
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('serve');
  const [purse, setPurse] = useState<number[]>([]);
  const [hearts, setHearts] = useState(cfg.hearts);
  const [tip, setTip] = useState<string | null>(null);
  const [pop, setPop] = useState<{ delta: number; key: number } | null>(null);

  // 事件/定时器里读的同步镜像（避免闭包读旧值）
  const roundsRef = useRef<MoneyRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const phaseRef = useRef<Phase>('serve');
  const purseRef = useRef<number[]>([]);
  const heartsRef = useRef(cfg.hearts);
  const timersRef = useRef<number[]>([]);
  const popSeqRef = useRef(0);
  const finishedRef = useRef(false);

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

  function clearPurse() {
    purseRef.current = [];
    setPurse([]);
  }

  function addCoin(value: number) {
    if (phaseRef.current !== 'serve') return;
    const next = purseRef.current.concat([value]);
    purseRef.current = next;
    setPurse(next);
    sfxClick();
  }

  function removeCoin(index: number) {
    if (phaseRef.current !== 'serve') return;
    const next = purseRef.current.filter((_, i) => i !== index);
    purseRef.current = next;
    setPurse(next);
    sfxClick();
  }

  /** 收下找零：钱数对 + 枚数不超标才算这一单收好。 */
  function submit() {
    if (phaseRef.current !== 'serve') return;
    const round = roundsRef.current[roundIdxRef.current];
    if (!round) return;
    const coins = purseRef.current;
    if (coins.length === 0) return;
    const handed = coins.reduce((s, c) => s + c, 0);
    recordGameAction(coins.slice());

    if (handed === round.change && coins.length <= round.maxCoins) {
      goPhase('ok');
      const delta = run.answer(true, moneyTag(round));
      let shown = delta;
      if (coins.length === round.optimal) {
        run.bonus(MONEY_OPTIMAL_BONUS);
        shown += MONEY_OPTIMAL_BONUS;
      }
      popSeqRef.current += 1;
      setPop({ delta: shown, key: popSeqRef.current });
      try {
        sfxCorrect();
        if (typeof navigator.vibrate === 'function') navigator.vibrate(25);
      } catch {
        /* 声音/震动在部分环境不可用，不影响玩法 */
      }
      setTip(
        '找零 ' +
          formatFen(round.change) +
          ' 收好啦！' +
          coins.length +
          ' 枚硬币' +
          (coins.length === round.optimal ? '，最省！' : '。')
      );
      const isLast = roundIdxRef.current + 1 >= roundsRef.current.length;
      if (isLast) {
        const remain = heartsRef.current;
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
            run.bonus(remain * MONEY_WIN_HEART_BONUS);
            run.finish();
          }
        }, 1600);
      } else {
        later(() => {
          if (phaseRef.current !== 'ok') return;
          const nextIdx = roundIdxRef.current + 1;
          roundIdxRef.current = nextIdx;
          setRoundIdx(nextIdx);
          clearPurse();
          setTip(null);
          setPop(null);
          goPhase('serve');
        }, 1500);
      }
      return;
    }

    // 找错了：给出具体差在哪里，掉一颗好评
    goPhase('wrong');
    run.answer(false, moneyTag(round));
    try {
      sfxWrong();
      if (typeof navigator.vibrate === 'function') navigator.vibrate([40, 40, 40]);
    } catch {
      /* 同上 */
    }
    let text: string;
    if (handed < round.change) {
      text = '钱不够哦：还差 ' + formatFen(round.change - handed) + '，再往盘里添几枚～';
    } else if (handed > round.change) {
      text = '钱多啦：多给了 ' + formatFen(handed - round.change) + '，拿回几枚再算算～';
    } else {
      text =
        '钱数对啦，可硬币太多：这单最多 ' +
        round.maxCoins +
        ' 枚，你放了 ' +
        coins.length +
        ' 枚。5 角 + 5 角 就是 1 元，试着合并看看！';
    }
    setTip(text);
    const remain = Math.max(0, heartsRef.current - 1);
    heartsRef.current = remain;
    setHearts(remain);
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
      clearPurse();
      setTip(null);
      setPop(null);
      goPhase('serve');
    }, 1900);
  }

  // 挂载后只跑一次：读种子 → 生成这一局的订单 → 归零钱盘与 run。
  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('money-shop') ?? timeSeed();
    const next = buildMoneyRun(seed, lv, readFocusTag());
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    setRoundIdx(0);
    purseRef.current = [];
    setPurse([]);
    heartsRef.current = cfg.hearts;
    setHearts(cfg.hearts);
    setTip(null);
    setPop(null);
    goPhase('serve');
    run.reset();
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  });

  // ── 渲染派生值（只读 state，不读 ref，保证纯度）────────────────────────
  const round = rounds[Math.min(roundIdx, rounds.length - 1)];
  const good = round.good;
  const handed = purse.reduce((s, c) => s + c, 0);
  const doneCount = roundIdx + (phase === 'ok' || phase === 'won' ? 1 : 0);
  const overLimit = purse.length > round.maxCoins;
  const limitText =
    cfg.coinLimit === 'free'
      ? '枚数随便找'
      : cfg.coinLimit === 'plus1'
        ? '最多 ' + round.maxCoins + ' 枚'
        : '最多 ' + round.maxCoins + ' 枚 · 必须最省';

  let receiptCls =
    'border-[#b98a52] bg-gradient-to-b from-[#fffaf0] to-[#f6e3c3] text-[#43280f] shadow-[0_6px_0_#8a5a2d]';
  if (phase === 'ok' || phase === 'won') {
    receiptCls =
      'border-[#8fbf6a] bg-gradient-to-b from-[#f4ffe6] to-[#d9f3b8] text-[#2c3a12] shadow-[0_6px_0_#5b8a35,0_0_40px_rgba(190,242,100,0.35)]';
  } else if (phase === 'wrong') {
    receiptCls =
      'border-rose-500 bg-gradient-to-b from-[#fff0f0] to-[#fbd5d5] text-[#5a1414] shadow-[0_6px_0_#9f1239,0_0_0_4px_rgba(244,63,94,0.22)]';
  }

  return (
    <div
      data-testid="money-shop"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#2b1508] text-white"
    >
      {/* 店堂背景：暖色灯光 + 一排灯泡（全部确定值） */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#7a3f13_0%,#4a2410_46%,#26120a_100%)]" />
        {BULBS.map((b, i) => (
          <span
            key={i}
            className="absolute top-1 h-1.5 w-1.5 rounded-full bg-amber-200 shadow-[0_0_10px_3px_rgba(251,191,36,0.45)] animate-[mokoBounce_2.6s_ease-in-out_infinite]"
            style={{ left: b.left, animationDelay: b.delay }}
          />
        ))}
      </div>

      {/* 手机端底部导航是 fixed 层，钱箱要留出让位，否则点不到 */}
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        {/* HUD：档位 / 好评 / 订单进度 / 营业额 */}
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-amber-200/25">
              {cfg.title}
            </span>
            <div
              data-testid="hearts"
              data-count={hearts}
              className="flex items-end gap-0.5"
              aria-label={'好评 ' + hearts + ' 颗'}
            >
              {Array.from({ length: cfg.hearts }).map((_, i) => (
                <span
                  key={i}
                  className={
                    'text-lg leading-none transition-all sm:text-xl ' +
                    (i < hearts
                      ? 'drop-shadow-[0_0_8px_rgba(248,113,113,0.55)]'
                      : 'opacity-25 grayscale')
                  }
                >
                  ❤️
                </span>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3">
            {run.streak >= 2 && (
              <span className="rounded-full bg-orange-500/25 px-2 py-0.5 text-[11px] font-black text-orange-200 ring-1 ring-orange-300/30">
                🔥 连对 {run.streak}
              </span>
            )}
            <span className="text-[11px] font-black text-white/70">
              订单{' '}
              <span data-testid="order-count" className="tabular-nums text-amber-200">
                {doneCount}
              </span>
              /{rounds.length}
            </span>
            <span
              data-testid="money-score"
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
                  {pop.delta > 0 ? '+' + pop.delta : '好评 -1'}
                </span>
              )}
            </span>
          </div>
        </div>

        {/* 顾客与订单气泡 */}
        <div className="mb-1.5 flex items-stretch gap-2.5">
          <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-white/10 py-1.5 ring-1 ring-white/10 sm:w-20">
            <span
              key={roundIdx}
              className="text-4xl drop-shadow animate-[celebratePop_0.45s_ease-out] sm:text-5xl"
            >
              {good.emoji}
            </span>
            <span className="mt-1 px-1 text-[10px] font-black text-amber-100/85">顾客</span>
          </div>
          <div className="relative flex-1 rounded-2xl rounded-tl-sm bg-[#fff6e4] px-3.5 py-2 text-[#4a2c15] shadow-[0_3px_0_rgba(0,0,0,0.25)]">
            <span
              aria-hidden="true"
              className="absolute -left-1.5 top-3 h-3 w-3 rotate-45 rounded-sm bg-[#fff6e4]"
            />
            <p className="relative text-sm font-black leading-snug sm:text-base">
              「我要一个 {good.name}！」
            </p>
            <div className="relative mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold text-[#7a5230]">
              <span className="rounded-md bg-[#4a2c15] px-1.5 py-0.5 font-black leading-none text-amber-100">
                单价 {formatFen(round.price)}
              </span>
              <span className="rounded-md bg-emerald-700/90 px-1.5 py-0.5 font-black leading-none text-emerald-50">
                递来 💵 {formatFen(round.paid)}
              </span>
              <span className="ml-auto rounded-full bg-[#4a2c15]/10 px-2 py-0.5 text-[10px] font-black">
                {limitText}
              </span>
            </div>
          </div>
        </div>

        {/* 收银台：小票 + 钱盘 */}
        <div className="relative flex flex-col items-center">
          <div
            data-testid="receipt"
            aria-live="polite"
            className={
              'relative w-full max-w-md rounded-2xl border-[3px] px-3 pb-2 pt-2 transition-colors ' +
              (phase === 'wrong' ? 'animate-[mokoShake_0.4s_ease-in-out] ' : '') +
              receiptCls
            }
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-3xl leading-none sm:text-4xl">{good.emoji}</span>
                <div className="leading-tight">
                  <p className="text-sm font-black sm:text-base">{good.name}</p>
                  <p className="text-[11px] font-bold opacity-70">收 {formatFen(round.paid)}</p>
                </div>
              </div>
              <div className="text-right leading-tight">
                <p className="text-[10px] font-black uppercase tracking-widest opacity-60">应找</p>
                <p
                  data-testid="change-amount"
                  className="text-xl font-black tabular-nums sm:text-2xl"
                >
                  {formatFen(round.change)}
                </p>
              </div>
            </div>

            {/* 钱盘：已放的硬币，点一下可以拿回去 */}
            <div
              data-testid="tray"
              role="group"
              aria-label="找零钱盘"
              className={
                'mt-1.5 flex min-h-[3.4rem] flex-wrap items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-2 py-1.5 ' +
                (overLimit && phase === 'serve'
                  ? 'border-rose-400 bg-rose-50/70'
                  : 'border-[#a97a45]/60 bg-white/45')
              }
            >
              {purse.length === 0 ? (
                <span className="text-[11px] font-bold opacity-50">从下面钱箱取硬币放进来</span>
              ) : (
                purse.map((coin, i) => (
                  <button
                    key={i}
                    type="button"
                    data-testid={'tray-coin-' + i}
                    disabled={phase !== 'serve'}
                    onClick={() => removeCoin(i)}
                    aria-label={'拿走第 ' + (i + 1) + ' 枚 ' + formatFen(coin)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-b from-amber-200 via-yellow-300 to-amber-400 text-[10px] font-black text-[#5a3a08] shadow-[0_2px_0_#a16207] transition-transform enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 disabled:opacity-70"
                  >
                    {coin === 100 ? '1元' : coin === 50 ? '5角' : '1角'}
                  </button>
                ))
              )}
            </div>
            <p className="mt-1 text-center text-[11px] font-black tabular-nums opacity-80">
              盘里共 <span data-testid="purse-total">{formatFen(handed)}</span>
              {' · '}
              <span data-testid="purse-count">{purse.length}</span> 枚
            </p>
          </div>
        </div>

        {/* 钱箱：三种硬币 */}
        <div
          data-testid="coin-box"
          role="group"
          aria-label="钱箱"
          className="mt-1.5 rounded-2xl bg-[#3a1f12]/90 p-1.5 ring-1 ring-amber-900/60"
        >
          <div className="grid grid-cols-3 gap-1.5">
            {COIN_KEYS.map((c) => (
              <button
                key={c.value}
                type="button"
                data-testid={'coin-' + c.value}
                disabled={phase !== 'serve'}
                onClick={() => addCoin(c.value)}
                className={
                  'flex flex-col items-center justify-center rounded-xl bg-gradient-to-b px-1 py-1.5 text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-1 focus-visible:ring-offset-[#3a1f12] enabled:hover:-translate-y-0.5 enabled:active:translate-y-0.5 disabled:cursor-default disabled:opacity-60 ' +
                  c.cls
                }
              >
                <span className="text-base font-black leading-none sm:text-lg">{c.label}</span>
                <span className="mt-0.5 text-[10px] font-bold leading-none opacity-70">
                  {c.sub}
                </span>
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <button
              type="button"
              data-testid="change-btn"
              disabled={phase !== 'serve' || purse.length === 0}
              onClick={submit}
              className="flex-1 rounded-xl border border-amber-200 bg-gradient-to-b from-[#fde68a] to-[#f59e0b] py-1.5 text-sm font-black text-[#3b1f12] shadow-[0_4px_0_#b45309] transition-transform enabled:hover:-translate-y-0.5 enabled:active:translate-y-0.5 enabled:active:shadow-[0_2px_0_#b45309] disabled:opacity-45 disabled:shadow-none"
            >
              👛 收下找零
            </button>
            <button
              type="button"
              data-testid="clear-btn"
              disabled={phase !== 'serve' || purse.length === 0}
              onClick={clearPurse}
              className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-black text-white/80 transition-transform enabled:hover:-translate-y-0.5 disabled:opacity-40"
            >
              清空
            </button>
          </div>
        </div>

        {/* 提示条 */}
        <div className="mt-1.5 min-h-[2.6rem] rounded-2xl bg-black/25 px-3 py-1.5 text-center ring-1 ring-white/10">
          {tip ? (
            <p
              data-testid="money-tip"
              className={
                'text-[11px] font-bold leading-snug sm:text-xs ' +
                (phase === 'ok' || phase === 'won'
                  ? 'text-emerald-200'
                  : phase === 'wrong' || phase === 'lost'
                    ? 'text-rose-200'
                    : 'text-amber-100/85')
              }
            >
              {tip}
            </p>
          ) : (
            <p className="text-[11px] font-bold text-amber-100/70">
              ① 看小票上的单价与顾客给的钱　② 算该找多少　③ 从钱箱取硬币放进钱盘
            </p>
          )}
        </div>
      </div>

      {/* 打烊 / 收工提示（短暂显示，随后由 GameShell 的结算卡接管） */}
      {(phase === 'won' || phase === 'lost') && (
        <div
          data-testid="money-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#fff6e4] p-5 text-center text-[#4a2c15] shadow-2xl">
            <div className="text-5xl">{phase === 'won' ? '🧾🎉' : '🌙'}</div>
            <h3 className="mt-2 text-xl font-black">
              {phase === 'won' ? '今天的账全对上啦！' : '好评掉光，便利店打烊……'}
            </h3>
            <p className="mt-1.5 text-sm font-bold leading-relaxed text-[#7a5230]">
              {phase === 'won'
                ? '收好 ' +
                  rounds.length +
                  ' 单，还剩 ' +
                  hearts +
                  ' 颗好评，奖励 +' +
                  hearts * MONEY_WIN_HEART_BONUS +
                  ' 分！'
                : '已经收好 ' + roundIdx + ' 单。记住：1 元 = 10 角，5 角 + 5 角 就是 1 元～'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
