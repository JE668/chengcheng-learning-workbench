'use client';

import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { speakZh, speakEn, playTtsEnd } from '@/lib/speak';
import { sfxCorrect, sfxWrong } from '@/lib/sfx';
import { pickMokoLine } from '@/components/study/MokoPraise';
import { useMistakeLogger } from '@/lib/mistake-logger';
import { useModuleProgress } from '@/lib/module-progress';
import { useStudyContext } from '@/lib/study-context';
import {
  QuizHeader,
  QuizOptions,
  RoundSummary,
  CorrectFeedback,
} from '@/components/study/StudyQuiz.parts';
import { QuizPromptView } from '@/components/study/QuizPromptView';
import { feltAccentBg } from '@/components/study/accent-bg';
import { useMountEffect, useUpdateEffect } from '@/lib/use-mount-effect';
import { useTtsMuted } from '@/lib/use-tts-muted';
import {
  isServerScoredQuizModule,
  type PublicQuizQuestion,
  type QuizAnswerResponse,
  type QuizRunStartResponse,
} from '@/lib/study-quiz-meta';

/** 一道选择题：prompt 为题目展示（可含 emoji / JSX），options 含正确项，answer 为正确项文本 */
export interface QuizItem {
  prompt: ReactNode;
  speak?: string; // 朗读题目（中文）
  speakEn?: string; // 朗读题目（英文）
  options: string[]; // 选项文本（含 answer）
  answer: string; // 正确选项文本
  kind: string; // 错题类型
  chapter?: string;
}

interface Props {
  items: QuizItem[];
  subject: '语文' | '数学' | '英语';
  color?: string; // 主色 bg token（如 bg-moko-blue）
  textColor?: string; // 选项文字色 token（如 text-[#2f6b8a]）
  shuffleOptions?: boolean; // 选项是否打乱（默认 true）
  autoSpeak?: 'zh' | 'en'; // 进入每题自动朗读题目
  randomOrder?: boolean; // 题目是否随机顺序循环（默认 true）
  /** 关卡进度：模块 key（如 'word-problem'），传入即记录星数 */
  moduleKey?: string;
  /** 学科 key（chinese/math/english），缺省由 subject 推断 */
  subjectKey?: string;
  /** 每多少题算一轮并结算星数（默认 8） */
  roundSize?: number;
  /** 变体（poem-fun: picture / order / feihua）；服务端按变体出题与定轮长 */
  variant?: string;
}

const SUBJ_KEY: Record<string, string> = { 语文: 'chinese', 数学: 'math', 英语: 'english' };

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 等语音读完，但最多等 ms 毫秒（TTS 异常 / 慢时不卡住切题） */
function waitSpeechEnd(p: Promise<void>, ms: number): Promise<void> {
  // p 补 catch：TTS promise 若 reject 且晚于超时，未处理的 rejection 会在控制台报错
  return Promise.race([p.catch(() => {}), new Promise<void>((resolve) => setTimeout(resolve, ms))]);
}

/** 一次点击的幂等键：网络重试带同一个 attemptId，服务端只记一次。 */
function makeAttemptId(): string {
  const c =
    typeof crypto !== 'undefined' ? (crypto as Crypto & { randomUUID?: () => string }) : null;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'a-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/**
 * 通用选择题练习组件：自动打乱选项、朗读题目、记录错题、进度与夸夸。
 * 12 个幼小衔接模块里大部分（应用题 / 阅读理解 / 序数 / 比轻重 / 星期 / 英语句型 …）
 * 直接喂数据即可，无需各自重写交互。
 *
 * 判分模式（Game-Anything 式：规则在服务端，客户端只显示视图）：
 * - moduleKey 属于 SERVER_QUIZ_MODULES（study-quiz-meta）时进入「服务端判分」：
 *   挂载即 POST /api/module-progress/run 开局，题目（不含答案）与轮长由服务端按种子出；
 *   每次点选只上报选项，对错 / 进度 / 星级由 POST /api/module-progress/answer 判定并落库。
 * - 其它模块保持旧脚本地判分路径（本地比对 + hookProgress.record）。
 * 优先使用 RSC 父组件通过 Context 传入的初始进度（直查库），兜底回退到客户端 Hook 请求 API。
 */
export function StudyQuiz({
  items,
  subject,
  color = 'bg-moko-blue',
  textColor = 'text-[#2f6b8a]',
  shuffleOptions = true,
  autoSpeak,
  randomOrder = true,
  moduleKey,
  subjectKey,
  roundSize = 8,
  variant,
}: Props) {
  const sKey = subjectKey ?? SUBJ_KEY[subject] ?? subject;
  const ctx = useStudyContext();
  const ctxModuleKey = ctx?.moduleKey ?? moduleKey ?? '';
  const ctxSubjectKey = ctx?.subject ?? sKey;
  const serverMode = isServerScoredQuizModule(ctxModuleKey);

  // 优先使用 Context 传入的初始进度（RSC 直查库），兜底用 Hook 请求 API
  const hookProgress = useModuleProgress(ctxSubjectKey, ctxModuleKey);
  const initialStars = ctx?.initialProgress?.stars ?? hookProgress.stars ?? 0;

  // 首帧用确定性顺序（SSR 与客户端一致），挂载后再按 randomOrder 打乱。
  // 原先用 useMemo(shuffle, []) 在**渲染期**求值：服务端与客户端结果不同 → hydration 不一致。
  const [order, setOrder] = useState<number[]>(() => items.map((_, i) => i));
  useMountEffect(() => {
    if (randomOrder) setOrder(shuffle(items.map((_, i) => i)));
    // 仅在挂载时生成一次题目顺序
  });
  const [pos, setPos] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [feedbackLine, setFeedbackLine] = useState(''); // 当前答对/答错时萌可说的一句话（语音与显示共用）
  const [rightCount, setRightCount] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [questionsAnswered, setQuestionsAnswered] = useState(0);
  const [roundDone, setRoundDone] = useState(false);
  const [roundStars, setRoundStars] = useState(0);
  const [roundAcc, setRoundAcc] = useState(0);
  // 使用 initialStars 初始化显示用星数
  const [displayStars, setDisplayStars] = useState(initialStars);
  const attemptsRef = useRef(0);
  const rightRef = useRef(0);
  const answeredRef = useRef(0);
  const feedbackGen = useRef(0); // 每次作答自增，避免旧反馈的「读完回调」误改当前状态
  const logM = useMistakeLogger();
  // 语音静音开关：跨页共享（useTtsMuted 读写 localStorage，静音时立刻 cancelTts）。
  const { muted, ready: speechReady, toggleMuted } = useTtsMuted();

  // —— 服务端判分模式的对局状态 ——
  const [run, setRun] = useState<QuizRunStartResponse | null>(null);
  const [runError, setRunError] = useState('');
  const [starting, setStarting] = useState(false);
  const [revealedAnswer, setRevealedAnswer] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const runGen = useRef(0);
  const pendingAttempt = useRef<{ option: string; id: string } | null>(null);

  const startRun = useCallback(() => {
    if (!serverMode) return;
    const gen = ++runGen.current;
    feedbackGen.current += 1;
    pendingAttempt.current = null;
    setStarting(true);
    setRunError('');
    setRun(null);
    setPicked(null);
    setRevealedAnswer(null);
    setFeedbackLine('');
    setNotice('');
    setRoundDone(false);
    setPos(0);
    attemptsRef.current = 0;
    rightRef.current = 0;
    answeredRef.current = 0;
    setAttempts(0);
    setRightCount(0);
    setQuestionsAnswered(0);
    const doFetch = typeof fetch === 'function' ? fetch : null;
    if (!doFetch) {
      setRunError('网络开小差了，请稍后再试');
      setStarting(false);
      return;
    }
    doFetch('/api/module-progress/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moduleKey: ctxModuleKey, variant }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || data.ok !== true) {
          throw new Error((data && typeof data.error === 'string' && data.error) || '题目没准备好');
        }
        return data as QuizRunStartResponse;
      })
      .then((data) => {
        if (runGen.current !== gen) return;
        if (!Array.isArray(data.items) || data.items.length === 0)
          throw new Error('题库暂时没有题目');
        setRun(data);
      })
      .catch((e: unknown) => {
        if (runGen.current !== gen) return;
        setRunError(e instanceof Error && e.message ? e.message : '网络开小差了');
      })
      .finally(() => {
        if (runGen.current === gen) setStarting(false);
      });
  }, [serverMode, ctxModuleKey, variant]);

  useMountEffect(() => {
    if (serverMode) startRun();
  });

  const len = items.length;
  const legacyItem: QuizItem | null = !serverMode && len > 0 ? items[order[pos % len]] : null;
  const serverQ: PublicQuizQuestion | null = serverMode ? (run?.items[pos] ?? null) : null;
  // 朗读/切题依赖的「当前题来源」：同一题内保持引用稳定（判分回填 revealedAnswer 不会重读题）
  const speakSource = serverMode ? serverQ : legacyItem;

  const viewItem = useMemo<QuizItem | null>(() => {
    if (serverMode) {
      if (!serverQ) return null;
      return {
        prompt: <QuizPromptView spec={serverQ.prompt} />,
        speak: serverQ.speak,
        speakEn: serverQ.speakEn,
        options: serverQ.options,
        answer: revealedAnswer ?? '',
        kind: serverQ.kind,
        chapter: serverQ.chapter,
      };
    }
    return legacyItem;
  }, [serverMode, serverQ, legacyItem, revealedAnswer]);

  const options = useMemo(() => {
    if (serverMode) return serverQ?.options ?? [];
    return legacyItem ? (shuffleOptions ? shuffle(legacyItem.options) : legacyItem.options) : [];
    // ⚠️ 依赖必须是 [item, shuffleOptions] 而非 [pos, shuffleOptions]：
    // 挂载 effect 会把 order[0] 从 0 换成随机下标（randomOrder 默认 true），
    // pos 仍是 0 —— 若只依赖 pos，缓存里还是旧题（items[0]）的选项，
    // 首题变成「题干是 A 题、选项是 B 题」，正确答案不在所列选项里，
    // 孩子点哪个都算错（且答错不前进 pos，会永远卡在第一题）。
    // 第四轮 D+E 审查实测发现。
  }, [serverMode, serverQ, legacyItem, shuffleOptions]);

  // 进入每题自动朗读（依赖题源而非 pos：order 打乱后 pos=0 对应的题也换了）
  useUpdateEffect(() => {
    setPicked(null);
    // 挂载后读完 localStorage 才知道是否静音；静音时既不自动读题，也不重新开声。
    if (!speechReady || muted || !speakSource) return;
    if (autoSpeak === 'zh' && speakSource.speak) speakZh(speakSource.speak);
    else if (autoSpeak === 'en' && speakSource.speakEn) speakEn(speakSource.speakEn);
  }, [speakSource, speechReady, muted]);

  function next() {
    setPicked(null);
    setRevealedAnswer(null);
    setFeedbackLine('');
    setPos((p) => p + 1);
  }

  function finishRound() {
    const acc = attemptsRef.current > 0 ? rightRef.current / attemptsRef.current : 0;
    // 星获取门槛调低：做够一轮就至少 1 星（参与奖，保护一年级孩子积极性）；
    // 正确率 ≥70% 给 2 星，≥90% 给 3 星。
    const stars = acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1;
    if (moduleKey)
      hookProgress.record(stars, { correct: rightRef.current, total: attemptsRef.current });
    // 乐观更新显示用星数
    setDisplayStars((prev) => Math.max(prev, stars));
    setRoundAcc(Math.round(acc * 100));
    setRoundStars(stars);
    setRoundDone(true);
  }

  function continueRound() {
    setRoundDone(false);
    setPicked(null);
    setRevealedAnswer(null);
    setFeedbackLine('');
    setNotice('');
    attemptsRef.current = 0;
    rightRef.current = 0;
    answeredRef.current = 0;
    setAttempts(0);
    setRightCount(0);
    setQuestionsAnswered(0);
    if (serverMode) {
      startRun();
    } else {
      setPos((p) => p + 1);
    }
  }

  /** 旧脚本地判分路径（非服务端判分模块）。 */
  function pickLegacy(opt: string) {
    if (picked || !legacyItem) return;
    const gen = ++feedbackGen.current;
    setPicked(opt);
    const ok = opt === legacyItem.answer;
    // 🚀 三重即时反馈（2026-10-20 补齐，与 daily-practice/games 同标准）：
    // SFX <50ms 即响 + 震动——学习模块此前只有 TTS 台词（慢网络下孩子
    // 点了像没反应）。台词仍延迟 350ms 由下方 waitSpeechEnd 链播放。
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {
      /* 触觉不受支持时忽略 */
    }
    attemptsRef.current += 1;
    if (ok) {
      rightRef.current += 1;
      // 仅在「答对并切到下一题」时计入已答题数，重试不计入，
      // 这样一轮严格是 roundSize 道不同题，题头计数也不会跳变。
      answeredRef.current += 1;
    }
    setAttempts(attemptsRef.current);
    setRightCount(rightRef.current);
    setQuestionsAnswered(answeredRef.current);

    if (ok) {
      const line = pickMokoLine(subject, true);
      setFeedbackLine(line); // 镇守萌可口号（取代泛泛的随机夸夸，更有角色陪伴感）
      if (answeredRef.current % roundSize === 0) {
        finishRound();
      } else {
        // 等萌可把这句夸夸读完，再切下一题并朗读新题，避免被新题朗读盖住。
        // 静音时跳过朗读，直接按时切题（不等 4.5 秒）。
        void waitSpeechEnd(
          muted
            ? Promise.resolve()
            : playTtsEnd(`${line}`, 'zh', { wsRate: 0.85, preferStatic: true }),
          muted ? 0 : 4500
        ).then(() => {
          if (feedbackGen.current === gen) next();
        });
      }
    } else {
      const line = pickMokoLine(subject, false);
      setFeedbackLine(line); // 镇守萌可鼓励（比通用「不对哦」更温柔友好）
      logM({
        subject,
        kind: legacyItem.kind,
        prompt: typeof legacyItem.speak === 'string' ? legacyItem.speak : String(legacyItem.answer),
        answer: legacyItem.answer,
        wrong: opt,
        chapter: legacyItem.chapter,
      });
      // 等萌可鼓励读完再撤掉反馈条（期间选项禁用，孩子不会误触重做导致两句叠加）
      void waitSpeechEnd(
        muted
          ? Promise.resolve()
          : playTtsEnd(`${line}`, 'zh', { wsRate: 0.85, preferStatic: true }),
        muted ? 0 : 4500
      ).then(() => {
        if (feedbackGen.current === gen) setPicked(null);
      });
    }
  }

  /** 服务端判分路径：只上报选项，等 POST /api/module-progress/answer 的判定。 */
  async function pickServer(opt: string) {
    if (picked || !run || !serverQ) return;
    const gen = ++feedbackGen.current;
    let att = pendingAttempt.current;
    if (!att || att.option !== opt) {
      att = { option: opt, id: makeAttemptId() };
      pendingAttempt.current = att;
    }
    const attempt = att;
    setNotice('');
    setPicked(opt);
    let data: QuizAnswerResponse;
    try {
      const res = await fetch('/api/module-progress/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: run.runId,
          index: pos,
          option: opt,
          attemptId: attempt.id,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json || json.ok !== true) {
        throw new Error((json && typeof json.error === 'string' && json.error) || '网络开小差了');
      }
      data = json as QuizAnswerResponse;
    } catch (e: unknown) {
      if (feedbackGen.current !== gen) return;
      // 判定失败不猜答案：撤掉等待态，提示再点一次（同选项重试复用同一 attemptId，不会重复计次）
      setPicked(null);
      const msg = e instanceof Error && e.message ? e.message : '网络开小差了';
      setNotice(`${msg}，再点一次试试～`);
      return;
    }
    if (feedbackGen.current !== gen) return;
    pendingAttempt.current = null;
    const ok = data.correct;
    setPicked(opt);
    setRevealedAnswer(data.answer);
    setAttempts(data.attempts);
    setRightCount(data.right);
    setQuestionsAnswered(data.answered);
    try {
      if (ok) sfxCorrect();
      else sfxWrong();
      navigator.vibrate?.(ok ? 30 : [40, 40, 40]);
    } catch {
      /* 触觉不受支持时忽略 */
    }
    const line = pickMokoLine(subject, ok);
    setFeedbackLine(line);
    const speech = waitSpeechEnd(
      muted ? Promise.resolve() : playTtsEnd(`${line}`, 'zh', { wsRate: 0.85, preferStatic: true }),
      muted ? 0 : 4500
    );
    if (ok) {
      if (data.done) {
        // 星级 / 正确率以服务端结算为准（module_progress 已同事务写入）
        const best = Math.max(data.progress?.stars ?? 0, data.stars);
        setDisplayStars((prev) => Math.max(prev, best));
        setRoundAcc(data.accuracy);
        setRoundStars(data.stars);
        setRoundDone(true);
        return;
      }
      void speech.then(() => {
        if (feedbackGen.current === gen) next();
      });
    } else {
      logM({
        subject,
        kind: serverQ.kind,
        prompt: typeof serverQ.speak === 'string' ? serverQ.speak : data.answer,
        answer: data.answer,
        wrong: opt,
        chapter: serverQ.chapter,
      });
      void speech.then(() => {
        if (feedbackGen.current === gen) {
          setPicked(null);
          setRevealedAnswer(null);
        }
      });
    }
  }

  function pick(opt: string) {
    if (serverMode) {
      void pickServer(opt);
    } else {
      pickLegacy(opt);
    }
  }

  const progressPct = attempts > 0 ? Math.round((rightCount / attempts) * 100) : 100;

  // 服务端判分：开局中 / 开局失败
  if (serverMode && !run) {
    return (
      <div className="rounded-2xl p-6 bg-white shadow-lg border-2 border-[#7fb5de]/10 text-center">
        {runError ? (
          <>
            <p className="text-sm font-bold text-[#b0523a] mb-3">{runError}</p>
            <button
              onClick={startRun}
              disabled={starting}
              className="px-5 py-2 rounded-full bg-[#7fb5de] text-[#4a2c1c] font-bold text-sm active:scale-95 transition disabled:opacity-50"
            >
              再试一次
            </button>
          </>
        ) : (
          <p className="text-sm font-bold text-[#6b5040]" role="status">
            正在准备题目…
          </p>
        )}
      </div>
    );
  }

  // 本轮结算封面
  if (roundDone) {
    return (
      <RoundSummary
        roundStars={roundStars}
        roundAcc={roundAcc}
        attempts={attempts}
        displayStars={displayStars}
        color={color}
        onContinue={continueRound}
      />
    );
  }

  if (!viewItem) return null;

  const judging = serverMode && picked !== null && revealedAnswer === null;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl p-5 bg-white shadow-lg border-2 border-[#7fb5de]/10">
        <QuizHeader
          rightCount={rightCount}
          progressPct={progressPct}
          moduleKey={moduleKey}
          questionsAnswered={questionsAnswered}
          roundSize={serverMode && run ? run.roundSize : roundSize}
          item={viewItem}
          muted={muted}
          onToggleMute={toggleMuted}
          onSpeak={() =>
            viewItem.speak ? speakZh(viewItem.speak) : viewItem.speakEn && speakEn(viewItem.speakEn)
          }
        />
        <div className="text-center mb-4 text-lg font-bold text-[#5b4032]">{viewItem.prompt}</div>
        <QuizOptions
          options={options}
          answer={viewItem.answer}
          picked={picked}
          textColor={textColor}
          onPick={pick}
        />
        {judging && (
          <p className="text-center text-xs text-[#8a7565] font-bold mt-2" role="status">
            正在判定…
          </p>
        )}
        {notice && (
          <p className="text-center text-xs text-[#b0523a] font-bold mt-2" role="alert">
            {notice}
          </p>
        )}
        {picked && (!serverMode || revealedAnswer !== null) && (
          <CorrectFeedback
            subject={subject}
            ok={picked === viewItem.answer}
            item={viewItem}
            line={feedbackLine}
          />
        )}
      </div>
      <div
        className={`rounded-2xl p-3 ${feltAccentBg(color)} text-[#4a2c1c] text-center text-sm font-bold shadow`}
      >
        换一题继续练，闯关不嫌多～
      </div>
    </div>
  );
}
