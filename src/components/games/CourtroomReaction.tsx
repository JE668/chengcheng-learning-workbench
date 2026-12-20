'use client';

/**
 * 病句法庭（courtroom-reaction）
 *
 * 每一「堂」是一句小学中年级的句子：先敲法槌判定它「通顺」还是「有毛病」，
 * 判成有毛病还要指出病因，才能过堂。判错或庭审超时就少一次法槌，法槌用光这庭就休了。
 *
 * 服务端权威：开局领种子 → 每次敲槌 recordGameAction(['judge', v] / ['reason', i] / ['miss']) →
 * 结束时服务端按同一种子重放 game-rules/courtroom-reaction 判分（见 game-verify.verifyCourtroomReaction）。
 * 刻意不使用萌可元素：这是孩子自己开的法庭。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { useGaRun } from '@/lib/ga-hook';
import { useMountEffect } from '@/lib/use-mount-effect';
import { getGameSeed, recordGameAction } from '@/lib/game-run-client';
import { timeSeed } from '@/lib/ga-engine';
import {
  COURT_BASE_SCORE,
  COURT_LEVELS,
  COURT_PERFECT_BONUS,
  COURT_REASON_BONUS,
  COURT_STREAK_BONUS,
  COURT_TIME,
  COURT_WIN_GAVEL_BONUS,
  buildCourtRun,
  normalizeCourtLevel,
  reasonById,
} from '@/lib/game-rules/courtroom-reaction';
import { focusRounds } from '@/lib/game-focus';
import { courtTag } from '@/lib/game-rules/more-tags';

interface Props {
  onFinish: (score: number) => void;
  level?: number;
}

const PREVIEW_SEED = 20261225;

type Phase = 'play' | 'won' | 'lost';
type Stage = 'judge' | 'reason';

/** 法官席上的固定摆件（保证首帧确定） */
const BENCH = ['⚖️', '📜', '🖋️', '🔨'];

export default function CourtroomReaction({ onFinish, level }: Props) {
  const lv = normalizeCourtLevel(level);
  const cfg = COURT_LEVELS[lv - 1];
  const run = useGaRun({
    gameId: 'courtroom-reaction',
    maxBattery: cfg.gavels,
    regen: 1,
    base: COURT_BASE_SCORE,
    bonusPerStreak: COURT_STREAK_BONUS,
    onFinish,
  });

  const [seed, setSeed] = useState(PREVIEW_SEED);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('play');
  const [stage, setStage] = useState<Stage>('judge');
  const [gavels, setGavels] = useState(cfg.gavels);
  const [left, setLeft] = useState(COURT_TIME);
  const [tip, setTip] = useState('先读一遍卷宗上的句子，再敲下你的判断。');
  const [shake, setShake] = useState(false);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);
  const [pop, setPop] = useState<{ key: number; text: string } | null>(null);

  const phaseRef = useRef<Phase>('play');
  const stageRef = useRef<Stage>('judge');
  const idxRef = useRef(0);
  const gavelsRef = useRef(cfg.gavels);
  const cleanRef = useRef(true);
  const popKeyRef = useRef(0);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const timeoutRef = useRef<() => void>(() => {});

  const rounds = useMemo(() => focusRounds(buildCourtRun(seed, lv), courtTag), [seed, lv]);
  const roundsRef = useRef(rounds);
  // 渲染期不写 ref（react-hooks/refs）：换种子后由 effect 同步
  useEffect(() => {
    roundsRef.current = rounds;
  }, [rounds]);
  const round = rounds[Math.min(idx, rounds.length - 1)];

  function goPhase(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function goStage(next: Stage) {
    stageRef.current = next;
    setStage(next);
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

  function finishRun() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    run.finish();
  }

  function loseGavel() {
    gavelsRef.current -= 1;
    setGavels(gavelsRef.current);
    cleanRef.current = false;
    setShake(true);
    later(() => setShake(false), 460);
  }

  function nextRound() {
    setFlash(null);
    if (idxRef.current + 1 >= roundsRef.current.length) {
      sfxStar();
      goPhase('won');
      later(() => {
        // 与服务端 verifyCourtroomReaction 同口径：整庭一次没判错再 +8，再按剩余法槌给奖励
        const perfect = cleanRef.current ? COURT_PERFECT_BONUS : 0;
        run.bonus(perfect + gavelsRef.current * COURT_WIN_GAVEL_BONUS);
        finishRun();
      }, 700);
      return;
    }
    idxRef.current += 1;
    setIdx(idxRef.current);
    goStage('judge');
    setLeft(COURT_TIME);
    setTip('下一堂开庭，先读卷宗上的句子。');
  }

  function afterMistake() {
    if (gavelsRef.current <= 0) {
      goPhase('lost');
      later(() => finishRun(), 800);
      return;
    }
    later(() => nextRound(), 1000);
  }

  function judge(verdict: 'bad' | 'ok') {
    if (phaseRef.current !== 'play' || stageRef.current !== 'judge') return;
    const r = roundsRef.current[idxRef.current];
    if (!r) return;
    recordGameAction(['judge', verdict]);
    const ok = (verdict === 'bad') === r.bad;
    if (!ok) {
      sfxWrong();
      vibrate();
      run.answer(false, courtTag(round));
      loseGavel();
      setTip(
        verdict === 'bad'
          ? '这一句其实说得通，不用改。看看主语、搭配和语序。'
          : '这一句确实有毛病，再读一遍，找找哪儿说不通。'
      );
      afterMistake();
      return;
    }
    sfxCorrect();
    run.answer(true, courtTag(round));
    if (!r.bad) {
      setFlash('ok');
      bump('+ 过堂');
      setTip(r.tip);
      later(() => nextRound(), 1000);
      return;
    }
    setFlash('bad');
    goStage('reason');
    setTip('判对了！再说出它的病因。');
  }

  function pickReason(pick: number) {
    if (phaseRef.current !== 'play' || stageRef.current !== 'reason') return;
    const r = roundsRef.current[idxRef.current];
    if (!r) return;
    recordGameAction(['reason', pick]);
    if (pick !== r.answerIndex) {
      sfxWrong();
      vibrate();
      run.answer(false, courtTag(round));
      loseGavel();
      setTip('病因说得不对：' + reasonById(r.options[r.answerIndex]).hint);
      goStage('judge');
      afterMistake();
      return;
    }
    sfxCorrect();
    run.answer(true, courtTag(round));
    run.bonus(COURT_REASON_BONUS);
    bump('+' + COURT_REASON_BONUS + ' 一锤定音');
    setTip(r.tip);
    goStage('judge');
    later(() => nextRound(), 1100);
  }

  function handleTimeout() {
    if (phaseRef.current !== 'play' || stageRef.current !== 'judge') return;
    const r = roundsRef.current[idxRef.current];
    if (!r) return;
    recordGameAction(['miss']);
    sfxWrong();
    vibrate();
    run.answer(false, courtTag(round));
    loseGavel();
    setTip('庭审超时了，这一堂作废，法槌少一次。');
    afterMistake();
  }

  useEffect(() => {
    timeoutRef.current = handleTimeout;
  });

  // 每一堂的庭审计时：只在「判定」阶段走表
  useEffect(() => {
    if (phase !== 'play' || stage !== 'judge') return undefined;
    let n = 0;
    const id = window.setInterval(() => {
      n += 1;
      setLeft(COURT_TIME - n);
      if (n >= COURT_TIME) {
        window.clearInterval(id);
        timeoutRef.current();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, stage, idx, seed]);

  useMountEffect(() => {
    finishedRef.current = false;
    const real = getGameSeed('courtroom-reaction') ?? timeSeed();
    setSeed(real);
    idxRef.current = 0;
    setIdx(0);
    gavelsRef.current = cfg.gavels;
    setGavels(cfg.gavels);
    cleanRef.current = true;
    setLeft(COURT_TIME);
    setShake(false);
    setFlash(null);
    setPop(null);
    setTip('先读一遍卷宗上的句子，再敲下你的判断。');
    goStage('judge');
    goPhase('play');
    run.reset();
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  });

  const timePct = Math.max(0, Math.min(100, Math.round((left / COURT_TIME) * 100)));

  return (
    <div
      data-testid="courtroom-reaction"
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#2a1c12] text-[#f7ecd2]"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#5a3a1f_0%,#3a2515_55%,#1e1209_100%)]"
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
              data-testid="gavel-count"
              data-count={gavels}
              className="flex items-center gap-0.5 text-[11px] font-black text-amber-100/90"
            >
              {Array.from({ length: cfg.gavels }, (_, i) => (
                <span key={i} className={i < gavels ? '' : 'opacity-25 grayscale'}>
                  🔨
                </span>
              ))}
              <span className="ml-1 tabular-nums">
                {gavels}/{cfg.gavels}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-amber-100/80">
            {run.streak >= 2 ? <span data-testid="streak">🔥 连对 {run.streak}</span> : null}
            <span data-testid="case-count" data-count={idx} className="tabular-nums">
              {Math.min(idx + 1, rounds.length)}/{rounds.length} 堂
            </span>
            <span
              data-testid="court-score"
              className="relative flex items-center gap-1 rounded-full bg-amber-300/15 px-2.5 py-1 text-sm font-black text-amber-100"
            >
              <span aria-hidden>🪙</span>
              <span className="tabular-nums">{run.score}</span>
              {pop ? (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute -top-4 right-0 animate-[fadeUp_0.8s_ease-out_both] text-xs font-black text-amber-200"
                >
                  {pop.text}
                </span>
              ) : null}
            </span>
          </div>
        </div>

        <div
          data-testid="order"
          className="mb-2 flex items-center gap-3 rounded-2xl bg-[#f7ecd2] px-3 py-2 text-[#3a2515] shadow-[0_4px_0_rgba(0,0,0,0.3)]"
        >
          <span aria-hidden className="text-4xl leading-none">
            ⚖️
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#8a6a3a]">
              court session
            </p>
            <p className="text-[12.5px] font-bold leading-snug">{round.orderLine}</p>
          </div>
          <span aria-hidden className="flex shrink-0 items-center gap-0.5 text-sm opacity-70">
            {BENCH.map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </span>
        </div>

        <div
          data-testid="court-timer"
          data-left={left}
          className="mb-2 flex items-center gap-2 rounded-xl bg-black/30 px-2.5 py-1 ring-1 ring-white/10"
        >
          <span className="text-[10px] font-black text-amber-100/60">庭审计时</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/40">
            <span
              className={
                'block h-full rounded-full transition-all duration-1000 ' +
                (timePct > 40 ? 'bg-emerald-400' : timePct > 20 ? 'bg-amber-400' : 'bg-rose-500')
              }
              style={{ width: timePct + '%' }}
            />
          </span>
          <span className="tabular-nums text-[11px] font-black text-amber-100/80">{left}s</span>
        </div>

        <div
          data-testid="docket"
          className={
            'rounded-3xl bg-[#fbf3dd] px-3 py-4 text-center text-[#3a2515] shadow-[0_4px_0_rgba(0,0,0,0.3)] ' +
            (shake ? 'animate-[mokoShake_0.4s_ease-in-out]' : '')
          }
        >
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#8a6a3a]">卷宗</p>
          <p className="mt-1 text-[17px] font-black leading-snug sm:text-xl">{round.text}</p>
          {flash ? (
            <p
              className={
                'mt-2 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-black ' +
                (flash === 'ok' ? 'bg-emerald-200 text-emerald-900' : 'bg-rose-200 text-rose-900')
              }
            >
              {flash === 'ok' ? '✔ 通顺' : '✘ 有毛病'}
            </p>
          ) : null}
        </div>

        {stage === 'judge' ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="verdict-ok"
              disabled={phase !== 'play'}
              onClick={() => judge('ok')}
              className="h-14 rounded-2xl bg-gradient-to-b from-[#9ad7a4] to-[#4e9c62] text-base font-black text-[#12351d] shadow-[0_4px_0_#2f6b3f] transition hover:-translate-y-0.5 active:translate-y-0.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
            >
              ✔ 通顺
            </button>
            <button
              type="button"
              data-testid="verdict-bad"
              disabled={phase !== 'play'}
              onClick={() => judge('bad')}
              className="h-14 rounded-2xl bg-gradient-to-b from-[#ef9a7c] to-[#b4462e] text-base font-black text-[#3a120a] shadow-[0_4px_0_#7a2c1c] transition hover:-translate-y-0.5 active:translate-y-0.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200"
            >
              ✘ 有毛病
            </button>
          </div>
        ) : (
          <div
            data-testid="reason-panel"
            className="mt-2 rounded-2xl bg-black/30 p-2 ring-1 ring-white/10"
          >
            <p className="mb-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-amber-100/60">
              病因是什么
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {round.options.map((id, pos) => (
                <button
                  key={id}
                  type="button"
                  data-testid={'reason-' + pos}
                  data-reason={id}
                  disabled={phase !== 'play'}
                  onClick={() => pickReason(pos)}
                  className="min-h-[3.5rem] rounded-xl bg-gradient-to-b from-[#f6dcae] to-[#d8a45c] px-1.5 py-1 text-[11px] font-black leading-tight text-[#3a2515] shadow-[0_3px_0_#8a5a2d] transition hover:-translate-y-0.5 active:translate-y-0.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
                >
                  {reasonById(id).label}
                </button>
              ))}
            </div>
          </div>
        )}

        <p
          data-testid="court-tip"
          className="mt-2 rounded-xl bg-black/30 px-2.5 py-1.5 text-[11px] font-bold leading-snug text-amber-100/80 ring-1 ring-white/5"
        >
          {tip}
        </p>
      </div>

      {phase === 'play' ? null : (
        <div
          data-testid="court-result"
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm animate-[fadeUp_0.3s_ease-out_both]"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#fbf3dd] p-5 text-center text-[#3a2515] shadow-[0_10px_30px_rgba(0,0,0,0.4)]">
            <div aria-hidden className="text-4xl">
              {phase === 'won' ? '⚖️' : '📜'}
            </div>
            <h2 className="mt-1 text-xl font-black">
              {phase === 'won' ? '今天全部退庭！' : '法槌用完了'}
            </h2>
            <p className="mt-1 text-sm font-bold text-[#8a6a3a]">
              {phase === 'won'
                ? '审完 ' + rounds.length + ' 堂，还剩 ' + gavels + ' 次法槌。'
                : '这一庭先休了，把语序和搭配再理一理，下次开庭再来。'}
            </p>
            <p className="mt-3 text-2xl font-black tabular-nums">{run.score} 分</p>
            <p className="mt-1 text-xs font-bold text-[#a2622a]">
              {phase === 'won'
                ? '剩余法槌奖励 +' + gavels * COURT_WIN_GAVEL_BONUS
                : '读句子时先找主语，再看动词和谁搭配。'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
