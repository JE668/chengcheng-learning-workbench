'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { GuideModal } from '@/components/GuideModal';
import { pickMokoLine } from '@/components/study/MokoPraise';
import type {
  PracticeDayRecord,
  PracticeQuestion,
  PracticeSubmitResult,
} from '@/lib/daily-practice';
import { sfxComplete, sfxCorrect, sfxWrong } from '@/lib/sfx';
import { MAX_PRACTICE_RESPONSE_MS } from '@/lib/mastery';
import { playTts, prefetchTtsBatch, toEdgeRate } from '@/lib/speak';
import { useOfflineStore, useUIStore } from '@/lib/stores';
import { AnswerOptions, type Praise } from './components/AnswerOptions';
import { CheckInSubmit } from './components/CheckInSubmit';
import { PracticeCompleted } from './components/PracticeCompleted';
import { getQuestionMeta, getQuestionSubject } from './components/practice-meta';
import { QuestRail, type RailStation } from './components/QuestRail';
import { PracticeResult } from './components/PracticeResult';
import {
  PracticeEmpty,
  PracticeLoadError,
  PracticeLoading,
  PracticeOfflineQueued,
} from './components/PracticeStates';
import { QuestionScene } from './components/QuestionScene';
import { PracticeHud } from './components/PracticeHud';
import { judgeAnswer, RunStats, pushRecentResult } from '@/lib/ga-engine';
import {
  questPassed,
  questStations,
  stationOfSubject,
  type QuestReplay,
} from '@/lib/game-rules/daily-quest';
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

export default function DailyPracticePage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PracticeDayRecord | null>(null);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<PracticeSubmitResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  // 离线暂存：网络异常时本地保存打卡，联网后由 OfflineSync 自动重放
  const [offlineQueued, setOfflineQueued] = useState(false);
  // 时光沙漏：是否拥有（已完成态下显示「再做一次」按钮用）
  const [hasTimeGlass, setHasTimeGlass] = useState(false);
  /** 加载失败的原因。与「今天没有练习」必须区分开不只显示空状态。 */
  const [loadError, setLoadError] = useState<string | null>(null);
  /**
   * 🧸 镇守萌可的答题反馈：
   * 当前题答对/答错时由三科镇守萌可（爱心/正正/唱唱）出口头禅。
   * 文案与语音取自同一句（pickMokoLine），保证「听到的=看到的」。
   */
  const [praise, setPraise] = useState<Praise | null>(null);
  /** 语音静音开关：与算法页 / 学习模块共用 useTtsMuted（localStorage 持久化）。 */
  const { muted, ready: speechReady, toggleMuted } = useTtsMuted();
  /** 每题第一次点击的选项；答错后的重选只影响通关，不污染掌握度。 */
  const firstAnswersRef = useRef<number[]>([]);
  /** 每题从进入页面到第一次点击的耗时，供服务端聚合掌握度。 */
  const responseMsRef = useRef<number[]>([]);
  const questionStartedAtRef = useRef(0);

  /* ---------------- 🎮 GA 游戏化状态（电池 / 分数 / 连击 / 复盘） ---------------- */
  const BATTERY_MAX = 10;
  const [battery, setBattery] = useState(BATTERY_MAX);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [review, setReview] = useState<{ summary: string; recent: number[]; score: number } | null>(
    null
  );
  const statsRef = useRef(new RunStats());
  /** 本题是否已首答结算（重选不再扣电/加分，只影响通关判定） */
  const settledRef = useRef<boolean[]>([]);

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
      // 题组重置/重试后题量可能变化（时光沙漏重置会注入错题），不重置 idx
      // 会指向越界下标 → 渲染「今天暂时没有练习哦～」的假空态卡死。
      setIdx(0);
      setSelected(new Array(payload.questions.length).fill(-1));
      firstAnswersRef.current = new Array(payload.questions.length).fill(-1);
      responseMsRef.current = new Array(payload.questions.length).fill(0);
      questionStartedAtRef.current = Date.now();
      // 🎮 新一局题目：重置电池/分数/连击/复盘
      settledRef.current = new Array(payload.questions.length).fill(false);
      statsRef.current.reset();
      setBattery(BATTERY_MAX);
      setScore(0);
      setStreak(0);
      setReview(null);
    } catch {
      setLoadError('网络好像走神了，请稍后再试');
    } finally {
      setLoading(false);
    }
  }, []);

  useUpdateEffect(() => {
    void load();
  }, [load]);

  const q: PracticeQuestion | undefined = data?.questions[idx];

  // 切题即重新计时；上报的是第一次点击前的思考时间，不包含后续重选。
  useEffect(() => {
    questionStartedAtRef.current = Date.now();
  }, [idx, data]);

  // 切到新题时自动朗读（拼音/英语），不点也能听到。
  // 但已完成时不要朗读，避免在「已完成」页面后面偷偷播放语音。
  useEffect(() => {
    if (!speechReady || muted) return;
    if (q && !data?.completed && !result) autoPlay(q);
  }, [q, data?.completed, result, speechReady, muted]);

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

  const allAnswered =
    !!data &&
    selected.length === data.questions.length &&
    selected.every((answer) => answer !== -1);

  /**
   * 🏁 闯关轨道：把今天的题按三科切成三站，算每站答对数与「是否点亮」。
   * 口径与 lib/game-rules/daily-quest.ts 完全一致（错题重练不计入通过判定）。
   */
  const questItems = (data?.questions ?? []).map((item) => ({
    answer: item.answer,
    subject: item.subject,
    graded: item.kind !== 'mistake',
  }));
  const railStations: RailStation[] = questStations(questItems).map((station) => {
    let correct = 0;
    let answered = 0;
    for (const i of station.indexes) {
      const picked = selected[i];
      if (picked === undefined || picked === -1) continue;
      answered += 1;
      if (picked === questItems[i].answer) correct += 1;
    }
    return {
      key: station.key,
      name: station.name,
      icon: station.icon,
      grad: station.grad,
      total: station.total,
      correct,
      // 整站答完且过 80% 才点亮（只答一半还不算）
      passed: answered === station.total && questPassed(correct, station.total),
      current: !!q && stationOfSubject(q.subject) === station.key,
    };
  });

  const choose = useCallback(
    (optionIndex: number) => {
      if (!q) return;
      // 已答对的本题锁死，不再重复触发萌可反馈
      if (selected[idx] === q.answer) return;
      if ((firstAnswersRef.current[idx] ?? -1) === -1) {
        firstAnswersRef.current[idx] = optionIndex;
        responseMsRef.current[idx] = Math.max(
          0,
          Math.min(
            MAX_PRACTICE_RESPONSE_MS,
            // 首帧未跑到计时 effect 时 ref 还是 0，按 0 计（宁可少报，也不上报超时被整批忽略）
            questionStartedAtRef.current ? Date.now() - questionStartedAtRef.current : 0
          )
        );
      }
      setSelected((prev) => {
        const next = [...prev];
        next[idx] = optionIndex;
        return next;
      });

      // 🎮 首次作答即结算一局规则（GA「选择立即影响结果」）：
      // 答对 +10 分、连击 ≥2 再 +5/连击、回 0.5 格电；答错清连击、扣 1 格电。
      // 重选只影响通关判定，不重复结算；电量用尽只清奖励、不阻断打卡。
      if (!settledRef.current[idx]) {
        settledRef.current[idx] = true;
        const { streak: nextStreak, scoreDelta } = judgeAnswer({
          ok: optionIndex === q.answer ? 'correct' : 'wrong',
          streak,
        });
        setStreak(nextStreak);
        if (scoreDelta > 0) setScore((s) => s + scoreDelta);
        statsRef.current.mark(idx + 1, optionIndex === q.answer, nextStreak);
        setBattery((b) => {
          const regen = optionIndex === q.answer ? (nextStreak >= 3 ? 1 : 0.5) : 0;
          return Math.max(0, Math.min(BATTERY_MAX, b - 1 + regen));
        });
      }

      // 文案先取，横幅与语音用同一句（听到的=看到的）。
      const subject = getQuestionSubject(q);
      const ok = optionIndex === q.answer;
      const text =
        q.kind === 'mistake'
          ? ok
            ? '捣蛋萌可被送回家啦，这个知识点归你了！'
            : '哎呀，捣蛋萌可又溜回来了！再想一想，把它捉住！'
          : pickMokoLine(subject, ok);
      setPraise({ ok, text });
      // 答题瞬间 SFX 先响；萌可台词稍后再说，避免两路音频叠在一起。
      try {
        if (ok) sfxCorrect();
        else sfxWrong();
        // 轻触觉反馈（安卓平板支持，iOS Safari 忽略）
        navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
      } catch {}
      // 静音开关打开时只显示文字横幅，不再朗读反馈台词。
      if (!muted) {
        setTimeout(() => {
          // TTS 只读反馈内容本身，不带「萌可名说：」前缀与口头禅收尾
          //（2026-11-11 用户反馈：听到「爱心萌可说：」冗余）。文字横幅仍显示
          // 萌可头像与名字，人格陪伴感在视觉侧保留。
          void playTts(text, 'zh', {
            wsRate: 0.85,
            preferStatic: true,
          });
        }, 350);
      }
    },
    // selected 走函数式更新，无需列入依赖；q/idx/streak 变化需重建
    [q, idx, selected, streak, muted]
  );

  const retry = useCallback(() => {
    if (!data || !result) return;
    setPraise(null);
    // 已完成的科自动填对答案（锁定），只清空没过、需要重练的科。
    setSelected(
      data.questions.map((question) => {
        const status = result.subjects.find(
          (subject) => subject.subject === question.subject
        )?.status;
        return status === 'failed' ? -1 : question.answer;
      })
    );
    firstAnswersRef.current = data.questions.map((question, index) => {
      const status = result.subjects.find(
        (subject) => subject.subject === question.subject
      )?.status;
      const previous = firstAnswersRef.current[index];
      if (status === 'failed') return -1;
      return previous >= 0 ? previous : question.answer;
    });
    responseMsRef.current = data.questions.map((question, index) => {
      const status = result.subjects.find(
        (subject) => subject.subject === question.subject
      )?.status;
      return status === 'failed' ? 0 : (responseMsRef.current[index] ?? 0);
    });
    questionStartedAtRef.current = Date.now();
    // 🎮 重练：失败科重新开放首答结算（清 settled 标记），已过的科保持锁定
    settledRef.current = data.questions.map((question) => {
      const status = result.subjects.find(
        (subject) => subject.subject === question.subject
      )?.status;
      return status !== 'failed';
    });
    setIdx(0);
    setResult(null);
  }, [data, result]);

  const submit = useCallback(async () => {
    if (!allAnswered) return;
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
      // result 视图——result.subjects.map 会 TypeError 白屏（第四轮 D+E 审查）。
      // 与 load() 的错误处理同口径：进 loadError 重试页。
      // json() 也要 catch：500 返回 HTML 错误页时 json() 抛错会被下面的
      // catch 误判成「离线」入 OfflineSync 队列（网络实际是好的）。
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.subjects) {
        setLoadError(payload?.error || `提交失败（HTTP ${response.status}）`);
        return;
      }
      setResult(payload);
      // 🎮 结算本局：分数取**服务端重放值**（payload.quest），客户端即时账只作回退。
      // 复盘摘要也由重放结果拼出（三站成绩 + 最高连击 + 收工电量），
      // 这样孩子看到的分数与发奖用的分数同源（GA「规则在服务端有第二份执行」）。
      const quest: QuestReplay | undefined = payload.quest;
      const finalScore = typeof quest?.score === 'number' ? quest.score : score;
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
        if (summary) console.info('[每日一练] ' + summary);
      } catch {}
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
  }, [allAnswered, selected, score]);

  const resetWithTimeGlass = useCallback(async () => {
    // ⚠️ 第四轮 D+E 审查：全流程包 try/catch/finally——原实现网络失败时
    // rejection 未捕获、setLoading(false) 永不执行，页面永久卡在 Loading。
    // 同时用 resetting 防双击（连点会重复调 /reset、白扣沙漏）。
    if (resetting) return;
    setResetting(true);
    try {
      const response = await fetch('/api/daily-practice/reset', { method: 'POST' });
      const payload = await response.json().catch(() => null);
      if (!payload?.ok) {
        // 用 toast 替代 alert：不阻塞、不吓到孩子，样式与全站一致。
        useUIStore.getState().showToast(payload?.message || '操作失败', 'error');
        return;
      }

      setLoading(true);
      const refreshed = await fetch('/api/daily-practice');
      const nextData = await refreshed.json().catch(() => null);
      if (!refreshed.ok || !nextData || !Array.isArray(nextData.questions)) {
        // 新题组拉取失败：不拿残缺数据覆盖旧 state（会落假空态），
        // 提示用户手动刷新即可——沙漏已在服务端扣掉，重进页面会加载新题组。
        useUIStore.getState().showToast('重置成功，但刷新题目失败，请下拉重试', 'error');
        return;
      }
      setData(nextData);
      setIdx(0);
      setSelected(new Array(nextData.questions.length).fill(-1));
      firstAnswersRef.current = new Array(nextData.questions?.length ?? 0).fill(-1);
      responseMsRef.current = new Array(nextData.questions?.length ?? 0).fill(0);
      questionStartedAtRef.current = Date.now();
      // 🎮 沙漏换新题组 = 新一局：重置电池/分数/连击/复盘
      settledRef.current = new Array(nextData.questions?.length ?? 0).fill(false);
      statsRef.current.reset();
      setBattery(BATTERY_MAX);
      setScore(0);
      setStreak(0);
      setReview(null);
      setLoading(false);
      setHasTimeGlass(false);
    } catch {
      useUIStore.getState().showToast('网络好像走神了，请稍后再试', 'error');
    } finally {
      setResetting(false);
      setLoading(false);
    }
  }, [resetting]);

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

  if (result) return <PracticeResult result={result} review={review} onRetry={retry} />;

  if (!q) return <PracticeEmpty />;

  const meta = getQuestionMeta(q);
  const total = data?.questions.length ?? 1;
  const currentAnswered = selected[idx] !== undefined && selected[idx] !== -1;
  const currentStation = railStations.find((station) => station.current);

  return (
    <div className="max-w-2xl mx-auto p-6">
      <div className="flex items-center justify-between mb-4">
        <Link href="/home" className="text-sm text-gray-500">
          ‹ 返回
        </Link>
        <div className="flex items-center gap-2">
          <TtsMuteButton muted={muted} onToggle={toggleMuted} />
          <GuideModal
            trigger={
              <span className="text-sm text-violet-900 font-bold cursor-pointer">📖 攻略</span>
            }
          />
        </div>
      </div>

      <PracticeHud battery={battery} maxBattery={BATTERY_MAX} score={score} streak={streak} />

      <QuestRail stations={railStations} index={idx} total={total} />

      {data?.textbookHint && (
        <div className="mb-3 rounded-2xl bg-gradient-to-r from-moko-yellow/10 to-moko-orange/10 border border-moko-yellow/20 px-4 py-2 text-sm text-gray-600 text-center">
          {data.textbookHint}
        </div>
      )}

      <div data-testid="quest-kind" className="mb-2 flex items-center gap-2">
        <span
          className={
            'rounded-full bg-gradient-to-r px-2 py-0.5 text-[11px] font-bold text-white ' +
            meta.grad
          }
        >
          {meta.icon} {meta.label}
        </span>
        <span className="text-[11px] text-gray-400">
          {currentStation?.name ?? ''}站 · 答对 80% 点亮
        </span>
      </div>

      <QuestionScene question={q}>
        <AnswerOptions
          question={q}
          selectedIndex={selected[idx]}
          praise={praise}
          onChoose={choose}
        />
      </QuestionScene>

      <CheckInSubmit
        index={idx}
        total={total}
        currentAnswered={currentAnswered}
        allAnswered={allAnswered}
        submitting={submitting}
        onPrevious={() => {
          setPraise(null);
          setIdx((current) => Math.max(0, current - 1));
        }}
        onNext={() => {
          setPraise(null);
          setIdx((current) => current + 1);
        }}
        onSubmit={() => void submit()}
      />
    </div>
  );
}
