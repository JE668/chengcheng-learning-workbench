'use client';

import { useMemo, useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { feedbackKey, makeRng, seedFromUrl } from '@/lib/ga-engine';
import { useCountdown, useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';

import { GaHud } from './GaHud';

// ---------------------------------------------------------------------------
// 计算挑战 · 「数字传送带」（第二版：从选择题改成有物理动作的闯关）
//
// 第一版虽然加了电池/连击，但答题形式仍是「四选一」——孩子点一个按钮就完事，
// 和知识之间的关系只是「算对了没有」，不是「用算术做决定」。这一版把规则改成：
//
//  1. 传送带每 1.6 秒送来一个数字箱，最多同时 6 个，旧的会被挤下去；
//  2. 目标是「凑出」面板上的数：点箱子上车，累计和正好等于目标就算过关，
//     超过目标就爆电（battery -1）并把累计清零 —— 接不接、接哪个，是孩子的决策；
//  3. 每过一关目标 +10，连过 3 关给星；时间 60 秒或电量耗尽结算；
//  4. 种子随机（?seed= 可复现），首帧用固定箱体，避免 hydration 不一致。
//
// 与 Game-Anything 的对应：规则在纯函数（targetFor / crateValue / judgePick），
// 视图只消费状态；每个动作立即改变可见结果（箱子升起、和变化、电条动）。
// ---------------------------------------------------------------------------

interface Problem {
  text: string;
  answer: number;
  choices: number[];
}

/** 保留旧导出：题目生成器仍被单测与「练习模式」复用。 */
export function makeProblem(rng: ReturnType<typeof makeRng>, lv: number): Problem {
  const range = [10, 20, 50][Math.min(2, Math.max(0, lv - 1))];
  const ops = lv >= 2 ? ['+', '-'] : ['+'];
  const op = rng.pick(ops);
  let a = rng.int(1, range);
  let b = rng.int(1, range);
  if (op === '-') {
    if (a < b) [a, b] = [b, a];
  }
  const ans = op === '+' ? a + b : a - b;
  const text = `${a} ${op} ${b} = ?`;
  const candidates = new Set<number>([ans]);
  const near = [ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10];
  for (const c of rng.shuffle(near)) {
    if (candidates.size >= 4) break;
    if (c >= 0 && c !== ans) candidates.add(c);
  }
  while (candidates.size < 4) {
    const d = rng.int(0, range * 2);
    if (d !== ans) candidates.add(d);
  }
  return { text, answer: ans, choices: rng.shuffle([...candidates]) };
}

/** 电量上限随档位变化（纯函数，可单测）。 */
export function maxBatteryFor(lv: number): number {
  return [10, 9, 8][Math.min(2, Math.max(0, lv - 1))];
}

/** 第 round 关的目标和（0 起算）：10 / 20 / 30…，档位越高起步越大。 */
export function targetFor(lv: number, round: number): number {
  const base = [10, 12, 14][Math.min(2, Math.max(0, lv - 1))];
  return base + round * 10;
}

/** 箱子里的数字：档位越高单位数越大，保证「凑」有多种解法。 */
export function crateValue(rng: ReturnType<typeof makeRng>, lv: number): number {
  const max = [6, 8, 9][Math.min(2, Math.max(0, lv - 1))];
  return rng.int(1, max);
}

/** 累计和与目标的三种关系 —— 越界判定只此一处。 */
export function judgePick(total: number, target: number): 'under' | 'hit' | 'over' {
  if (total === target) return 'hit';
  return total > target ? 'over' : 'under';
}

interface Crate {
  id: number;
  value: number;
}

const SLOTS = 6;
const SPAWN_MS = 1600;
const SECONDS = 60;
/** 首帧固定箱体：SSR 与客户端首帧必须一致，挂载后才换成种子随机。 */
const INITIAL_CRATES: Crate[] = [3, 5, 2, 6, 1, 4].map((value, id) => ({ id, value }));
const CRATE_EMOJI = ['🍎', '🍇', '🍊', '🍓', '🍋', '🫐'];

export default function MathChallenge({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const run = useGaRun({
    gameId: 'math-challenge',
    maxBattery: maxBatteryFor(lv),
    regen: 0.6,
    base: 12,
    bonusPerStreak: 3,
    onFinish,
  });
  const { time, resetTimer } = useCountdown(SECONDS, true, () => run.finish());

  const [crates, setCrates] = useState<Crate[]>(INITIAL_CRATES);
  const [picked, setPicked] = useState<number[]>([]);
  const [total, setTotal] = useState(0);
  const [target, setTarget] = useState(() => targetFor(lv, 0));
  const [round, setRound] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; key: number } | null>(null);
  const [pop, setPop] = useState('');

  const rngRef = useRef<ReturnType<typeof makeRng> | null>(null);
  const nextId = useRef(INITIAL_CRATES.length);

  // 开局：读种子、铺一车箱子、启动传送带。首帧已渲染固定箱体，这里只做替换。
  useMountEffect(() => {
    const seed = seedFromUrl() ?? (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    const rng = makeRng(seed);
    rngRef.current = rng;
    nextId.current = SLOTS;
    setCrates(Array.from({ length: SLOTS }, (_, i) => ({ id: i, value: crateValue(rng, lv) })));
    setPicked([]);
    setTotal(0);
    setRound(0);
    setTarget(targetFor(lv, 0));
    setFeedback(null);
    setPop('');
    resetTimer(SECONDS);
    run.reset();
    const id = setInterval(() => {
      const r = rngRef.current;
      if (!r) return;
      setCrates((prev) => {
        const kept = prev.length >= SLOTS ? prev.slice(prev.length - SLOTS + 1) : prev;
        return [...kept, { id: nextId.current++, value: crateValue(r, lv) }];
      });
    }, SPAWN_MS);
    return () => clearInterval(id);
    // 一局只在挂载时开一次；档位在开局前选好（GameShell 的关卡按钮）。
  });

  const pct = useMemo(() => (target > 0 ? Math.min(1, total / target) : 0), [total, target]);

  function settle(ok: boolean) {
    const nextRound = ok ? round + 1 : round;
    const gained = ok ? target : 0;
    setFeedback({ ok, key: feedbackKey() });
    setPop(ok ? '+' + gained + ' 🎉' : '爆电啦 💥');
    try {
      if (ok) {
        sfxCorrect();
        if (nextRound % 3 === 0) sfxStar();
      } else {
        sfxWrong();
      }
      navigator.vibrate?.(ok ? 25 : [40, 40, 40]);
    } catch {}
    const low = !ok && run.battery <= 1;
    run.answer(ok);
    setTotal(0);
    setPicked([]);
    if (ok) {
      setRound(nextRound);
      setTarget(targetFor(lv, nextRound));
    }
    if (low) run.finish();
  }

  function tapCrate(crate: Crate) {
    if (run.isFinished()) return;
    if (picked.includes(crate.id)) {
      // 反悔：拿下来的箱子放回传送带，累计和同步减掉
      setPicked((ids) => ids.filter((x) => x !== crate.id));
      setTotal((t) => Math.max(0, t - crate.value));
      return;
    }
    const nextTotal = total + crate.value;
    const verdict = judgePick(nextTotal, target);
    setPicked((ids) => [...ids, crate.id]);
    setTotal(nextTotal);
    if (verdict === 'hit') settle(true);
    else if (verdict === 'over') settle(false);
  }

  return (
    <div className="relative overflow-hidden rounded-[1.8rem] bg-gradient-to-b from-[#12203f] via-[#1b2f5a] to-[#2a1b4d] p-4 text-white shadow-2xl">
      {/* 远处星星：确定性坐标，不随渲染抖动 */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {Array.from({ length: 14 }).map((_, i) => (
          <span
            key={i}
            className="absolute rounded-full bg-white/70"
            style={{
              left: ((i * 37) % 97) + '%',
              top: ((i * 53) % 89) + '%',
              width: 2 + (i % 3) + 'px',
              height: 2 + (i % 3) + 'px',
              opacity: 0.25 + (i % 4) * 0.15,
            }}
          />
        ))}
      </div>

      <div className="relative">
        <GaHud
          battery={run.battery}
          maxBattery={run.maxBattery}
          score={run.score}
          streak={run.streak}
          time={time}
          extra={'第 ' + (round + 1) + ' 关'}
          tone="dark"
        />

        {/* 目标与累计：整局唯一的目标数字，避免孩子分心 */}
        <div className="mb-4 flex items-center justify-between gap-3 rounded-3xl bg-white/10 px-4 py-3">
          <div>
            <p className="text-[11px] font-black tracking-widest text-white/50">凑出</p>
            <p className="text-4xl font-black tabular-nums text-amber-300">{target}</p>
          </div>
          <div className="flex-1">
            <div className="h-3 overflow-hidden rounded-full bg-black/30">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all"
                style={{ width: pct * 100 + '%' }}
              />
            </div>
            <p className="mt-1 text-right text-sm font-black tabular-nums">
              车厢里 {total} / {target}
            </p>
          </div>
        </div>

        {/* 传送带 */}
        <div
          key={feedback?.key ?? 'belt'}
          className={`relative rounded-3xl bg-black/30 p-3 ${
            feedback && !feedback.ok ? 'animate-[mokoShake_0.4s_ease-in-out]' : ''
          }`}
        >
          <div className="flex items-end justify-center gap-2">
            {crates.map((c, i) => {
              const isPicked = picked.includes(c.id);
              return (
                <button
                  key={c.id}
                  data-testid="crate"
                  onClick={() => tapCrate(c)}
                  aria-label={'数字箱 ' + c.value}
                  className={`flex h-20 w-12 flex-col items-center justify-center rounded-2xl border-2 text-2xl font-black shadow-lg transition-all active:scale-95 ${
                    isPicked
                      ? '-translate-y-3 border-amber-300 bg-amber-400 text-[#2a1b4d]'
                      : 'border-white/20 bg-white/90 text-[#1b2f5a] hover:-translate-y-1'
                  }`}
                  style={{ animationDelay: i * 40 + 'ms' }}
                >
                  <span className="text-lg leading-none">
                    {CRATE_EMOJI[i % CRATE_EMOJI.length]}
                  </span>
                  <span className="tabular-nums">{c.value}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 h-2 rounded-full bg-gradient-to-r from-white/10 via-white/30 to-white/10" />
        </div>

        {/* 即时反馈与操作提示 */}
        <div className="mt-3 flex min-h-12 items-center justify-between gap-3">
          <p className="text-xs font-bold text-white/60">
            点箱子上车；正好凑出目标就过关，超过就爆电。再点一次可以放回。
          </p>
          <div className="flex items-center gap-2">
            {total > 0 && (
              <button
                onClick={() => {
                  setPicked([]);
                  setTotal(0);
                }}
                className="rounded-xl bg-white/15 px-3 py-2 text-xs font-black text-white/80 active:scale-95"
              >
                ↩ 清空
              </button>
            )}
            {pop && <span className="animate-bounce text-lg font-black text-amber-300">{pop}</span>}
          </div>
        </div>

        {run.streak >= 2 && (
          <p className="mt-2 inline-block rounded-full bg-orange-500/20 px-3 py-1 text-xs font-black text-orange-200">
            🔥 连过 {run.streak} 关，电回得更多
          </p>
        )}
      </div>
    </div>
  );
}
