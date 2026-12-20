'use client';

/**
 * 笔画装配线（stroke-line）
 *
 * GA 式实体操作：字牌工坊接到订单，从零件箱里按笔顺把笔画一条条装进纸格。
 * 装错一笔要拆掉重来（墨水掉一格），整块字牌装完挂上墙。
 * 判定的是「下一笔对不对」，不是四选一选择题。
 *
 * 服务端权威：开局领种子 → 每题 recordGameAction(笔画 id) → 结束时服务端按同一种子
 * 重放 game-rules/stroke-line 判分（见 game-verify.verifyStrokeLine）。
 * 刻意不使用萌可元素：这是工坊，不是萌可乐园。
 */
import { useEffect, useRef, useState } from 'react';
import { sfxClick, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  buildStrokeRun,
  normalizeStrokeLevel,
  STROKE_BASE_SCORE,
  STROKE_BONUS_PER_STREAK,
  STROKE_CLEAN_BONUS,
  STROKE_LEVELS,
  STROKE_NAMES,
  STROKE_WIN_INK_BONUS,
  type StrokeId,
  type StrokeRound,
} from '@/lib/game-rules/stroke-line';
import { focusRounds } from '@/lib/game-focus';
import { strokeTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261218;

/** 装饰：工坊墙上的旧字牌（固定值，保证首帧确定） */
const WALL_SIGNS: { char: string; left: number; rot: number; delay: number }[] = [
  { char: '木', left: 6, rot: -7, delay: 0 },
  { char: '工', left: 26, rot: 5, delay: 0.6 },
  { char: '田', left: 48, rot: -3, delay: 1.2 },
  { char: '日', left: 68, rot: 8, delay: 0.3 },
  { char: '山', left: 86, rot: -6, delay: 1.6 },
];

/** 笔画的小图形（零件箱上的图案，配合笔画名一起看） */
const GLYPH: Record<StrokeId, string> = {
  heng: 'M4 16 H28',
  shu: 'M16 4 V28',
  pie: 'M24 5 Q16 16 7 27',
  dian: 'M11 10 Q16 13 19 19',
  na: 'M6 6 Q16 16 26 26',
  ti: 'M5 24 L27 12',
  hengzhe: 'M5 9 H24 Q27 9 27 12 V27',
  hengpie: 'M5 9 H25 Q19 15 10 27',
  henggou: 'M5 9 H23 Q27 12 22 15',
  shugou: 'M16 4 V22 Q16 27 10 25',
  shuzhe: 'M11 4 V24 Q11 27 15 27 H27',
  shuwangou: 'M11 4 V20 Q11 26 18 26 Q26 26 26 17',
  shuzhezhegou: 'M10 4 V12 Q10 15 13 15 H19 Q24 15 24 21 V25',
  piedian: 'M12 5 Q15 12 10 17 Q17 18 22 25',
  hengzhegou: 'M4 8 H20 Q24 8 24 12 V21 Q24 26 18 24',
};

type Phase = 'work' | 'wrong' | 'ok' | 'won' | 'lost';

function StrokeGlyph({ id, size = 30 }: { id: StrokeId; size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className="shrink-0">
      <path
        d={GLYPH[id]}
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 字形笔顺数据（public/hanzi/*.json，hanzi-writer 官方字形），按字缓存。
 *  有它就能把「已装的笔画」真实画出来——装一笔，字就多一笔，而不是只换一个进度条。
 */
const STROKE_CACHE = new Map<string, string[]>();

function useCharStrokes(char: string): string[] | null {
  const [data, setData] = useState<{ char: string; paths: string[] } | null>(null);
  useEffect(() => {
    let alive = true;
    const cached = STROKE_CACHE.get(char);
    if (cached) {
      // 走微任务，避免在 effect 里同步 setState
      void Promise.resolve().then(() => {
        if (alive) setData({ char, paths: cached });
      });
      return () => {
        alive = false;
      };
    }
    if (typeof fetch !== 'function') return;
    // 用 Promise.resolve 包一层：测试环境里的 fetch 桩可能返回 undefined
    Promise.resolve(fetch('/hanzi/' + encodeURIComponent(char) + '.json'))
      .then((res) => (res && res.ok ? res.json() : null))
      .then((json: { strokes?: string[] } | null) => {
        if (!alive || !json || !Array.isArray(json.strokes)) return;
        STROKE_CACHE.set(char, json.strokes);
        setData({ char, paths: json.strokes });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [char]);
  return data && data.char === char ? data.paths : null;
}

export default function StrokeLine({ onFinish, level }: Props) {
  const lv = normalizeStrokeLevel(level);
  const cfg = STROKE_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'stroke-line',
    maxBattery: cfg.ink,
    regen: 0,
    base: STROKE_BASE_SCORE,
    bonusPerStreak: STROKE_BONUS_PER_STREAK,
    onFinish,
  });

  const [rounds, setRounds] = useState<StrokeRound[]>(() =>
    focusRounds(buildStrokeRun(PREVIEW_SEED, lv), strokeTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [pos, setPos] = useState(0);
  const [ink, setInk] = useState(cfg.ink);
  const [phase, setPhase] = useState<Phase>('work');
  const [tip, setTip] = useState('');
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);
  const [wall, setWall] = useState<string[]>([]);

  const phaseRef = useRef<Phase>('work');
  const inkRef = useRef(cfg.ink);
  const roundIdxRef = useRef(0);
  const posRef = useRef(0);
  const cleanRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(roundIdx, rounds.length - 1)];
  const word = round.word;
  const total = word.strokes.length;
  const paths = useCharStrokes(word.char);
  const placed = word.strokes.slice(0, pos);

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

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('stroke-line') ?? timeSeed();
    setRounds(focusRounds(buildStrokeRun(seed, lv), strokeTag));
    setRoundIdx(0);
    setPos(0);
    setInk(cfg.ink);
    setWall([]);
    setTip('');
    setPop(null);
    goPhase('work');
    inkRef.current = cfg.ink;
    roundIdxRef.current = 0;
    posRef.current = 0;
    cleanRef.current = true;
    run.reset();
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  });

  function finishRun() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    run.bonus(inkRef.current * STROKE_WIN_INK_BONUS);
    run.finish();
  }

  function nextRound() {
    const nextIdx = roundIdxRef.current + 1;
    roundIdxRef.current = nextIdx;
    posRef.current = 0;
    cleanRef.current = true;
    setRoundIdx(nextIdx);
    setPos(0);
    setTip('');
    goPhase('work');
  }

  function place(id: StrokeId) {
    const now = phaseRef.current;
    if (now === 'won' || now === 'lost') return;
    const cur = rounds[roundIdxRef.current];
    // 一块装完到下一单之间有个挂墙动画窗口，这期间不再收零件
    if (!cur || posRef.current >= cur.word.strokes.length) return;
    const want = cur.word.strokes[posRef.current];
    recordGameAction(id);
    sfxClick();
    const ok = id === want;
    if (ok) {
      const gained = run.answer(true, strokeTag(round));
      sfxCorrect();
      posRef.current += 1;
      setPos(posRef.current);
      setTip('');
      popKeyRef.current += 1;
      setPop({ key: popKeyRef.current, text: '+' + gained });
      goPhase('ok');
      if (posRef.current >= cur.word.strokes.length) {
        const clean = cleanRef.current;
        if (clean) run.bonus(STROKE_CLEAN_BONUS);
        const char = cur.word.char;
        later(() => {
          sfxStar();
          setWall((w) => w.concat([char]));
          const last = roundIdxRef.current >= rounds.length - 1;
          if (last) {
            goPhase('won');
            later(finishRun, 700);
          } else {
            nextRound();
          }
        }, 900);
      } else {
        later(() => goPhase('work'), 320);
      }
      return;
    }
    // 装错一笔：墨水掉一格，提示回去拆掉重来
    run.answer(false, strokeTag(round));
    sfxWrong();
    vibrate();
    cleanRef.current = false;
    inkRef.current = Math.max(0, inkRef.current - 1);
    setInk(inkRef.current);
    goPhase('wrong');
    const left = posRef.current;
    const head = left === 0 ? '第一笔' : '第 ' + String(left + 1) + ' 笔';
    setTip(head + '不该用「' + STROKE_NAMES[id] + '」，拆掉重来～');
    if (inkRef.current <= 0) {
      later(() => {
        goPhase('lost');
        later(finishRun, 700);
      }, 900);
    }
  }

  const locked = phase === 'won' || phase === 'lost';
  const progress = Math.round((roundIdx / rounds.length) * 100);

  return (
    <div
      data-testid="stroke-line"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#241a12] text-white"
    >
      {/* 背景：工坊木墙 + 灯 */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#5a3a22_0%,#33220f_48%,#1d130a_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#2a1a0c]/95 to-transparent" />

      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        {/* HUD */}
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-amber-200/25">
              {cfg.title}
            </span>
            <span className="hidden text-[11px] font-black text-white/70 sm:inline">墨水</span>
            <div data-testid="ink" data-count={ink} className="flex items-center gap-0.5 text-sm">
              {Array.from({ length: cfg.ink }).map((_, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className={i < ink ? 'opacity-100' : 'opacity-25 grayscale'}
                >
                  🖋️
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
              <span className="hidden sm:inline">字牌</span>
              <span data-testid="sign-count" className="tabular-nums text-amber-200">
                {wall.length}
              </span>
              /{rounds.length}
            </span>
            <span
              data-testid="stroke-score"
              className="relative flex items-center gap-1 rounded-full bg-amber-300/15 px-2.5 py-1 text-sm font-black text-amber-100 ring-1 ring-amber-200/30"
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

        {/* 顾客订单 */}
        <div className="mb-2 flex items-start gap-2">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#fff6e4] text-2xl shadow-[0_3px_0_#8a5a2d]">
            <span aria-hidden="true">{round.customerEmoji}</span>
          </div>
          <div className="relative flex-1 rounded-2xl bg-[#fff6e4] px-3 py-2 text-[13px] font-bold leading-snug text-[#4a2f14] shadow-[0_3px_0_#8a5a2d]">
            <div data-testid="customer-line">{round.orderLine}</div>
            <div className="mt-0.5 text-[11px] font-black text-[#b45309]">
              {pos >= total ? (
                <>笔画齐了，这就挂上墙！</>
              ) : (
                <>
                  还要装 <b data-testid="remaining">{total - pos}</b> 画（第 {pos + 1} 画）
                </>
              )}
            </div>
          </div>
        </div>

        {/* 纸格 + 装配进度 */}
        <div className="mb-2 flex items-stretch gap-2">
          <div
            className={
              'relative flex-1 rounded-2xl bg-[#fff6e4] p-2 ring-1 ring-[#c99a5b]/60 ' +
              (phase === 'wrong' ? 'animate-[mokoShake_0.4s_ease-in-out]' : '') +
              (phase === 'ok' ? ' animate-[popIn_0.3s_ease-out]' : '')
            }
          >
            <div className="relative mx-auto max-w-[11rem]">
              <div className="grid grid-cols-2 grid-rows-2 gap-0.5">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="border border-dashed border-[#d8b183] py-3 text-center" />
                ))}
              </div>
              {paths ? (
                /* 装一笔，字上就多一笔：已装的笔画是墨色，没装的是浅色稿线 */
                <svg
                  viewBox="0 0 1024 1024"
                  aria-hidden="true"
                  data-testid="sign-preview"
                  data-placed={pos}
                  className="absolute inset-0 h-full w-full"
                >
                  {paths.map((d, i) => (
                    <path
                      key={i}
                      d={d}
                      fill={i < pos ? '#3f2712' : '#e7cba9'}
                      opacity={i < pos ? 1 : 0.6}
                    />
                  ))}
                </svg>
              ) : (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="text-6xl font-black text-[#4a2f14] opacity-[0.14]">
                    {word.char}
                  </span>
                </div>
              )}
            </div>
            <div className="absolute inset-x-0 bottom-1 text-center text-[10px] font-black text-[#a16207]">
              {word.phrase} · {word.pinyin}
            </div>
          </div>
          <div className="w-[46%] rounded-2xl bg-black/25 p-2 ring-1 ring-white/10">
            <div className="mb-1 text-[10px] font-black text-white/60">装配序列</div>
            <ol data-testid="placed" className="flex flex-wrap gap-1">
              {placed.length === 0 && (
                <li className="text-[11px] font-bold text-white/40">还没装笔画</li>
              )}
              {placed.map((s, i) => (
                <li
                  key={i}
                  className="flex items-center gap-0.5 rounded-lg bg-[#fff6e4] px-1.5 py-0.5 text-[11px] font-black text-[#4a2f14]"
                >
                  <span className="text-[9px] text-[#a16207]">{i + 1}</span>
                  <StrokeGlyph id={s} size={14} />
                  {STROKE_NAMES[s]}
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* 零件箱 */}
        <div className="rounded-2xl bg-black/25 p-2 ring-1 ring-white/10">
          <div className="mb-1 flex items-center justify-between text-[10px] font-black text-white/60">
            <span>零件箱 · 按笔顺取下一笔</span>
            <span className="text-amber-200/80">{round.parts.length} 个零件</span>
          </div>
          <div data-testid="parts" className="flex flex-wrap gap-1.5">
            {round.parts.map((id) => (
              <button
                key={id}
                type="button"
                data-testid={'part-' + id}
                onClick={() => place(id)}
                disabled={locked}
                className="flex min-w-[4.5rem] flex-1 items-center justify-center gap-1 rounded-xl border border-[#c99a5b] bg-gradient-to-b from-[#fff3dc] to-[#f2d3a0] px-2 py-1.5 text-[13px] font-black text-[#4a2f14] shadow-[0_3px_0_#8a5a2d] transition-transform enabled:hover:-translate-y-0.5 enabled:active:translate-y-0.5 disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-1"
              >
                <StrokeGlyph id={id} size={22} />
                {STROKE_NAMES[id]}
              </button>
            ))}
          </div>
        </div>

        {/* 提示条 */}
        <div className="mt-1.5 min-h-[2.2rem] rounded-2xl bg-black/25 px-3 py-1.5 text-center ring-1 ring-white/10">
          {tip ? (
            <p
              data-testid="stroke-tip"
              className="text-[11px] font-bold leading-snug text-rose-200 sm:text-xs"
            >
              {tip}
            </p>
          ) : (
            <p className="text-[11px] font-bold leading-snug text-white/60 sm:text-xs">
              {pos === 0
                ? '先想口诀：先横后竖、先撇后捺、从上到下、从左到右。'
                : '接着往下装，装完一块挂上墙！'}
            </p>
          )}
        </div>

        {/* 已挂的字牌墙 */}
        <div className="mt-2 flex items-center gap-1.5">
          <span className="text-[10px] font-black text-white/50">字牌墙</span>
          <div data-testid="sign-wall" className="flex flex-1 gap-1 overflow-x-auto">
            {wall.map((ch, i) => (
              <span
                key={i}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#fff6e4] text-sm font-black text-[#4a2f14] shadow-[0_2px_0_#8a5a2d] animate-[popIn_0.3s_ease-out]"
              >
                {ch}
              </span>
            ))}
            {Array.from({ length: Math.max(0, rounds.length - wall.length) }).map((_, i) => (
              <span
                key={'empty' + i}
                className="h-7 w-7 shrink-0 rounded-md border border-dashed border-white/20"
              />
            ))}
          </div>
          <span className="w-8 text-right text-[10px] font-black text-white/40">{progress}%</span>
        </div>
      </div>

      {/* 装饰：工坊墙上的旧招牌（低透明度，纯装饰） */}
      <div className="pointer-events-none absolute inset-x-0 top-16 h-10 overflow-hidden opacity-[0.09]">
        {WALL_SIGNS.map((s) => (
          <span
            key={s.char}
            className="absolute top-0 text-2xl font-black text-[#ffe6bf]"
            style={{ left: s.left + '%', transform: 'rotate(' + String(s.rot) + 'deg)' }}
          >
            {s.char}
          </span>
        ))}
      </div>

      {locked && (
        <div
          data-testid="stroke-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#fff6e4] p-5 text-center text-[#4a2f14] shadow-xl">
            <div className="text-3xl" aria-hidden="true">
              {phase === 'won' ? '🏮' : '🖋️'}
            </div>
            <h3 className="mt-1 text-lg font-black">
              {phase === 'won' ? '收工！字牌挂满墙' : '墨水用完了'}
            </h3>
            <p className="mt-1 text-xs font-bold text-[#a16207]">
              {phase === 'won'
                ? '今天的字牌都装好了，顾客很满意。'
                : '剩下的字牌明天再装，先记住笔顺口诀。'}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/70 py-1.5">
                <div className="text-[10px] font-black text-[#a16207]">得分</div>
                <div className="text-sm font-black">{run.score}</div>
              </div>
              <div className="rounded-xl bg-white/70 py-1.5">
                <div className="text-[10px] font-black text-[#a16207]">字牌</div>
                <div className="text-sm font-black">
                  {wall.length}/{rounds.length}
                </div>
              </div>
              <div className="rounded-xl bg-white/70 py-1.5">
                <div className="text-[10px] font-black text-[#a16207]">墨水</div>
                <div className="text-sm font-black">{ink}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
