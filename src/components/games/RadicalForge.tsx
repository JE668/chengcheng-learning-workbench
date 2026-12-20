'use client';

/**
 * 偏旁锻造铺（radical-forge）
 *
 * 铺子的招牌上写着今天要打的那个字。孩子从部件架上先取偏旁（左半）、再取右半，
 * 两半合起来才是一个字。取错就废一滴墨，字坯要重打（那张卡还能再用）。
 *
 * 服务端权威：开局领种子 → 每取一块部件 recordGameAction(['part', 下标]) →
 * 结束时服务端按同一种子重放 game-rules/radical-forge 判分（见 game-verify.verifyRadicalForge）。
 */
import { useDropDrag } from '@/lib/use-drop-drag';
import { useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  FORGE_BASE_SCORE,
  FORGE_FAMILY_BONUS,
  FORGE_LEVELS,
  FORGE_PERFECT_BONUS,
  FORGE_STREAK_BONUS,
  FORGE_WIN_INK_BONUS,
  buildForgeRun,
  familyChars,
  normalizeForgeLevel,
  type ForgeRound,
} from '@/lib/game-rules/radical-forge';
import { focusRounds } from '@/lib/game-focus';
import { forgeTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261222;

type Phase = 'forge' | 'won' | 'lost';

/** 铺子里的固定陈设（保证首帧确定） */
const PROPS = ['🔨', '🪵', '🔥', '🧰'];

const START_TIP = '招牌上是要打的字：先挑偏旁，再挑右半，两半都对才成字。';

export default function RadicalForge({ onFinish, level }: Props) {
  const lv = normalizeForgeLevel(level);
  const cfg = FORGE_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'radical-forge',
    maxBattery: cfg.ink,
    regen: 0,
    base: FORGE_BASE_SCORE,
    bonusPerStreak: FORGE_STREAK_BONUS,
    onFinish,
  });

  const [rounds, setRounds] = useState<ForgeRound[]>(() =>
    focusRounds(buildForgeRun(PREVIEW_SEED, lv), forgeTag)
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [slot, setSlot] = useState(0);
  const [used, setUsed] = useState<number[]>([]);
  const [ink, setInk] = useState(cfg.ink);
  const [phase, setPhase] = useState<Phase>('forge');
  const [forging, setForging] = useState(false);
  const [shake, setShake] = useState<number | null>(null);
  const [tip, setTip] = useState(START_TIP);
  // 拖拽落点决定槽位：只有「下一个该填的槽」才接牌，其余提示按顺序来
  const drag = useDropDrag({
    onDrop: (payload, el) => {
      const target = Number(String(el.getAttribute('data-drop')).replace('slot-', ''));
      if (target !== slot) {
        setTip('按顺序来：先放左边偏旁，再放右半。');
        return;
      }
      place(Number(payload));
    },
  });
  /** 同家族连击：连上几对、这一对摆出来的家族字（认字彩蛋） */
  const [familyPairs, setFamilyPairs] = useState(0);
  const [familyNote, setFamilyNote] = useState<string | null>(null);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('forge');
  const roundsRef = useRef<ForgeRound[]>(rounds);
  const roundIdxRef = useRef(0);
  const slotRef = useRef(0);
  const usedRef = useRef<number[]>([]);
  const inkRef = useRef(cfg.ink);
  const forgingRef = useRef(false);
  const perfectRef = useRef(true);
  const popKeyRef = useRef(0);
  const familyPairsRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const round = rounds[Math.min(roundIdx, rounds.length - 1)];
  const target = round ? round.target : null;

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
    const next = focusRounds(buildForgeRun(seed, lv), forgeTag);
    roundsRef.current = next;
    setRounds(next);
    roundIdxRef.current = 0;
    slotRef.current = 0;
    usedRef.current = [];
    inkRef.current = cfg.ink;
    forgingRef.current = false;
    perfectRef.current = true;
    setRoundIdx(0);
    setSlot(0);
    setUsed([]);
    setInk(cfg.ink);
    setForging(false);
    setShake(null);
    setPop(null);
    familyPairsRef.current = 0;
    setFamilyPairs(0);
    setFamilyNote(null);
    setTip(START_TIP);
    goPhase('forge');
  }

  useMountEffect(() => {
    finishedRef.current = false;
    const seed = getGameSeed('radical-forge') ?? timeSeed();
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

  function nextChar() {
    forgingRef.current = false;
    perfectRef.current = true;
    setForging(false);
    setShake(null);
    setTip('新字坯上架了，先看招牌，再挑偏旁。');
  }

  function place(idx: number) {
    if (phaseRef.current !== 'forge' || forgingRef.current) return;
    const current = roundsRef.current[roundIdxRef.current];
    if (!current) return;
    if (usedRef.current.includes(idx)) return;
    const part = current.rack[idx];
    if (part === undefined) return;
    const want = slotRef.current === 0 ? current.target.left : current.target.right;
    recordGameAction(['part', idx]);
    if (part !== want) {
      run.answer(false, forgeTag(round));
      sfxWrong();
      vibrate();
      perfectRef.current = false;
      inkRef.current = Math.max(0, inkRef.current - 1);
      setInk(inkRef.current);
      setShake(idx);
      later(() => setShake(null), 460);
      setTip(
        '「' +
          part +
          '」不是这个字的' +
          (slotRef.current === 0 ? '偏旁' : '右半') +
          '，废一滴墨。字坯还在，换个部件再打。'
      );
      if (inkRef.current <= 0) {
        later(() => {
          goPhase('lost');
          later(finishRun, 700);
        }, 900);
      }
      return;
    }
    const gained = run.answer(true, forgeTag(round));
    sfxCorrect();
    bump('+' + gained);
    usedRef.current = usedRef.current.concat([idx]);
    setUsed(usedRef.current);
    slotRef.current += 1;
    setSlot(slotRef.current);
    if (slotRef.current < 2) {
      setTip('「' + part + '」放对了，再挑右半。');
      return;
    }
    // 两半都放上：这个字打成了
    sfxStar();
    forgingRef.current = true;
    setForging(true);
    // 同家族彩蛋：连续两个字共用一个右半，就把整个家族摆出来认一遍。
    const prevRound = roundIdxRef.current > 0 ? roundsRef.current[roundIdxRef.current - 1] : null;
    const sameFamily = prevRound !== null && prevRound.target.right === current.target.right;
    if (sameFamily) {
      familyPairsRef.current += 1;
      setFamilyPairs(familyPairsRef.current);
      const fam = familyChars(current.target.right, lv);
      setFamilyNote(
        '同一个右半「' +
          current.target.right +
          '」：' +
          fam.map((c) => c.char).join('、') +
          '，它们都是' +
          current.target.right +
          '字家族。'
      );
      bump('+' + FORGE_FAMILY_BONUS + ' 同家族');
    } else {
      setFamilyNote(null);
    }
    if (perfectRef.current) {
      run.bonus(FORGE_PERFECT_BONUS);
      bump('+' + FORGE_PERFECT_BONUS + ' 完美');
      setTip('「' + current.target.char + '」打成了！一次都没取错。');
    } else {
      setTip('「' + current.target.char + '」打成了！');
    }
    const last = roundIdxRef.current + 1 >= roundsRef.current.length;
    if (last) {
      goPhase('won');
      later(() => {
        run.bonus(familyPairsRef.current * FORGE_FAMILY_BONUS);
        run.bonus(inkRef.current * FORGE_WIN_INK_BONUS);
        finishRun();
      }, 800);
      return;
    }
    roundIdxRef.current += 1;
    slotRef.current = 0;
    usedRef.current = [];
    later(() => {
      setRoundIdx(roundIdxRef.current);
      setSlot(0);
      setUsed([]);
      nextChar();
    }, 800);
  }

  const slotParts = target ? [target.left, target.right] : ['', ''];
  const slotLabels = ['偏旁', '右半'];

  return (
    <div
      data-testid="radical-forge"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#1d1409] text-amber-50"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#7a4a1e_0%,#4a2c12_46%,#1d1409_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(to_top,rgba(255,170,60,0.18),transparent)]"
      />
      <div className="relative p-2.5 pb-[calc(5.75rem_+_env(safe-area-inset-bottom))] sm:p-3 md:pb-3">
        <div
          data-testid="ga-hud"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-black/35 px-3 py-1.5 ring-1 ring-white/10"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-300/15 px-2 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-amber-200/25">
              {cfg.title}
            </span>
            <span
              data-testid="ink-count"
              data-count={ink}
              className="flex items-center gap-0.5 text-[11px] font-black text-amber-100/90"
            >
              {Array.from({ length: cfg.ink }, (_, i) => (
                <span key={i} className={i < ink ? '' : 'opacity-25 grayscale'}>
                  🖋️
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {ink}/{cfg.ink}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-amber-100/80">
            {familyPairs > 0 ? (
              <span data-testid="family-count" data-count={familyPairs}>
                🧬 同家族 {familyPairs}
              </span>
            ) : null}
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="char-count" data-count={roundIdx} className="tabular-nums">
              {Math.min(roundIdx + 1, rounds.length)}/{rounds.length}
            </span>
            <span
              data-testid="forge-score"
              className="relative flex items-center gap-1 rounded-full bg-amber-300/15 px-2.5 py-1 text-sm font-black text-amber-100"
            >
              <span aria-hidden>🪙</span>
              <span className="tabular-nums">{run.score}</span>
              {pop ? (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute -top-4 right-0 animate-[fadeUp_0.8s_ease-out_both] text-xs font-black text-lime-200"
                >
                  {pop.text}
                </span>
              ) : null}
            </span>
          </div>
        </div>

        {/* ── 招牌 ─────────────────────────────────────── */}
        <div
          data-testid="sign"
          className={
            'mb-2 flex items-center justify-between gap-3 rounded-2xl bg-[#f3dcb0] px-3 py-2 text-[#3a2408] shadow-[0_3px_0_#8a5a2d]' +
            (shake !== null ? ' animate-[mokoShake_0.4s_ease-in-out]' : '')
          }
        >
          <div className="min-w-0">
            <p className="text-[10px] font-black tracking-[0.2em] text-[#8a5a2d]">
              第 {Math.min(roundIdx + 1, rounds.length)} 块字坯
            </p>
            <p className="text-sm font-black leading-snug">{round ? round.prompt : ''}</p>
          </div>
          <div className="shrink-0 text-center">
            <span className="block text-[9px] font-black text-[#8a5a2d]">要打的字</span>
            <span className="block text-4xl font-black leading-none">
              {target ? target.char : '？'}
            </span>
          </div>
        </div>

        {familyNote ? (
          <p
            data-testid="family-note"
            className="mb-2 rounded-2xl bg-lime-300/15 px-3 py-1.5 text-[11px] font-black leading-snug text-lime-100 ring-1 ring-lime-200/30"
          >
            🧬 同家族 ×{familyPairs} · {familyNote}
          </p>
        ) : null}

        {/* ── 字坯与铁砧 ───────────────────────────────── */}
        <div
          data-testid="anvil"
          className="relative mb-2 rounded-2xl bg-black/30 px-3 pt-2 pb-3 ring-1 ring-white/10"
        >
          <span className="text-[10px] font-black text-amber-100/70">
            {PROPS[roundIdx % PROPS.length]} 铁砧上拼字：先偏旁、再右半
          </span>
          <div className="mt-1.5 flex items-center justify-center gap-2">
            {[0, 1].map((i) => {
              const filled = slot > i;
              return (
                <div key={i} className="flex items-center gap-2">
                  {i === 1 ? (
                    <span aria-hidden className="text-lg font-black text-amber-100/40">
                      +
                    </span>
                  ) : null}
                  <div
                    data-testid={'slot-' + i}
                    data-drop={'slot-' + i}
                    data-filled={filled ? 1 : 0}
                    className={
                      'flex h-16 w-16 flex-col items-center justify-center rounded-xl border-2 border-dashed ' +
                      (filled
                        ? 'border-lime-300/70 bg-gradient-to-b from-[#fff6d8] to-[#f0cf8a] text-[#3a2408] shadow-[0_3px_0_#8a5a2d]'
                        : 'border-amber-200/30 bg-white/5 text-amber-100/40')
                    }
                  >
                    <span className="text-3xl font-black leading-none">
                      {filled ? slotParts[i] : '？'}
                    </span>
                    <span className="mt-0.5 text-[9px] font-bold opacity-70">{slotLabels[i]}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── 部件架 ───────────────────────────────────── */}
        <div data-testid="rack" className="mb-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {(round ? round.rack : []).map((part, i) => {
            const done = used.includes(i);
            const bad = shake === i;
            return (
              <button
                key={i}
                type="button"
                data-testid={'part-' + i}
                data-part={part}
                data-used={done ? 1 : 0}
                disabled={done || phase !== 'forge' || forging}
                onPointerDown={(e) => drag.begin(String(i), part, e)}
                onClick={() => {
                  if (drag.consumeClick()) return;
                  place(i);
                }}
                className={
                  'tap flex h-14 touch-none items-center justify-center rounded-xl text-3xl font-black shadow-[0_3px_0_#8a5a2d] transition-all ' +
                  (done
                    ? 'bg-white/10 text-white/25 shadow-none'
                    : bad
                      ? 'bg-[#ffd9d9] text-[#7a2c2c] animate-[mokoShake_0.4s_ease-in-out]'
                      : 'bg-gradient-to-b from-[#fff6d8] to-[#f0cf8a] text-[#3a2408] active:translate-y-0.5')
                }
              >
                {part}
              </button>
            );
          })}
        </div>

        <p
          data-testid="forge-tip"
          className="min-h-[2.5rem] rounded-2xl bg-black/30 px-3 py-2 text-xs font-bold leading-snug text-amber-50/90 ring-1 ring-white/10"
        >
          {tip}
        </p>

        {phase !== 'forge' && (
          <div
            data-testid="forge-result"
            className="mt-2 rounded-2xl bg-[#f3dcb0] px-4 py-3 text-center text-[#3a2408] shadow-[0_4px_0_#8a5a2d]"
          >
            <p className="text-lg font-black">
              {phase === 'won' ? '🎉 全部打成！' : '🖋️ 墨用完了…'}
            </p>
            <p className="mt-1 text-sm font-bold">
              {phase === 'won'
                ? '今天这批字坯全出炉了，还剩 ' + ink + ' 滴墨。'
                : '还差一点点，下次先认准偏旁再下手。'}
            </p>
            <p className="mt-1 text-xs text-[#8a5a2d]">本局得分 {run.score}</p>
          </div>
        )}
      </div>
      {drag.ghost ? (
        <div
          data-testid="drag-ghost"
          style={{ left: drag.ghost.x, top: drag.ghost.y }}
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-gradient-to-b from-[#fff6d8] to-[#f0cf8a] px-4 py-2 text-3xl font-black text-[#3a2408] shadow-[0_3px_0_#8a5a2d]"
        >
          {drag.ghost.text}
        </div>
      ) : null}
    </div>
  );
}
