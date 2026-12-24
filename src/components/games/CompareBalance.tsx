'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { sfxStar, sfxWrong } from '@/lib/sfx';
import { feedbackKey } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import GaHud from '@/components/games/GaHud';
import { useMountEffect } from '@/lib/use-mount-effect';
import {
  BAL_BASE_SCORE,
  BAL_PERFECT_BONUS,
  BAL_STREAK_BONUS,
  BAL_WIN_HEART_BONUS,
  balanceConfig,
  buildBalanceRun,
  normalizeBalanceLevel,
  tiltDeg,
  balanceTag,
} from '@/lib/game-rules/compare-balance';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { focusRounds } from '@/lib/game-focus';

// ---------------------------------------------------------------------------
// 大小比较天平 · GA 经营版（参考 HKUDS/Game-Anything）
//
//  旧版：看两堆宝石 → 点 > < = ，本质还是选择题。
//  新版：孩子自己往秤上放宝石，把两边**称得一样重**这一秤才成交。
//   · 天平按真实差值倾斜（差 1 颗只歪一点点），方向即答案；
//   · 宝石放多了这一秤就作废，扣一次机会（风险机制）；
//   · 一颗都没多放 = 「精准一秤」+8，鼓励先算再放；
//   · 收摊时每剩一次机会 +10；
//   · 同种子复现同一局（?seed=），规则纯函数化，服务端可重放校验。
//
//  状态分两层：rounds 由种子纯函数推出；pan 只存「相对本秤多放了几颗」，
//  换秤 / 换种子时归零即可，避免在 effect 里整块重置（也会触发 SSR 不一致）。
// ---------------------------------------------------------------------------

/** 首帧占位种子：保证 SSR 与首帧完全确定，挂载后才换成 URL 里的真种子。 */
const PREVIEW_SEED = 20261219;
const ZERO = { left: 0, right: 0, used: 0 };

export { balanceConfig, buildBalanceRun, tiltDeg } from '@/lib/game-rules/compare-balance';

/** 宝石塔：一颗一颗摆，孩子能直接数出来。 */
function Gems({ n, color }: { n: number; color: string }) {
  return (
    <div className="flex flex-wrap justify-center gap-1 max-w-[110px] min-h-[26px]">
      {Array.from({ length: n }).map((_, i) => (
        <span
          key={i}
          className={'w-4 h-4 rounded-full ' + color + ' shadow-[0_1px_0_rgba(120,80,60,0.3)]'}
        />
      ))}
    </div>
  );
}

export default function CompareBalance({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = normalizeBalanceLevel(level);
  const cfg = balanceConfig(lv);

  const run = useGaRun({
    gameId: 'compare-balance',
    maxBattery: cfg.hearts,
    regen: 1,
    base: BAL_BASE_SCORE,
    bonusPerStreak: BAL_STREAK_BONUS,
    onFinish,
  });
  const { reset: resetRun, finish: finishRun, bonus: bonusRun } = run;

  const [seed, setSeed] = useState(PREVIEW_SEED);
  const [idx, setIdx] = useState(0);
  const [adds, setAdds] = useState(ZERO);
  const [phase, setPhase] = useState<'shop' | 'won' | 'lost'>('shop');
  const [leveling, setLeveling] = useState(false);
  const [tip, setTip] = useState<string | null>(null);
  const [pop, setPop] = useState<{ text: string; key: number } | null>(null);
  const [shake, setShake] = useState(0);

  const finishedRef = useRef(false);
  const timers = useRef<number[]>([]);
  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timers.current.push(id);
  }, []);

  const rounds = useMemo(
    () => focusRounds(buildBalanceRun(seed >>> 0 || 1, lv), balanceTag),
    [seed, lv]
  );

  // 挂载后换成 URL 里的真种子，并把这一局的一切归零（SSR 首帧仍然确定）
  useMountEffect(() => {
    const s = getGameSeed('compare-balance');
    if (s != null) setSeed(s);
    setIdx(0);
    setAdds(ZERO);
    setPhase('shop');
    setLeveling(false);
    setTip(null);
    setPop(null);
    finishedRef.current = false;
    resetRun();
    return () => {
      for (const id of timers.current) window.clearTimeout(id);
    };
  });

  const round = rounds[Math.min(idx, rounds.length - 1)];
  const left = round.left + adds.left;
  const right = round.right + adds.right;
  const used = adds.used;
  const tilt = tiltDeg(left, right);
  const poolLeft = Math.max(0, cfg.pool - used);
  const locked = phase !== 'shop' || leveling || poolLeft <= 0;

  function nextRound() {
    const next = idx + 1;
    setIdx(next);
    setAdds(ZERO);
    setLeveling(false);
  }

  function drop(side: 'left' | 'right') {
    if (locked) return;
    const nextLeft = left + (side === 'left' ? 1 : 0);
    const nextRight = right + (side === 'right' ? 1 : 0);
    const usedNext = used + 1;
    recordGameAction(['gem', side]);
    setAdds({
      left: adds.left + (side === 'left' ? 1 : 0),
      right: adds.right + (side === 'right' ? 1 : 0),
      used: usedNext,
    });
    setTip(null);

    if (nextLeft === nextRight) {
      // 成交：两边一样重
      const gain = run.answer(true, balanceTag(round));
      const perfect = usedNext === round.deficit;
      if (perfect) bonusRun(BAL_PERFECT_BONUS);
      setPop({ text: '+' + (gain + (perfect ? BAL_PERFECT_BONUS : 0)), key: feedbackKey() });
      setTip(perfect ? '精准一秤！一颗都没多放 +8，成交' : '两边一样重，成交！');
      setLeveling(true);
      try {
        sfxStar();
        navigator.vibrate?.(20);
      } catch {}
      const last = idx + 1 >= rounds.length;
      later(() => {
        if (!last) {
          nextRound();
          return;
        }
        setPhase('won');
        const bonus = Math.max(0, run.battery) * BAL_WIN_HEART_BONUS;
        later(() => {
          bonusRun(bonus);
          if (finishedRef.current) return;
          finishedRef.current = true;
          finishRun();
        }, 700);
      }, 620);
      return;
    }

    if (usedNext >= round.cap) {
      // 放多了：这一秤作废
      run.answer(false, balanceTag(round));
      setShake((k) => k + 1);
      setTip('放太多啦！这一秤作废，机会 -1');
      try {
        sfxWrong();
        navigator.vibrate?.([40, 40, 40]);
      } catch {}
      setLeveling(true);
      const drained = run.battery <= 1;
      later(() => {
        if (!drained) {
          nextRound();
          return;
        }
        setPhase('lost');
        later(() => {
          if (finishedRef.current) return;
          finishedRef.current = true;
          finishRun();
        }, 700);
      }, 760);
    }
  }

  const dropCls =
    'mt-1 w-full rounded-xl py-1.5 text-xs font-black transition active:scale-95 disabled:opacity-40 ';

  return (
    <div
      data-testid="compare-balance"
      className="rounded-3xl border-2 border-[#f3d9c2] bg-[#fff6ec] p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] text-[#5b4032] shadow-[0_14px_30px_-18px_rgba(150,96,66,0.5)] sm:p-3 md:pb-3"
    >
      <GaHud
        battery={run.battery}
        maxBattery={cfg.hearts}
        score={run.score}
        streak={run.streak}
        tone="light"
        extra={rounds.length + ' 秤 · 第 ' + Math.min(idx + 1, rounds.length) + ' 秤'}
      />

      {/* 顾客点单 */}
      <div className="mb-2 rounded-2xl bg-[#fffdf8] p-2.5 text-[#4f3a2c] shadow-[0_3px_0_#ecd6c1] ring-1 ring-[#f0dcc8]">
        <div className="flex items-center gap-2">
          <span className="text-2xl">{round.customer}</span>
          <p data-testid="order" className="flex-1 text-[13px] font-bold leading-snug">
            {round.orderLine}
          </p>
        </div>
      </div>

      {/* 天平 */}
      <div
        key={shake}
        className={
          'rounded-3xl bg-[#f6e7d6] p-2.5 ring-1 ring-[#ecd6c1] ' +
          (shake > 0 ? 'animate-[mokoShake_0.4s_ease-in-out]' : '')
        }
      >
        <div className="flex items-center justify-center gap-2">
          <div
            className="flex-1 rounded-2xl bg-white/85 p-2 text-center ring-1 ring-[#f0dcc8] transition-transform duration-500"
            style={{ transform: 'translateY(' + -tilt * 1.1 + 'px)' }}
          >
            <div className="text-[11px] font-bold text-[#3f6f92]">左盘</div>
            <div className="flex justify-center py-1">
              <Gems n={left} color="bg-[#e98a8a]" />
            </div>
            <div
              data-testid="gem-left-count"
              data-count={left}
              className="text-lg font-black text-[#b0523a]"
            >
              {left} 颗
            </div>
            <button
              data-testid="drop-left"
              onClick={() => drop('left')}
              disabled={locked}
              className={dropCls + 'bg-[#e98a8a] text-[#4a2018] shadow-[0_2px_0_#c96f6f]'}
            >
              ＋ 放这里
            </button>
          </div>

          <div className="flex flex-col items-center">
            <div
              data-testid="beam"
              data-tilt={tilt}
              className="relative h-2.5 w-20 rounded-full bg-gradient-to-r from-[#f3ddc6] via-[#f0c9a5] to-[#e6b58a] shadow-[0_1px_0_rgba(150,96,66,0.35)] transition-transform duration-500"
              style={{ transform: 'rotate(' + tilt + 'deg)' }}
            />
            <div className="h-12 w-2.5 rounded-b bg-[#c9a184]" />
          </div>

          <div
            className="flex-1 rounded-2xl bg-white/85 p-2 text-center ring-1 ring-[#f0dcc8] transition-transform duration-500"
            style={{ transform: 'translateY(' + tilt * 1.1 + 'px)' }}
          >
            <div className="text-[11px] font-bold text-[#8a5a2a]">右盘</div>
            <div className="flex justify-center py-1">
              <Gems n={right} color="bg-[#7fb5de]" />
            </div>
            <div
              data-testid="gem-right-count"
              data-count={right}
              className="text-lg font-black text-[#2f6b8a]"
            >
              {right} 颗
            </div>
            <button
              data-testid="drop-right"
              onClick={() => drop('right')}
              disabled={locked}
              className={dropCls + 'bg-[#7fb5de] text-[#173a55] shadow-[0_2px_0_#5f95bd]'}
            >
              ＋ 放这里
            </button>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between rounded-xl bg-white/80 px-2.5 py-1 text-[11px] font-bold ring-1 ring-[#f0dcc8]">
          <span className="text-[#6b5040]">宝石池</span>
          <span data-testid="pool-count" data-count={poolLeft} className="text-[#a35f0f]">
            {poolLeft} 颗
          </span>
        </div>
      </div>

      <p className="mt-2 text-center text-[12px] font-bold text-[#6b5040]">
        哪边低就往哪边补一颗，两边一样重就成交～
      </p>

      {tip && (
        <p
          data-testid="balance-tip"
          className="mt-1.5 rounded-xl bg-[#ffe3a7] px-2 py-1 text-center text-[12px] font-black text-[#7a4a00] ring-1 ring-[#f3cf8a]"
        >
          {tip}
        </p>
      )}

      {pop && (
        <p key={pop.key} className="mt-1 text-center text-sm font-black text-[#2f7b62]">
          {pop.text}
        </p>
      )}

      {phase !== 'shop' && (
        <div
          data-testid="balance-result"
          className="mt-2 rounded-2xl bg-white/80 p-3 text-center ring-1 ring-[#f0dcc8]"
        >
          <div className="text-xl font-black">
            {phase === 'won' ? '⚖️ 收摊啦！' : '💤 机会用完，明天再来'}
          </div>
          <div className="mt-1 text-xs font-bold text-[#6b5040]">本局 {run.score} 分</div>
        </div>
      )}
    </div>
  );
}
