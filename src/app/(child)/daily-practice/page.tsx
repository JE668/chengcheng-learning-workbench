'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GuideModal } from '@/components/GuideModal';
import { pickMokoLine } from '@/components/study/MokoPraise';
import type {
  PracticeDayRecord,
  PracticeQuestion,
  PracticeSubmitResult,
} from '@/lib/daily-practice';
import { sfxComplete, sfxCorrect, sfxStar, sfxWrong } from '@/lib/sfx';
import { MAX_PRACTICE_RESPONSE_MS } from '@/lib/mastery';
import { playTts, prefetchTtsBatch, toEdgeRate } from '@/lib/speak';
import { useOfflineStore, useUIStore } from '@/lib/stores';
import type { Praise } from './components/AnswerOptions';
import { QuestMachine } from './components/machines/QuestMachine';
import { machineFor, reviewLabel, type MachineReview } from './components/machines/machine-meta';
import { PracticeCompleted } from './components/PracticeCompleted';
import { getQuestionSubject } from './components/practice-meta';
import { QuestFinish } from './components/QuestFinish';
import { QuestHud } from './components/QuestHud';
import {
  PracticeEmpty,
  PracticeLoadError,
  PracticeLoading,
  PracticeOfflineQueued,
} from './components/PracticeStates';
import { QuestionScene } from './components/QuestionScene';
import { StageClear } from './components/StageClear';
import { StageMap } from './components/StageMap';
import { judgeAnswer, RunStats, pushRecentResult } from '@/lib/ga-engine';
import {
  RUN_CLEAR_BONUS,
  STAGE_COURAGE,
  STAGE_PERFECT_BONUS,
  buildStages,
  starsFor,
} from '@/lib/game-rules/daily-stage';
import type { QuestReplay } from '@/lib/game-rules/daily-quest';
import { useUpdateEffect } from '@/lib/use-mount-effect';
import { useTtsMuted } from '@/lib/use-tts-muted';
import { TtsMuteButton } from '@/components/study/TtsMuteButton';

async function autoPlay(q?: PracticeQuestion) {
  if (!q) return;
  // ⚠️ 只有**真听写**才朗读 han。识字题（chinese-quiz）与谜语题（riddle）的 han
  // 就是**正确答案本身**（han === options[answer]），朗读等于直接把答案念给孩子听。
  // 它们的 kind 已独立，这里刻意不给它们任何朗读分支 —— 见 gen-chinese.ts 与
  // daily-practice-generate-guard.test.ts 里对应的护栏。
  if (q.kind === 'pinyin') void playTts(q.audioText, 'zh', { wsRate: 0.6, pauseMs: 300 });
  else if (q.kind === 'english') void playTts(q.word, 'en');
  else if (q.kind === 'dictation') void playTts(q.han, 'zh', { wsRate: 0.6, pauseMs: 300 });
  else if (q.kind === 'mistake' && q.speakText) void playTts(q.speakText, 'zh', { wsRate: 0.7 });
}

/** 页面阶段：关卡图 → 打关 → 单关结算 → 整局结算 */
type Phase = 'map' | 'play' | 'clear' | 'finish';

export default function DailyPracticePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PracticeDayRecord | null>(null);
  const [result, setResult] = useState<PracticeSubmitResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  // 离线暂存：网络异常时本地保存打卡，联网后由 OfflineSync 自动重放
  const [offlineQueued, setOfflineQueued] = useState(false);
  // 时光沙漏：是否拥有（已完成态下显示「再做一次」按钮用）
  const [hasTimeGlass, setHasTimeGlass] = useState(false);
  /** 加载失败的原因。与「今天没有练习」必须区分开不只显示空状态。 */
  const [loadError, setLoadError] = useState<string | null>(null);
  /** 镇守萌可的答题反馈（与语音同源，听到的=看到的） */
  const [praise, setPraise] = useState<Praise | null>(null);
  /** 语音静音开关：与算法页 / 学习模块共用 useTtsMuted（localStorage 持久化）。 */
  const { muted, ready: speechReady, toggleMuted } = useTtsMuted();

  /* ---------------- 🏁 闯关状态机（关卡图 → 打关 → 单关结算 → 整局结算） ---------------- */
  const [phase, setPhase] = useState<Phase>('map');
  const [stageIdx, setStageIdx] = useState(0);
  const [qInStage, setQInStage] = useState(0);
  const [courage, setCourage] = useState(STAGE_COURAGE);
  /** 每关星数，0 = 还没通关 */
  const [stageStars, setStageStars] = useState<number[]>([]);
  /** 本关勇气用光的重来面板 */
  const [stageFailed, setStageFailed] = useState(false);
  const [stageScore, setStageScore] = useState(0);
  /** 分数飘字 */
  const [pop, setPop] = useState<string | null>(null);

  /** 每题选择的答案（-1 = 还没答）。提交打卡用最后一次选择。 */
  const [selected, setSelected] = useState<number[]>([]);
  /** 每题第一次点击的选项；答错后的重选只影响通关，不污染掌握度。 */
  const firstAnswersRef = useRef<number[]>([]);
  /** 每题从进入页面到第一次点击的耗时，供服务端聚合掌握度。 */
  const responseMsRef = useRef<number[]>([]);
  /** 每道题的机关复盘（机关种类、点了几次、首答是否答对、首答耗时）；用 state 而不是 ref，渲染时可读 */
  const [reviews, setReviews] = useState<MachineReview[]>([]);
  const questionStartedAtRef = useRef(0);
  /** 本题是否已首答结算（重选不再扣勇气/加分，只影响通关判定） */
  const settledRef = useRef<boolean[]>([]);
  /** 本关首答答对数（ref + state 双份：状态机里要立即读到最新值） */
  const firstCorrectRef = useRef(0);
  /** 页面内的定时器统一登记，卸载时清掉，避免 setState on unmounted */
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [review, setReview] = useState<{ summary: string; recent: number[]; score: number } | null>(
    null
  );
  const statsRef = useRef(new RunStats());

  const later = useCallback((fn: () => void, ms: number) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(fn, ms);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (popTimerRef.current) clearTimeout(popTimerRef.current);
    };
  }, []);

  // 日期标签纯计算（不用 state + effect：既避开 set-state-in-effect，也不会 SSR/CSR 不一致——
  // 首帧渲染的是 Loading，日期还没上屏）。
  const dateLabel = useMemo(() => {
    const now = new Date();
    return now.getMonth() + 1 + ' 月 ' + now.getDate() + ' 日';
  }, []);

  /** 关卡表：新题组 = 6 关 × 3 题；旧存档按学科回退 */
  const stages = useMemo(() => buildStages(data?.questions ?? []), [data]);
  const stage = stages[stageIdx];
  const questionIndex = stage ? stage.indexes[qInStage] : -1;
  const q: PracticeQuestion | undefined =
    data && questionIndex >= 0 ? data.questions[questionIndex] : undefined;

  /** 重置一整局的即时账（拉题/换题组/沙漏重置都要走这里） */
  const resetRunState = useCallback(
    (questions: PracticeQuestion[], nextStages: ReturnType<typeof buildStages>) => {
      setSelected(new Array(questions.length).fill(-1));
      firstAnswersRef.current = new Array(questions.length).fill(-1);
      responseMsRef.current = new Array(questions.length).fill(0);
      setReviews(
        questions.map((item) => ({
          kind: machineFor(item),
          label: reviewLabel(item),
          tries: 0,
          firstOk: false,
          ms: 0,
        }))
      );
      settledRef.current = new Array(questions.length).fill(false);
      questionStartedAtRef.current = Date.now();
      statsRef.current.reset();
      setScore(0);
      setStreak(0);
      setReview(null);
      setPhase('map');
      setStageIdx(0);
      setQInStage(0);
      setCourage(STAGE_COURAGE);
      setStageStars(new Array(nextStages.length).fill(0));
      setStageFailed(false);
      setStageScore(0);
      setPop(null);
      firstCorrectRef.current = 0;
    },
    []
  );

  /**
   * 拉取今日练习。
   *
   * 请求失败、返回 error 或 JSON 形状不对时必须进入 loadError，
   * 不能伪装成「今天本来就没有题」。
   */
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch('/api/daily-practice');
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload || !Array.isArray(payload.questions)) {
        setLoadError(payload?.error || `题目加载失败（HTTP ${response.status}）`);
        return;
      }
      setData(payload);
      resetRunState(payload.questions, buildStages(payload.questions));
    } catch {
      setLoadError('网络好像走神了，请稍后再试');
    } finally {
      setLoading(false);
    }
  }, [resetRunState]);

  useUpdateEffect(() => {
    void load();
  }, [load]);

  // 换题即重新计时；上报的是第一次点击前的思考时间，不包含后续重选。
  useEffect(() => {
    questionStartedAtRef.current = Date.now();
  }, [questionIndex, data]);

  // 切到新题时自动朗读（拼音/英语），不点也能听到。
  // 但已完成 / 结算时不要朗读，避免在结算页后面偷偷播放语音。
  useEffect(() => {
    if (!speechReady || muted) return;
    if (q && phase === 'play' && !data?.completed && !result) autoPlay(q);
  }, [q, phase, data?.completed, result, speechReady, muted]);

  // TTS 批量预取：只覆盖与 autoPlay 同口径、会被朗读的动态文本。
  useEffect(() => {
    if (!data || data.completed || result) return;
    const items: Array<{ text: string; lang: 'zh' | 'en'; rate?: string }> = [];
    for (const question of data.questions) {
      if (question.kind === 'pinyin' && question.audioText)
        items.push({ text: question.audioText, lang: 'zh', rate: toEdgeRate(0.6) });
      else if (question.kind === 'english' && question.word)
        items.push({ text: question.word, lang: 'en', rate: '+0%' });
      else if (question.kind === 'dictation' && question.han)
        items.push({ text: question.han, lang: 'zh', rate: toEdgeRate(0.6) });
      else if (question.kind === 'mistake' && question.speakText)
        items.push({ text: question.speakText, lang: 'zh', rate: toEdgeRate(0.7) });
    }
    prefetchTtsBatch(items);
  }, [data, result]);

  // 拉取是否拥有时光沙漏（控制已完成态下「再做一次」按钮显隐）
  useEffect(() => {
    (async () => {
      try {
        const response = await fetch('/api/castle/state');
        const payload = await response.json();
        setHasTimeGlass(Number(payload.inventory?.timeglass ?? 0) > 0);
      } catch {
        /* 城堡状态不可用时不影响每日一练主流程 */
      }
    })();
  }, []);

  /** 分数飘字（0.7s 后自动消失） */
  const flashPop = useCallback((text: string) => {
    setPop(text);
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    popTimerRef.current = setTimeout(() => setPop(null), 700);
  }, []);

  /** 进下一关（或整局结束 → 交卷） */
  const nextStage = useCallback(() => {
    const isLast = stageIdx + 1 >= stages.length;
    if (isLast) {
      setPhase('finish');
      return;
    }
    setStageIdx(stageIdx + 1);
    setQInStage(0);
    setCourage(STAGE_COURAGE);
    setStageScore(0);
    setPraise(null);
    setPhase('play');
    firstCorrectRef.current = 0;
  }, [stageIdx, stages.length]);

  /** 本关勇气用光：清掉本关三题的选择，重新来（不扣任何东西） */
  const restartStage = useCallback(() => {
    if (!stage) return;
    setSelected((prev) => {
      const next = [...prev];
      for (const i of stage.indexes) next[i] = -1;
      return next;
    });
    setStageFailed(false);
    setQInStage(0);
    setCourage(STAGE_COURAGE);
    setStageScore(0);
    setPraise(null);
    firstCorrectRef.current = 0;
    questionStartedAtRef.current = Date.now();
  }, [stage]);

  const choose = useCallback(
    (optionIndex: number) => {
      if (!q || !stage || phase !== 'play' || stageFailed) return;
      const idx = questionIndex;
      if (idx < 0) return;
      // 已答对的本题锁死，不再重复触发萌可反馈
      if (selected[idx] === q.answer) return;
      const ok = optionIndex === q.answer;
      const wasFirst = (firstAnswersRef.current[idx] ?? -1) === -1;
      const elapsedMs = wasFirst
        ? Math.max(
            0,
            Math.min(
              MAX_PRACTICE_RESPONSE_MS,
              questionStartedAtRef.current ? Date.now() - questionStartedAtRef.current : 0
            )
          )
        : 0;
      // 机关上每按一次确认 / 放一块字母都算一次尝试，结算页据此做逐题复盘
      setReviews((prev) =>
        prev.map((row, i) =>
          i === idx
            ? {
                ...row,
                tries: row.tries + 1,
                firstOk: row.firstOk || (wasFirst && ok),
                ms: row.ms || elapsedMs,
              }
            : row
        )
      );
      if (wasFirst) {
        firstAnswersRef.current[idx] = optionIndex;
        responseMsRef.current[idx] = elapsedMs;
      }
      setSelected((prev) => {
        const next = [...prev];
        next[idx] = optionIndex;
        return next;
      });

      // 🎮 首次作答即结算（GA「选择立即影响结果」）：答对 +10 分、连击 ≥2 再 +5/连击；
      // 答错清连击。重选只影响通关判定，不重复结算。
      if (!settledRef.current[idx]) {
        settledRef.current[idx] = true;
        const { streak: nextStreak, scoreDelta } = judgeAnswer({
          ok: ok ? 'correct' : 'wrong',
          streak,
        });
        setStreak(nextStreak);
        if (scoreDelta > 0) {
          setScore((s) => s + scoreDelta);
          setStageScore((v) => v + scoreDelta);
          flashPop('+' + scoreDelta);
        }
        statsRef.current.mark(idx + 1, ok, nextStreak);
      }

      const subject = getQuestionSubject(q);
      const text =
        q.kind === 'mistake'
          ? ok
            ? '捣蛋萌可被送回家啦，这个知识点归你了！'
            : '哎呀，捣蛋萌可又溜回来了！再想一想，把它捉住！'
          : pickMokoLine(subject, ok);
      setPraise({ ok, text });
      try {
        if (ok) sfxCorrect();
        else sfxWrong();
        navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
      } catch {}
      if (!muted) {
        later(() => {
          void playTts(text, 'zh', { wsRate: 0.85, preferStatic: true });
        }, 350);
      }

      if (ok) {
        if (wasFirst) firstCorrectRef.current += 1;
        const answeredCount = qInStage + 1;
        if (answeredCount >= stage.indexes.length) {
          // 本关最后一题答对 → 结算本关
          later(() => {
            const correct = firstCorrectRef.current;
            const got = starsFor(correct, stage.indexes.length);
            const perfect = correct >= stage.indexes.length;
            setStageStars((prev) => {
              const next = [...prev];
              next[stageIdx] = Math.max(next[stageIdx] ?? 0, got);
              return next;
            });
            if (perfect) {
              setScore((s) => s + STAGE_PERFECT_BONUS);
              setStageScore((v) => v + STAGE_PERFECT_BONUS);
              try {
                sfxStar();
              } catch {}
            }
            setPhase('clear');
          }, 620);
        } else {
          later(() => {
            setPraise(null);
            setQInStage(answeredCount);
          }, 620);
        }
        return;
      }

      // 答错：扣 1 点勇气，扣光就本关重来
      const nextCourage = courage - 1;
      setCourage(Math.max(0, nextCourage));
      if (nextCourage <= 0) {
        later(() => setStageFailed(true), 700);
      }
    },
    [
      q,
      stage,
      phase,
      stageFailed,
      questionIndex,
      selected,
      streak,
      muted,
      courage,
      qInStage,
      stageIdx,
      later,
      flashPop,
    ]
  );

  const submit = useCallback(async () => {
    if (selected.some((answer) => answer === -1)) return;
    setSubmitting(true);
    try {
      const response = await fetch('/api/daily-practice', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          answers: selected,
          firstAnswers: firstAnswersRef.current,
          responseMs: responseMsRef.current,
        }),
      });
      // ⚠️ 非 2xx / 缺 subjects 的响应（401 会话过期、500 服务端错误）不能进
      // 结算视图——result.subjects.map 会 TypeError 白屏。与 load() 同口径进 loadError。
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.subjects) {
        setLoadError(payload?.error || `提交失败（HTTP ${response.status}）`);
        return;
      }
      setResult(payload);
      // 🎮 结算本局：分数取**服务端重放值**（payload.quest），客户端即时账只作回退。
      // 这样孩子看到的分数与发奖用的分数同源（GA「规则在服务端有第二份执行」）。
      const quest: QuestReplay | undefined = payload.quest;
      const replayScore = typeof quest?.score === 'number' ? quest.score : score;
      const finalScore = replayScore + RUN_CLEAR_BONUS;
      const summary = quest
        ? quest.stations
            .map((s) => s.name + ' ' + s.correct + '/' + s.total + (s.passed ? ' ✅' : ' ❌'))
            .join(' · ') +
          '；最高连击 x' +
          quest.maxStreak +
          '；收工时电量 ' +
          quest.battery
        : statsRef.current.summary();
      const recent = pushRecentResult('daily-practice', finalScore);
      setReview({ summary, recent, score: finalScore });
      try {
        if (payload?.completed) sfxComplete();
        else sfxWrong();
      } catch {
        /* 忽略音效异常 */
      }
    } catch {
      // 离线/网络异常 → 本地暂存打卡。服务端提交是幂等的，联网后 OfflineSync 重放不会重复发奖。
      useOfflineStore.getState().addAction({
        type: 'checkin',
        payload: {
          answers: selected,
          firstAnswers: firstAnswersRef.current,
          responseMs: responseMsRef.current,
        },
      });
      setOfflineQueued(true);
    } finally {
      setSubmitting(false);
    }
  }, [selected, score]);

  /**
   * 逐题复盘：这道题用了哪个机关、点了几次、第一次是否答对、首答花了多久。
   * 数据在 choose 里随作答同步维护（state 而非 ref），关卡结算取本关那几道，整局结算取全部。
   */
  const machineReviews = (indexes?: number[]): MachineReview[] =>
    indexes ? indexes.map((i) => reviews[i]).filter(Boolean) : reviews;

  // 六关打完 → 自动交卷（交卷后进整局结算）
  useEffect(() => {
    if (phase !== 'finish' || result || submitting) return;
    // 交卷是 effect 的正当副作用（进入结算页即提交），但 submit 内部会 setState，
    // 规则 react-hooks/set-state-in-effect 会报警；这里与 ExampleVisuals 同口径抑制。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void submit();
  }, [phase, result, submitting, submit]);

  const resetWithTimeGlass = useCallback(async () => {
    // ⚠️ 全流程包 try/catch/finally——原实现网络失败时 rejection 未捕获、
    // setLoading(false) 永不执行，页面永久卡在 Loading。用 resetting 防双击。
    if (resetting) return;
    setResetting(true);
    try {
      const response = await fetch('/api/daily-practice/reset', { method: 'POST' });
      const payload = await response.json().catch(() => null);
      if (!payload?.ok) {
        useUIStore.getState().showToast(payload?.message || '操作失败', 'error');
        return;
      }
      setLoading(true);
      const refreshed = await fetch('/api/daily-practice');
      const nextData = await refreshed.json().catch(() => null);
      if (!refreshed.ok || !nextData || !Array.isArray(nextData.questions)) {
        useUIStore.getState().showToast('重置成功，但刷新题目失败，请下拉重试', 'error');
        return;
      }
      setData(nextData);
      resetRunState(nextData.questions, buildStages(nextData.questions));
      setHasTimeGlass(false);
    } catch {
      useUIStore.getState().showToast('网络好像走神了，请稍后再试', 'error');
    } finally {
      setResetting(false);
      setLoading(false);
    }
  }, [resetting, resetRunState]);

  /** 从结算页再闯：只重开没拿星的关 */
  const retryFailed = useCallback(() => {
    if (!result) return;
    const failed = new Set(
      result.subjects.filter((s) => s.status === 'failed').map((s) => s.subject)
    );
    let firstFailed = -1;
    stages.forEach((s, i) => {
      if (failed.has(s.subject) && (stageStars[i] ?? 0) === 0 && firstFailed === -1)
        firstFailed = i;
    });
    if (firstFailed === -1) {
      firstFailed = 0;
    }
    const target = stages[firstFailed];
    setSelected((prev) => {
      const next = [...prev];
      for (const i of target.indexes) next[i] = -1;
      return next;
    });
    setStageStars((prev) => {
      const next = [...prev];
      stages.forEach((s, i) => {
        if (failed.has(s.subject)) next[i] = 0;
      });
      return next;
    });
    setStageIdx(firstFailed);
    setQInStage(0);
    setCourage(STAGE_COURAGE);
    setStageFailed(false);
    setStageScore(0);
    firstCorrectRef.current = 0;
    setResult(null);
    setPhase('play');
  }, [result, stages, stageStars]);

  if (loading) return <PracticeLoading />;

  if (loadError) {
    return <PracticeLoadError message={loadError} onRetry={() => void load()} />;
  }

  if (offlineQueued) return <PracticeOfflineQueued />;

  if (data?.completed && !result) {
    return (
      <PracticeCompleted
        data={data}
        hasTimeGlass={hasTimeGlass}
        onUseTimeGlass={resetWithTimeGlass}
      />
    );
  }

  const answeredAll = data ? !selected.some((answer) => answer === -1) : false;

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-2xl rounded-[2rem] border-2 border-[#f3d9c2] bg-[#fff6ec] px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-[#5b4032] shadow-[0_18px_40px_-18px_rgba(150,96,66,0.45)]">
        <div className="mb-3 flex items-center justify-between">
          <Link href="/home" className="text-sm text-[#7b5a44]">
            ‹ 返回
          </Link>
          <div className="flex items-center gap-2">
            <TtsMuteButton muted={muted} onToggle={toggleMuted} />
            <GuideModal
              trigger={
                <span className="cursor-pointer text-sm font-bold text-[#6b5040]">📖 攻略</span>
              }
            />
          </div>
        </div>

        {phase === 'map' && (
          <>
            <StageMap
              stages={stages}
              stars={stageStars}
              currentIndex={stageIdx}
              streak={data?.practiceStreak ?? 0}
              dateLabel={dateLabel}
              onStart={() => {
                setPhase('play');
                questionStartedAtRef.current = Date.now();
              }}
              onPick={(i) => {
                setStageIdx(i);
                setQInStage(0);
                setCourage(STAGE_COURAGE);
                setStageScore(0);
                setStageFailed(false);
                firstCorrectRef.current = 0;
                setPhase('play');
                questionStartedAtRef.current = Date.now();
              }}
            />
            {data?.textbookHint && (
              <div className="mt-3 rounded-2xl border border-[#ecd6c1] bg-white/70 px-4 py-2 text-center text-xs text-[#6b5040]">
                {data.textbookHint}
              </div>
            )}
          </>
        )}

        {phase === 'play' && stage && (
          <>
            <QuestHud
              stage={stage}
              stageIndex={stageIdx}
              stageCount={stages.length}
              courage={courage}
              score={score}
              streak={streak}
              qInStage={qInStage}
              qTotal={stage.indexes.length}
              pop={pop}
              onQuit={() => setPhase('map')}
            />

            {stageFailed ? (
              <div
                data-testid="stage-failed"
                className="rounded-3xl border-2 border-[#f4c4b4] bg-white/80 p-6 text-center"
              >
                <p className="text-3xl">😵‍💫</p>
                <h3 className="mt-2 text-lg font-black text-[#5b4032]">勇气用光了</h3>
                <p className="mt-1 text-sm text-[#6b5040]">
                  本关重来一次，题目会重新出；打卡不受影响，也不扣任何东西。
                </p>
                <button
                  type="button"
                  data-testid="stage-restart"
                  onClick={restartStage}
                  className="mt-4 w-full rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] py-3 text-base font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48]"
                >
                  再来一次 ↻
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('map')}
                  className="mt-2 w-full rounded-full bg-white py-2 text-sm font-bold text-[#6b5040] ring-1 ring-[#ecd6c1]"
                >
                  先回关卡图
                </button>
              </div>
            ) : q ? (
              <>
                <div className="rounded-[1.75rem] bg-[#fffdf8] p-2.5 ring-1 ring-[#f0dcc8] shadow-[0_4px_0_#ecd6c1]">
                  <QuestionScene question={q}>
                    <QuestMachine
                      // 换题或本题被重选时重挂：机关回到初始位（拨盘回中间、字母槽清空），
                      // 「换成按钮选」也不会一路带到下一题。
                      key={q.id + '|' + String(selected[questionIndex] ?? 'init')}
                      question={q}
                      selectedIndex={selected[questionIndex]}
                      praise={praise}
                      onChoose={choose}
                    />
                  </QuestionScene>
                </div>
                <p className="mt-2 text-center text-[11px] leading-relaxed text-[#6b5040]">
                  每道题都是一个机关：自己动手算出答案，才算过关。答错扣 1
                  点勇气，勇气用光只是本关重来。
                </p>
              </>
            ) : (
              <PracticeEmpty />
            )}
          </>
        )}

        {phase === 'clear' && stage && (
          <StageClear
            stageName={stage.name}
            stageIcon={stage.icon}
            stars={stageStars[stageIdx] ?? 1}
            perfect={(stageStars[stageIdx] ?? 0) === 3}
            stageScore={stageScore}
            isLast={stageIdx + 1 >= stages.length}
            review={machineReviews(stage.indexes)}
            onNext={nextStage}
          />
        )}

        {phase === 'finish' && (
          <>
            {result ? (
              <QuestFinish
                result={result}
                stages={stages}
                stars={stageStars}
                score={review?.score ?? score}
                summary={review?.summary ?? '正在整理本局战绩…'}
                recent={review?.recent ?? []}
                machines={machineReviews()}
                onRetry={retryFailed}
                onHome={() => router.push('/games')}
              />
            ) : (
              <div
                data-testid="quest-submitting"
                className="rounded-3xl border-2 border-[#ecd6c1] bg-white/80 p-6 text-center"
              >
                <p className="text-sm font-bold text-[#6b5040]">
                  {submitting || !answeredAll ? '正在把今天的成绩送去城堡…' : '正在结算…'}
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
