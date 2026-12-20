'use client';

/**
 * 包裹分拣站（parcel-sort）
 *
 * 算法直觉：同一车包裹，先用「一个个找」逐件扫描（线性查找），再用「先分类」
 * 分进三个货箱一次发车（计数排序）。结算页把两段的步数并排摆出来，让孩子自己看出差别。
 *
 * 服务端权威：开局领种子 → 每次判断 recordGameAction(['brute'|'sort'|'ship', ...]) →
 * 结束时服务端按同一种子重放 game-rules/parcel-sort 判分（见 game-verify.verifyParcelSort）。
 * 刻意不使用萌可元素：这是物流站，不是萌可乐园。
 */
import { useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  BINS,
  PARCEL_BRUTE_SCORE,
  PARCEL_CLEAN_BONUS,
  PARCEL_LEVELS,
  PARCEL_STREAK_BONUS,
  PARCEL_WIN_TAPE_BONUS,
  bruteSteps,
  buildParcelBatch,
  normalizeParcelLevel,
  sortSteps,
  type BinId,
  type ParcelBatch,
} from '@/lib/game-rules/parcel-sort';
import { binMissTag } from '@/lib/game-rules/miss-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261218;

type Phase = 'brute' | 'sort' | 'won' | 'lost';

/** 装饰：墙上的分区指示牌（固定值，保证首帧确定） */
const SIGNS: { text: string; left: number; rot: number }[] = [
  { text: '吃的', left: 38, rot: -6 },
  { text: '读的', left: 56, rot: 4 },
  { text: '玩的', left: 74, rot: -3 },
  { text: '发车', left: 90, rot: 6 },
];

function emptyCounts(): Record<BinId, number> {
  return { food: 0, book: 0, toy: 0 };
}

export default function ParcelSort({ onFinish, level }: Props) {
  const lv = normalizeParcelLevel(level);
  const cfg = PARCEL_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'parcel-sort',
    maxBattery: cfg.tape,
    regen: 0,
    base: PARCEL_BRUTE_SCORE,
    bonusPerStreak: PARCEL_STREAK_BONUS,
    onFinish,
  });

  const [batch, setBatch] = useState<ParcelBatch>(() => buildParcelBatch(PREVIEW_SEED, lv));
  const [phase, setPhase] = useState<Phase>('brute');
  const [tape, setTape] = useState(cfg.tape);
  const [beltIdx, setBeltIdx] = useState(0);
  const [bruteIdx, setBruteIdx] = useState(0);
  const [sorted, setSorted] = useState<Record<BinId, number>>(emptyCounts);
  const [placed, setPlaced] = useState<string[]>([]);
  const [shipped, setShipped] = useState<BinId[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [scans, setScans] = useState(0);
  const [tip, setTip] = useState('先看看这一件是不是要找的货。');
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('brute');
  const tapeRef = useRef(cfg.tape);
  const beltRef = useRef(0);
  const bruteRef = useRef(0);
  const sortedRef = useRef<Record<BinId, number>>(emptyCounts());
  const placedRef = useRef<string[]>([]);
  const shippedRef = useRef<BinId[]>([]);
  const cleanRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const parcels = batch.parcels;
  const belt = parcels[beltIdx % parcels.length];
  const want = BINS.find((b) => b.id === batch.order[bruteIdx]);
  const usedBins = BINS.filter((b) => batch.counts[b.id] > 0);
  const tray = parcels.filter((p) => !placed.includes(p.id));

  function goPhase(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function later(fn: () => void, ms: number) {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((x) => x !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }

  function vibrate() {
    try {
      navigator.vibrate?.([40, 40, 40]);
    } catch {
      /* 部分浏览器不支持震动，忽略 */
    }
  }

  function bump(text: string) {
    popKeyRef.current += 1;
    setPop({ key: popKeyRef.current, text });
  }

  function resetGame(seed: number) {
    setBatch(buildParcelBatch(seed, lv));
    goPhase('brute');
    tapeRef.current = cfg.tape;
    beltRef.current = 0;
    bruteRef.current = 0;
    sortedRef.current = emptyCounts();
    placedRef.current = [];
    shippedRef.current = [];
    cleanRef.current = true;
    setTape(cfg.tape);
    setBeltIdx(0);
    setBruteIdx(0);
    setSorted(emptyCounts());
    setPlaced([]);
    setShipped([]);
    setSelected(null);
    setScans(0);
    setTip('先看看这一件是不是要找的货。');
    setPop(null);
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('parcel-sort') ?? timeSeed();
    resetGame(seed);
    run.reset();
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  });

  function finishRun() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    run.finish();
  }

  function loseTape(reason: string) {
    tapeRef.current = Math.max(0, tapeRef.current - 1);
    setTape(tapeRef.current);
    setTip(reason);
    sfxWrong();
    vibrate();
    if (tapeRef.current <= 0) {
      later(() => {
        goPhase('lost');
        later(finishRun, 700);
      }, 800);
    }
  }

  function win() {
    goPhase('won');
    sfxStar();
    later(() => {
      if (cleanRef.current) run.bonus(PARCEL_CLEAN_BONUS);
      run.bonus(tapeRef.current * PARCEL_WIN_TAPE_BONUS);
      finishRun();
    }, 900);
  }

  /* ---------- 第一段：一个个找（线性扫描） ---------- */
  function accept() {
    if (phaseRef.current !== 'brute') return;
    const item = belt;
    const target = BINS.find((b) => b.id === batch.order[bruteRef.current]);
    if (!item || !target) return;
    recordGameAction(['brute', item.id]);
    sfxClick();
    const ok = item.bin === target.id;
    if (ok) {
      const gained = run.answer(true);
      sfxCorrect();
      bump('+' + gained);
      bruteRef.current += 1;
      setBruteIdx(bruteRef.current);
      setTip('对！这一件就是「' + target.name + '」。接着找下一件。');
      if (bruteRef.current >= parcels.length) {
        setSelected(null);
        later(() => {
          goPhase('sort');
          setTip('找齐了！现在把它们分进三个货箱，一次发车。');
        }, 700);
      }
      return;
    }
    run.answer(false, binMissTag(target.name));
    loseTape('这件的分区不对，白贴一卷胶带。接着往下扫。');
  }

  function nextBelt() {
    if (phaseRef.current !== 'brute') return;
    sfxClick();
    beltRef.current += 1;
    setBeltIdx(beltRef.current);
    setScans((n) => n + 1);
  }

  /* ---------- 第二段：先分类（计数） ---------- */
  function sortInto(binId: BinId) {
    if (phaseRef.current !== 'sort') return;
    if (!selected) {
      setTip('先点一件包裹，再点它该去的货箱。');
      return;
    }
    const item = parcels.find((p) => p.id === selected);
    if (!item) return;
    const binIdx = BINS.findIndex((b) => b.id === binId);
    if (sortedRef.current[binId] >= batch.counts[binId]) {
      setTip('这个货箱已经满了，换一个。');
      return;
    }
    recordGameAction(['sort', item.id, binIdx]);
    sfxClick();
    const ok = item.bin === binId;
    if (ok) {
      const gained = run.answer(true);
      sfxCorrect();
      bump('+' + gained);
      sortedRef.current = { ...sortedRef.current, [binId]: sortedRef.current[binId] + 1 };
      placedRef.current = placedRef.current.concat([item.id]);
      setSorted(sortedRef.current);
      setPlaced(placedRef.current);
      setSelected(null);
      setTip('放对了。装满一个箱子就能发车。');
      return;
    }
    cleanRef.current = false;
    run.answer(false, binMissTag(BINS.find((b) => b.id === binId)?.name ?? ''));
    loseTape('放错箱子了，这件还能重新放，但胶带少了一卷。');
  }

  function shipBin(binId: BinId) {
    if (phaseRef.current !== 'sort') return;
    const binIdx = BINS.findIndex((b) => b.id === binId);
    if (sortedRef.current[binId] < batch.counts[binId] || shippedRef.current.includes(binId))
      return;
    recordGameAction(['ship', binIdx]);
    sfxCorrect();
    shippedRef.current = shippedRef.current.concat([binId]);
    setShipped(shippedRef.current);
    const allSorted = usedBins.every((b) => sortedRef.current[b.id] >= batch.counts[b.id]);
    const allShipped = usedBins.every((b) => shippedRef.current.includes(b.id));
    if (allSorted && allShipped) {
      setTip('整车站都发出去了！');
      win();
      return;
    }
    setTip('这一箱发车成功，还有箱子没装满。');
  }

  const locked = phase === 'won' || phase === 'lost';
  const progress = Math.round((placed.length / parcels.length) * 100);
  const bruteMin = bruteSteps(batch);
  const sortMin = sortSteps(batch);

  return (
    <div
      data-testid="parcel-sort"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#111c2b] text-white"
    >
      {/* 背景：仓库夜景 + 传送带光带 */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#2b4767_0%,#1a2b42_48%,#101a29_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#0c1522]/95 to-transparent" />

      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        {/* HUD */}
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-sky-300/15 px-2 py-0.5 text-[10px] font-black text-sky-100 ring-1 ring-sky-200/25">
              {cfg.title}
            </span>
            <span className="hidden text-[11px] font-black text-white/70 sm:inline">胶带</span>
            <div data-testid="tape" data-count={tape} className="flex items-center gap-0.5 text-sm">
              {Array.from({ length: cfg.tape }).map((_, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className={i < tape ? 'opacity-100' : 'opacity-25 grayscale'}
                >
                  🩹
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
              <span className="hidden sm:inline">{phase === 'brute' ? '找到' : '包裹'}</span>
              <span data-testid="parcel-count" className="tabular-nums text-sky-200">
                {phase === 'brute' ? bruteIdx : placed.length}
              </span>
              /{parcels.length}
            </span>
            <span
              data-testid="parcel-score"
              className="relative flex items-center gap-1 rounded-full bg-sky-300/15 px-2.5 py-1 text-sm font-black text-sky-100 ring-1 ring-sky-200/30"
            >
              <span aria-hidden="true">🪙</span>
              <span className="tabular-nums">{run.score}</span>
              {pop && (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute -top-4 right-0 animate-[fadeUp_0.8s_ease-out_both] text-xs font-black text-emerald-300"
                >
                  {pop.text}
                </span>
              )}
            </span>
          </div>
        </div>

        {/* 阶段条 */}
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5 rounded-2xl bg-black/25 px-3 py-1.5 ring-1 ring-white/10">
          <span
            data-testid="stage"
            className={
              'rounded-full px-2 py-0.5 text-[10px] font-black ring-1 ' +
              (phase === 'brute'
                ? 'bg-amber-300/20 text-amber-100 ring-amber-200/30'
                : 'bg-sky-300/20 text-sky-100 ring-sky-200/30')
            }
          >
            {phase === 'brute' ? '第 1 段 · 一个个找' : '第 2 段 · 先分类'}
          </span>
          {phase === 'brute' ? (
            <>
              <span className="text-[11px] font-black text-white/60">要找</span>
              <span
                data-testid="target-bin"
                data-bin={want ? want.id : ''}
                className="rounded-lg bg-white/10 px-1.5 py-0.5 text-[11px] font-black"
              >
                {want ? want.emoji + ' ' + want.name : ''}
              </span>
              <span className="ml-auto text-[11px] font-black text-white/50">
                已扫{' '}
                <span data-testid="scan-count" className="tabular-nums text-white/80">
                  {scans}
                </span>{' '}
                件
              </span>
            </>
          ) : (
            <span className="ml-auto text-[11px] font-black text-white/50">
              点包裹 → 点货箱 · 进度 <span className="tabular-nums text-white/80">{progress}%</span>
            </span>
          )}
        </div>

        {phase === 'brute' || phase === 'won' || phase === 'lost' ? (
          <>
            {/* 传送带 */}
            <div className="mb-2 overflow-hidden rounded-2xl bg-black/25 p-2 ring-1 ring-white/10">
              <div data-testid="belt" className="flex items-end gap-2 overflow-x-auto pb-1">
                {parcels.map((p, i) => {
                  const here = i === beltIdx % parcels.length;
                  return (
                    <div
                      key={p.id}
                      data-testid={here ? 'belt-parcel' : 'belt-item-' + p.id}
                      data-bin={p.bin}
                      className={
                        'shrink-0 rounded-xl px-2 py-1.5 text-center transition-all ' +
                        (here
                          ? 'bg-amber-200 text-[#3b2a10] shadow-[0_4px_0_#b45309] scale-105'
                          : 'bg-white/10 text-white/70 opacity-70')
                      }
                    >
                      <div className="text-2xl leading-none" aria-hidden="true">
                        {p.emoji}
                      </div>
                      <div className="mt-0.5 text-[10px] font-black">{p.name}</div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 h-2 rounded-full bg-[repeating-linear-gradient(90deg,#334155_0_10px,#475569_10px_20px)]" />
            </div>

            <div className="mb-2 flex items-center gap-2">
              <button
                type="button"
                data-testid="accept-btn"
                onClick={accept}
                disabled={locked}
                className="flex-1 rounded-2xl bg-gradient-to-b from-[#34d399] to-[#059669] px-3 py-2.5 text-sm font-black text-white shadow-[0_4px_0_#047857] transition enabled:hover:-translate-y-0.5 enabled:active:translate-y-0.5 disabled:opacity-50"
              >
                ✅ 就是它，装上
              </button>
              <button
                type="button"
                data-testid="next-btn"
                onClick={nextBelt}
                disabled={locked}
                className="rounded-2xl bg-white/10 px-3 py-2.5 text-sm font-black text-white/90 ring-1 ring-white/20 transition enabled:hover:bg-white/15 disabled:opacity-50"
              >
                ➡️ 换下一件
              </button>
            </div>
          </>
        ) : (
          <>
            {/* 待分拣托盘 */}
            <div className="mb-2 rounded-2xl bg-black/25 p-2 ring-1 ring-white/10">
              <div className="mb-1 flex items-center justify-between text-[10px] font-black text-white/50">
                <span>待分拣</span>
                <span className="tabular-nums">{tray.length} 件</span>
              </div>
              <div data-testid="tray" className="flex flex-wrap gap-1.5">
                {tray.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={'parcel-' + p.id}
                    onClick={() => {
                      sfxClick();
                      setSelected(p.id);
                      setTip('点它该去的货箱。');
                    }}
                    disabled={locked}
                    className={
                      'rounded-xl px-2 py-1 text-center transition ' +
                      (selected === p.id
                        ? '-translate-y-0.5 bg-amber-200 text-[#3b2a10] shadow-[0_3px_0_#b45309]'
                        : 'bg-white/10 text-white/85 ring-1 ring-white/10 hover:bg-white/15')
                    }
                  >
                    <span className="text-xl leading-none" aria-hidden="true">
                      {p.emoji}
                    </span>
                    <span className="ml-1 text-[11px] font-black">{p.name}</span>
                  </button>
                ))}
                {tray.length === 0 && (
                  <span className="px-1 py-2 text-[11px] font-black text-emerald-300">
                    托盘空了 🎉
                  </span>
                )}
              </div>
            </div>

            {/* 三个货箱 */}
            <div className="mb-2 grid grid-cols-3 gap-1.5">
              {BINS.map((bin) => {
                const need = batch.counts[bin.id];
                const got = sorted[bin.id];
                const done = shipped.includes(bin.id);
                return (
                  <div
                    key={bin.id}
                    data-testid={'crate-' + bin.id}
                    className="rounded-2xl p-1.5 text-center ring-1"
                    style={{ background: bin.soft, borderColor: bin.color, color: bin.color }}
                  >
                    <div className="text-[11px] font-black">
                      {bin.emoji} {bin.name}
                    </div>
                    <div
                      data-testid={'crate-count-' + bin.id}
                      data-count={got}
                      className="mt-0.5 text-[11px] font-black tabular-nums"
                    >
                      {got}/{need}
                    </div>
                    <div className="mt-0.5 flex min-h-[18px] flex-wrap items-center justify-center gap-0.5 text-[13px] leading-none">
                      {parcels
                        .filter((p) => placed.includes(p.id) && p.bin === bin.id)
                        .map((p) => (
                          <span key={p.id} aria-hidden="true">
                            {p.emoji}
                          </span>
                        ))}
                    </div>
                    <button
                      type="button"
                      data-testid={'crate-btn-' + bin.id}
                      onClick={() => sortInto(bin.id)}
                      disabled={locked || need === 0 || got >= need}
                      className="mt-1 w-full rounded-xl bg-white/70 px-1 py-1.5 text-[11px] font-black text-slate-700 ring-1 ring-black/10 transition enabled:hover:bg-white disabled:opacity-40"
                    >
                      放这里
                    </button>
                    {got >= need && need > 0 && !done && (
                      <button
                        type="button"
                        data-testid={'ship-' + bin.id}
                        onClick={() => shipBin(bin.id)}
                        disabled={locked}
                        className="mt-1 w-full rounded-xl bg-emerald-500 px-1 py-1.5 text-[11px] font-black text-white transition enabled:hover:bg-emerald-400"
                      >
                        📮 送走
                      </button>
                    )}
                    {done && <div className="mt-1 text-[10px] font-black">✅ 已发车</div>}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* 提示条 */}
        <div
          data-testid="parcel-tip"
          className="mb-1.5 rounded-2xl bg-white/5 px-3 py-1.5 text-center text-[11px] font-black text-white/70 ring-1 ring-white/10"
        >
          {tip}
        </div>

        {/* 分拣站墙 */}
        <div className="relative h-10 overflow-hidden rounded-2xl bg-black/25 ring-1 ring-white/10">
          {SIGNS.map((s) => (
            <span
              key={s.text}
              aria-hidden="true"
              className="absolute top-2 hidden rounded-md bg-[#f5e6c8] px-1.5 py-0.5 text-[10px] font-black text-[#7a5a2d] sm:block"
              style={{ left: s.left + '%', transform: 'rotate(' + s.rot + 'deg)' }}
            >
              {s.text}
            </span>
          ))}
          <span className="absolute bottom-1.5 left-2 text-[10px] font-black text-white/45">
            线性查找 {bruteMin} 步 · 先分类 {sortMin} 步
          </span>
        </div>

        {locked && (
          <div
            data-testid="parcel-result"
            role="status"
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
          >
            <div className="w-full max-w-xs rounded-3xl bg-[#f6f7fb] p-4 text-center text-slate-800 shadow-xl">
              <div className="text-3xl" aria-hidden="true">
                {phase === 'won' ? '🚚' : '📦'}
              </div>
              <h3 className="mt-1 text-lg font-black">
                {phase === 'won' ? '整车站发车！' : '胶带用完了'}
              </h3>
              <p className="mt-1 text-xs font-black text-slate-500">
                {phase === 'won'
                  ? '你把这车包裹全部分好并送出去了。'
                  : '下一趟慢一点，先看分区再贴胶带。'}
              </p>
              <div className="mt-3 space-y-1.5 text-left">
                <div className="flex items-center gap-2 text-[11px] font-black text-slate-600">
                  <span className="w-20">一个个找</span>
                  <span
                    data-testid="brute-bar"
                    className="h-3 rounded-full bg-amber-400"
                    style={{ width: Math.min(100, bruteMin * 8) + '%' }}
                  />
                  <span className="tabular-nums">{bruteMin} 步</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-black text-slate-600">
                  <span className="w-20">先分类</span>
                  <span
                    data-testid="sort-bar"
                    className="h-3 rounded-full bg-emerald-500"
                    style={{ width: Math.min(100, sortMin * 8) + '%' }}
                  />
                  <span className="tabular-nums">{sortMin} 步</span>
                </div>
              </div>
              <p className="mt-2 text-[11px] font-black text-slate-500">
                分类只要走一遍，找到地方再放；一个个找要来回翻。
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
