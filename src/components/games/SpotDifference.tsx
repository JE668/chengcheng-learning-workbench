'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { speakZh, praise } from '@/lib/speak';
import { makeRng } from '@/lib/ga-engine';
import { useGaRun } from '@/lib/ga-hook';
import { GaHud } from './GaHud';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { useMountEffect, useUpdateEffect } from '@/lib/use-mount-effect';

import { TOTAL_ROUNDS, BATTERY, Rng, Round, makeRound } from '@/lib/game-rules/spot-difference';
import { panelTag } from '@/lib/game-rules/miss-tags';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';

// 火眼金睛 · 侦探社：左右两张现场照片只有一处不一样，孩子点出那一格来破案。
// GA 化：确定性案卷（?seed= 复现同一组）、好奇电量（看错耗电、找对回电）、一局复盘。
// 2026-12-22 重做：旧版是白格子直接贴在页面底色上，与深色乐园割裂；
// 且找对时 speakZh + praise 同时发声、看错时每点一次都说一句。现在统一到侦探桌舞台，
// 找对只报一句静态表扬，看错语音 1.2s 内最多一句；所有定时器在卸载时清掉。
const NEXT_ROUND_MS = 1200;
const SHAKE_MS = 600;
const WRONG_VOICE_GAP_MS = 1200;

function fmtBattery(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

// react-hooks/purity 不允许在组件体内直接写 Date.now()；节流用的时钟读一眼即可。
function nowMs(): number {
  return Date.now();
}

export default function SpotDifference({
  onFinish,
  level = 1,
}: {
  onFinish: (score: number) => void;
  level?: number;
}) {
  const lv = Math.min(3, Math.max(1, level));
  const baseSeed = lv * 1301 + 37;
  const rngRef = useRef<Rng>(makeRng(baseSeed));
  // 首帧确定性（SSR 一致性）：固定种子出题，挂载后换种子。
  const [r, setR] = useState<Round>(() => makeRound(makeRng(baseSeed), lv));
  const [round, setRound] = useState(0);
  const roundRef = useRef(0);
  const [found, setFound] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [shake, setShake] = useState<{ panel: 'l' | 'r'; i: number } | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [pop, setPop] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const voicedAtRef = useRef(-Infinity);
  const ga = useGaRun({ gameId: 'spot-difference', onFinish, maxBattery: BATTERY });
  const gaFinish = ga.finish;
  const gaIsFinished = ga.isFinished;

  const later = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  }, []);

  const resetForLevel = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
    rngRef.current = makeRng(getGameSeed('spot-difference') ?? Date.now() >>> 0);
    roundRef.current = 0;
    setRound(0);
    setR(makeRound(rngRef.current, lv));
    setFound(false);
    setTip(null);
    setShake(null);
    setPop(null);
  }, [lv]);

  // 挂载后换成 URL 种子 / 时间种子；换档时重发一卷新案卷。
  useMountEffect(resetForLevel);
  useUpdateEffect(resetForLevel, [lv]);

  useEffect(
    () => () => {
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];
    },
    []
  );

  const finish = useCallback(() => {
    if (gaIsFinished()) return;
    setDone(true);
    gaFinish();
  }, [gaIsFinished, gaFinish]);

  useUpdateEffect(() => {
    if (!done && ga.battery <= 0) finish();
  }, [ga.battery, done, finish]);

  function tap(panel: 'l' | 'r', i: number) {
    if (found || done) return;
    recordGameAction(i);
    if (i === r.diff) {
      setFound(true);
      setShake(null);
      setTip(null);
      setPop(ga.answer(true, panelTag(panel)));
      try {
        sfxCorrect();
        navigator.vibrate?.(30);
      } catch {}
      // 只报一句：表扬走预生成静态音（断网也能播），不再和 speakZh 叠音。
      praise();
      later(() => {
        if (roundRef.current + 1 >= TOTAL_ROUNDS) {
          finish();
          return;
        }
        roundRef.current += 1;
        setRound(roundRef.current);
        setR(makeRound(rngRef.current, lv));
        setFound(false);
        setPop(null);
      }, NEXT_ROUND_MS);
    } else {
      setMistakes((m) => m + 1);
      ga.answer(false, panelTag(panel));
      setShake({ panel, i });
      setTip('这两格一模一样，再找找别处～');
      try {
        sfxWrong();
        navigator.vibrate?.([30, 30, 30]);
      } catch {}
      const now = nowMs();
      if (now - voicedAtRef.current >= WRONG_VOICE_GAP_MS) {
        voicedAtRef.current = now;
        speakZh('这里一样哦，再找找不一样的～', 0.85);
      }
      later(() => {
        setShake((cur) => (cur && cur.panel === panel && cur.i === i ? null : cur));
      }, SHAKE_MS);
    }
  }

  const panels: ('l' | 'r')[] = ['l', 'r'];
  return (
    <div
      data-testid="spot-difference"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#0d1a2b] text-slate-50 ring-1 ring-white/10"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#1f3a5c_0%,#142a44_52%,#0d1a2b_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-amber-300/10 blur-2xl"
      />
      <div className="relative p-3 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-4 md:pb-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-full bg-amber-300/20 px-2.5 py-1 text-[11px] font-black text-amber-100 ring-1 ring-amber-200/30">
            <span aria-hidden>🔍</span> 侦探社 · 找不同
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-slate-100">
            <span data-testid="spot-round" data-count={round} className="tabular-nums">
              第 {Math.min(round + 1, TOTAL_ROUNDS)} / {TOTAL_ROUNDS} 案
            </span>
            <span data-testid="spot-mistakes" data-count={mistakes} className="tabular-nums">
              看错 {mistakes}
            </span>
          </div>
        </div>
        <GaHud
          tone="dark"
          battery={ga.battery}
          maxBattery={ga.maxBattery}
          score={ga.score}
          streak={ga.streak}
        />
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div data-testid="spot-pips" data-count={round} className="flex items-center gap-1.5">
            {Array.from({ length: TOTAL_ROUNDS }, (_, i) => (
              <span
                key={i}
                data-testid={'spot-pip-' + i}
                data-found={i < round ? '1' : '0'}
                className={
                  'inline-block h-2 w-2 rounded-full ' +
                  (i < round ? 'bg-emerald-400' : 'bg-white/25')
                }
              />
            ))}
          </div>
          <span
            data-testid="spot-battery"
            data-count={ga.battery}
            className="text-[11px] font-black tabular-nums text-amber-100"
          >
            ⚡ 电量 {fmtBattery(ga.battery)}
          </span>
        </div>
        <p className="mb-3 text-center text-[13px] font-bold text-slate-100">
          左右两幅图只有 <span className="text-amber-200">一处</span> 不一样，点出它！
        </p>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3">
          {panels.map((panel) => (
            <div
              key={panel}
              data-testid={'spot-panel-' + panel}
              className="rounded-2xl bg-[#fbf3df] p-2 shadow-[0_6px_0_rgba(0,0,0,0.28)] ring-2 ring-amber-200/60"
            >
              <div className="mb-1.5 flex items-center justify-between px-1">
                <span className="text-[11px] font-black tracking-wide text-amber-900">
                  {panel === 'l' ? '📷 左图' : '📷 右图'}
                </span>
                <span className="text-[10px] font-bold text-amber-800">现场照片</span>
              </div>
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: 'repeat(' + r.cols + ', minmax(0, 1fr))' }}
              >
                {(panel === 'l' ? r.left : r.right).map((emoji, i) => {
                  const hit = found && i === r.diff;
                  const isShake = !found && shake?.panel === panel && shake.i === i;
                  return (
                    <button
                      key={panel + '-' + i}
                      data-testid={'spot-' + panel + '-' + i}
                      data-found={hit ? '1' : '0'}
                      data-shake={isShake ? '1' : '0'}
                      onClick={() => tap(panel, i)}
                      disabled={found || done}
                      aria-label={(panel === 'l' ? '左图' : '右图') + ' 第 ' + (i + 1) + ' 格'}
                      className={
                        'relative aspect-square flex items-center justify-center rounded-xl text-2xl sm:text-3xl leading-none transition ' +
                        (hit
                          ? 'bg-emerald-100 ring-4 ring-emerald-500 scale-105 animate-[celebratePop_0.3s_ease-out]'
                          : isShake
                            ? 'bg-rose-100 ring-4 ring-rose-500 animate-[mokoShake_0.4s_ease-in-out]'
                            : 'bg-white ring-1 ring-amber-900/10 active:scale-90')
                      }
                    >
                      <span aria-hidden>{emoji}</span>
                      {hit && (
                        <span
                          aria-hidden
                          className="absolute -right-1 -top-1 rounded-full bg-emerald-500 px-1 text-[10px] font-black text-white"
                        >
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex min-h-[2.5rem] items-center justify-center">
          {found ? (
            <p
              data-testid="spot-banner"
              role="status"
              className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-2xl bg-emerald-500/25 px-3.5 py-1.5 text-sm font-black text-emerald-100 ring-1 ring-emerald-300/50 animate-[celebratePop_0.35s_ease-out]"
            >
              🎉 找到了！第 {Math.min(round + 1, TOTAL_ROUNDS)} 案告破
              {pop !== null && (
                <span data-testid="spot-pop" className="text-amber-200">
                  +{pop}
                </span>
              )}
              {round + 1 < TOTAL_ROUNDS && (
                <span className="w-full text-center text-[11px] font-bold text-emerald-100">
                  下一案马上来…
                </span>
              )}
            </p>
          ) : tip ? (
            <p
              data-testid="spot-tip"
              role="status"
              className="rounded-full bg-rose-500/25 px-3.5 py-1.5 text-[13px] font-bold text-rose-100 ring-1 ring-rose-300/40"
            >
              {tip}
            </p>
          ) : (
            <p className="text-[11px] font-bold text-slate-200/80">点错会耗电，看准了再点</p>
          )}
        </div>
      </div>
    </div>
  );
}
