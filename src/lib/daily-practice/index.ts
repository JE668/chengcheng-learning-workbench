import { getDb, withWriteTransaction } from '../db';
import { confirm, logGrowthEvent } from '../castle';
import { GRADE1_CHAR_UNITS, MATH_UNITS } from '../study-data';
import { mokoChars, subjectMokoKey, SUN_PER_SUBJECT } from '../moko';
import { mokoCollection } from '../moko-collection';
import { getDueMistakes, reviewMistake } from '../mistakes';
import { upsertModuleProgress, getTextbookProgress } from '../progress-store';
import { dateStr, addDays } from '../date';
import { MILESTONE_DAYS } from '../economy';
import { safeJsonParse } from '../safe-json';
import type { Subject } from '../types';

import type {
  PracticeQuestion,
  PracticeDayRecord,
  PracticeSubmitResult,
  SubjectResult,
  SubjectStatus,
} from './types';

// 导入所有生成器
import { passThreshold, DAILY_CORE_MODULE, shuffle } from './types';
// GA 式服务端重放：与页面即时 HUD 共用同一份纯规则（见 game-rules/daily-quest.ts 文件头）
import { replayQuest } from '../game-rules/daily-quest';

import {
  genProverbQ,
  genRiddleQ,
  genUniquePinyinQ,
  genUniqueDictationQ,
  genUniqueChineseQuizQ,
  genUniqueAntonymQ,
  genUniquePoemQ,
} from './gen-chinese';

import {
  genMathQ,
  genWordProblemQ,
  genOrdinalQ,
  genCompareQ,
  genMultiplyQ,
  genThreeDigitAddSubQ,
  genClockQ,
} from './gen-math';

import { genUniqueEnglishQ, genUniqueEnPicQ, genUniqueEnInitialQ } from './gen-english';

import { genMistakeQ } from './gen-mistake';

import { genAlgorithmQ } from './gen-algorithm';
import { ALGORITHM_GENERATORS } from '../algorithm/generators';
import { ALGORITHM_TOPICS } from '../algorithm/topics';

// 类型导出
export type {
  PracticeQuestion,
  PracticeDayRecord,
  PracticeSubmitResult,
  SubjectResult,
  SubjectStatus,
} from './types';

// 核心函数导出
export { passThreshold, DAILY_CORE_MODULE };

/* ============================================================
   核心生成逻辑
   ============================================================ */

export async function generateQuestions(childId: number): Promise<PracticeQuestion[]> {
  const qs: PracticeQuestion[] = [];

  // 0) 错题优先：今天到期的错题最多抽 2 题排在最前面
  try {
    const due = await getDueMistakes(childId, 6);
    for (const m of due) {
      if (qs.length >= 2) break;
      const q = genMistakeQ(m, due);
      if (q) qs.push(q);
    }
  } catch {
    /* 错题本还没建表/查询失败时，不影响正常出题 */
  }

  // 全局去重：当天已出现的汉字/单词不再重复出题，避免同一知识点反复出现
  const usedChars = new Set<string>();

  // 根据连续天数决定难度：天数越多，难题比例越高。
  // ⚠️ 必须在构建任何题池之前计算——语文/英语的池子构成也吃 diffLevel
  //（此前只有数学口算接了难度，README 声明的「难度递增」对三科只兑现了一科）。
  const streak = await computePracticeStreak(childId, dateStr());
  const diffLevel = Math.min(4, Math.floor(streak / 7)); // 0~4：每7天升一级
  const useHard = (idx: number) => idx < diffLevel; // 前 diffLevel 道用难题

  // 语文 10 题：每天随机出不同题型组合，保持新鲜感。
  // 难度递增（diffLevel 0~4）：识别型题（拼音/听写）逐步让位给理解型题
  //（反义词/谚语/谜语/古诗）。低级别以「认得出」为主，高级别以「想得通」为主——
  // 对一年级孩子，古诗/谚语不超纲（都是已学篇目），只是从识别升级到理解运用。
  const zhEasyPool: (() => PracticeQuestion)[] = [
    () => genUniquePinyinQ(usedChars), // 带去重的拼音题
    () => genUniquePinyinQ(usedChars),
    () => genUniqueDictationQ(usedChars), // 带去重的听写题
    () => genUniqueDictationQ(usedChars),
    () => genUniqueDictationQ(usedChars),
    () => genUniqueChineseQuizQ(usedChars), // 识字（看释义选字）
    () => genUniquePoemQ(), // 古诗（识别层面）
  ];
  const zhHardPool: (() => PracticeQuestion)[] = [
    () => genUniqueAntonymQ(), // 反义词（理解：词义反向）
    () => genProverbQ(), // 谚语配对（理解：句意）
    () => genRiddleQ(), // 谜语（推理）
  ];
  // diffLevel=0 → 3 道理解题（池子天然包含）；每升一级再换入 ~1 道识别题。
  // ⚠️ 难题池只有 3 个生成器：zhHardCount 超过 3 时（diffLevel≥1），缺额用
  // 池内生成器循环补齐——原来只把 easy 池截短（10 - zhHardCount），难题
  // 数量并没有变多，反而把语文总题量压到 10 - diffLevel 道（diffLevel=4
  // 时只有 6 道），违背「语文 10 题」契约。
  const zhHardCount = Math.min(3 + diffLevel, 6);
  const hardFns: (() => PracticeQuestion)[] = [];
  for (let i = 0; i < zhHardCount; i++) hardFns.push(zhHardPool[i % zhHardPool.length]);
  const zhPool = [...hardFns, ...zhEasyPool.slice(0, Math.max(0, 10 - zhHardCount))];
  const zhPick = shuffle(zhPool).slice(0, 10);
  for (const fn of zhPick) qs.push(fn());

  // 数学 10 题：基础口算+应用题+乘法表+三位数加减+算法题等，每天随机（数字题天然不重复，无需去重）。
  // 刻意排除除法：一年级尚未学除法，避免超纲。
  const mathPool: (() => PracticeQuestion)[] = [
    () => genMathQ(useHard(0)),
    () => genMathQ(useHard(1)),
    () => genMathQ(useHard(2)),
    () => genMathQ(useHard(3)),
    () => genMathQ(useHard(4)),
    () => genMathQ(useHard(5)), // 6 道口算（难度递增）
    () => genWordProblemQ(), // 应用题
    () => genWordProblemQ(), // 应用题
    () => genWordProblemQ(), // 应用题
    () => genWordProblemQ(), // 应用题
    () => genMultiplyQ(), // 乘法口诀表（2~9）
    () => genThreeDigitAddSubQ(), // 三个两位数相加减
    () => genCompareQ(), // 比大小（老文件题型保留）
    () => genOrdinalQ(), // 序数（老文件题型保留）
    () => genClockQ(), // 钟表（老文件题型保留）
    // 算法题：每天随机抽 2 道，从**有生成器**的算法主题中出题
    //
    // ⚠️ 必须过滤掉没有生成器的主题。ALGORITHM_TOPICS 与 ALGORITHM_GENERATORS
    // 是两个各自维护的清单，目前 `adding-parens` 只在主题表里（生成器表里多的是 misc）。
    // 不过滤就会 `gen(1)` 抛 TypeError: gen is not a function，让整个
    // GET /api/daily-practice 500；**症状是偶发** —— 数学题池 shuffle 后
    // slice(0,10)，只有抽中那个坏主题才炸（CI 上因此红了三次重试）。
    // 同一份数据在 src/lib/algorithm/generators.ts 的 genPracticeSet() 里
    // 本来就有判空（`if (!gen) return []`），这里是漏了。
    ...ALGORITHM_TOPICS.filter((topic) => ALGORITHM_GENERATORS[topic.id]).map((topic) => () => {
      const gen = ALGORITHM_GENERATORS[topic.id];
      const algoQ = gen(1); // 使用第 1 关难度
      return genAlgorithmQ(algoQ);
    }),
  ];
  const mathPick = shuffle(mathPool).slice(0, 10);
  for (const fn of mathPick) qs.push(fn());

  // 英语 5 题：听音选词 + 看图选词 + 首字母，每天随机组合（单词去重）。
  // 难度递增：level 0 只出教材单元词；diffLevel 升级后按比例混入 Extra 拓展词。
  const usedEn = new Set<string>();
  const enPool: (() => PracticeQuestion)[] = [
    () => genUniqueEnglishQ(usedEn, diffLevel),
    () => genUniqueEnglishQ(usedEn, diffLevel),
    () => genUniqueEnPicQ(usedEn, diffLevel),
    () => genUniqueEnInitialQ(diffLevel),
    () => genUniqueEnPicQ(usedEn, diffLevel),
  ];
  for (const fn of enPool) qs.push(fn());

  return qs;
}

/* ----------------------------- 连续练习天数 ----------------------------- */
export async function computePracticeStreak(childId: number, today: string): Promise<number> {
  const db = getDb();
  // 一次性查询最近 400 天的记录，避免循环 N 次 DB 查询
  const start = addDays(today, -400);
  const res = await db.execute({
    sql: 'SELECT day FROM daily_practice WHERE child_id = ? AND completed = 1 AND day >= ? AND day <= ? ORDER BY day DESC',
    args: [childId, start, today],
  });
  const completedDays = new Set(res.rows.map((r) => String(r.day)));
  let streak = 0;
  let d = today;
  while (completedDays.has(d)) {
    streak++;
    d = addDays(d, -1);
  }
  return streak;
}

/* ----------------------------- 对外接口 ----------------------------- */
/**
 * 取今天的一练数据。generate=true 且无记录时，自动生成并落库（保证刷新一致）。
 */
export async function getTodayPractice(
  childId: number,
  generate = false
): Promise<PracticeDayRecord> {
  const db = getDb();
  const today = dateStr();
  let row = (
    await db.execute({
      sql: 'SELECT * FROM daily_practice WHERE child_id = ? AND day = ?',
      args: [childId, today],
    })
  ).rows[0];
  if (!row && generate) {
    const qs = await generateQuestions(childId);
    await db.execute({
      sql: 'INSERT OR IGNORE INTO daily_practice (child_id, day, completed, correct, total, questions) VALUES (?, ?, 0, 0, ?, ?)',
      args: [childId, today, qs.length, JSON.stringify(qs)],
    });
    row = (
      await db.execute({
        sql: 'SELECT * FROM daily_practice WHERE child_id = ? AND day = ?',
        args: [childId, today],
      })
    ).rows[0];
  } else if (row && row.questions) {
    // 缓存命中：当天已有题目，即使刷新页面也不重新生成
    // 确保孩子看到的是同一套题，不会做到一半刷新就全变了
  }
  const streak = await computePracticeStreak(childId, today);
  const nextMilestoneDay = MILESTONE_DAYS.find((d) => d > streak);
  const nextMilestone = nextMilestoneDay != null ? nextMilestoneDay - streak : 0;
  // 教材进度提示：帮孩子知道当前学到哪、该重点练什么
  let textbookHint: string | undefined;
  try {
    const tb = await getTextbookProgress(childId);
    const chCh = tb['chinese'] ?? 0;
    const mathCh = tb['math'] ?? 0;
    const cnUnit = GRADE1_CHAR_UNITS.find((u) => u.chapter === chCh);
    const mathUnit = MATH_UNITS.find((u) => u.chapter === mathCh);
    const parts: string[] = [];
    if (cnUnit) parts.push(`语文第${cnUnit.chapter}单元「${cnUnit.unit}」`);
    if (mathUnit) parts.push(`数学第${mathUnit.chapter}单元「${mathUnit.unit}」`);
    if (parts.length > 0)
      textbookHint = `📖 课本进度：${parts.join('，')}。每日一练的题型和课本同步，加油巩固！`;
  } catch {
    /* textbook progress 查询失败不影响出题 */
  }
  if (!row) {
    return {
      completed: false,
      correct: 0,
      total: 0,
      questions: [],
      practiceStreak: streak,
      nextMilestone,
      textbookHint,
    };
  }
  const questions: PracticeQuestion[] = row.questions
    ? safeJsonParse<PracticeQuestion[]>(String(row.questions), [])
    : [];
  return {
    completed: Number(row.completed) === 1,
    correct: Number(row.correct),
    total: Number(row.total),
    questions,
    practiceStreak: streak,
    nextMilestone,
    textbookHint,
  };
}

/**
 * 提交答案：按「学科」逐科判定。
 * - 某科 3 题全对 → 该科打卡完成（confirm 发阳光 + 对应萌可），已确认的科不会因重做答错被取消；
 * - 三科全部确认 → 今日一练完成（completed=1），并参与连续天数 / 7 天大奖。
 */
export async function submitPractice(
  childId: number,
  answers: number[]
): Promise<PracticeSubmitResult> {
  const db = getDb();
  const today = dateStr();
  let row = (
    await db.execute({
      sql: 'SELECT * FROM daily_practice WHERE child_id = ? AND day = ?',
      args: [childId, today],
    })
  ).rows[0];
  if (!row) {
    const qs = await generateQuestions(childId);
    await db.execute({
      sql: 'INSERT OR IGNORE INTO daily_practice (child_id, day, completed, correct, total, questions) VALUES (?, ?, 0, 0, ?, ?)',
      args: [childId, today, qs.length, JSON.stringify(qs)],
    });
    row = (
      await db.execute({
        sql: 'SELECT * FROM daily_practice WHERE child_id = ? AND day = ?',
        args: [childId, today],
      })
    ).rows[0];
  }
  const questions: PracticeQuestion[] = safeJsonParse<PracticeQuestion[]>(
    String(row.questions),
    []
  );
  // total 不再单独使用：落库与返回值的 total 均为 gradedTotal（与 correct
  // 同口径、不含错题重练），见下方 subjects 循环里的累计注释。

  // 按学科归类题目
  const bySubject: Record<Subject, PracticeQuestion[]> = { 语文: [], 数学: [], 英语: [] };
  for (const q of questions) (bySubject[q.subject] ?? bySubject['语文']).push(q);

  // 错题复习结果回写间隔重复（reviewMistake 内部按「今天是否到期」做幂等，重复提交只按第一次算）
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    if (q.kind !== 'mistake') continue;
    try {
      await reviewMistake(childId, q.mistakeId, answers[i] === q.answer);
    } catch {
      /* 单条复习失败不影响整体交卷 */
    }
  }

  // 今天已确认过的学科（防止重复发奖 / 重做答错取消）
  const doneRows = await db.execute({
    sql: 'SELECT subject FROM daily_checkins WHERE child_id = ? AND day = ? AND status = ?',
    args: [childId, today, 'confirmed'],
  });
  const doneSet = new Set<string>(doneRows.rows.map((r) => String(r.subject)));

  const subjects: SubjectResult[] = [];
  const newlyMokos: string[] = [];
  let sunlightGain = 0;
  let ticketGain = 0;
  let correctTotal = 0;
  // total 与 correct 同口径：只数非错题（错题重练不计入通过判定，
  // 原来	total = questions.length 含错题，导致 correct 永远比 total 少错题数）
  let gradedTotal = 0;

  for (const s of ['语文', '数学', '英语'] as Subject[]) {
    // 只取非错题的本学科题目来算通过率（错题重练不计入通过判定）
    const qs = (bySubject[s] || []).filter((q) => q.kind !== 'mistake');
    const subTotal = qs.length;
    gradedTotal += subTotal;
    let subCorrect = 0;
    for (const q of qs) {
      const i = questions.indexOf(q);
      if (answers[i] === q.answer) subCorrect++;
    }
    correctTotal += subCorrect;

    const already = doneSet.has(s);
    // 通过门槛：≥80% 即算通过（允许错 1 题），降低挫败感。
    const passed = passThreshold(subCorrect, subTotal);
    if (passed && !already) {
      await confirm(childId, today, s); // confirm 内部已统一发放捕捉券
      // 每日一练某科全对 → 点亮该科核心模块 1 星（解锁对应萌可剧情，见文件头 DAILY_CORE_MODULE）
      const core = DAILY_CORE_MODULE[s];
      if (core) {
        try {
          await upsertModuleProgress(childId, core.subjectKey, core.moduleKey, 1);
        } catch {
          /* 进度写失败不影响打卡发奖 */
        }
      }
      newlyMokos.push(mokoChars[subjectMokoKey[s]]?.name ?? '萌可');
      sunlightGain += SUN_PER_SUBJECT;
      ticketGain += 1;
    }
    // 已确认的科始终视为完成；只有「未确认且本次没全对」才标记为待重练
    const status: SubjectStatus = already ? 'already' : passed ? 'passed' : 'failed';
    subjects.push({ subject: s, correct: subCorrect, total: subTotal, status });
  }

  // 三科是否全部确认
  const conf = await db.execute({
    sql: 'SELECT COUNT(*) AS n FROM daily_checkins WHERE child_id = ? AND day = ? AND status = ?',
    args: [childId, today, 'confirmed'],
  });
  const allDone = Number(conf.rows[0]?.n ?? 0) === 3;

  await db.execute({
    sql: 'UPDATE daily_practice SET correct = ?, total = ?, completed = ? WHERE child_id = ? AND day = ?',
    args: [correctTotal, gradedTotal, allDone ? 1 : 0, childId, today],
  });

  let practiceStreak: number | undefined;
  let milestone: PracticeSubmitResult['milestone'];
  // 繁荣度：本轮恰好补齐第三科时由 confirm 内部加过
  const prosperity = allDone && newlyMokos.length > 0;

  if (allDone) {
    practiceStreak = await computePracticeStreak(childId, dateStr());
    // 读 streak_rewarded + 写奖励必须在同一把写锁内，否则两个并发提交都能通过检查导致双倍奖励。
    // 锁内的多步写再包一层事务：崩溃（断电/docker 重启）落在「+10 币」与
    // 「streak_rewarded=1」之间时，重启后该天未标记已奖励 → 重放会再发一次 10 币。
    // 包进 withWriteTransaction 后要么都成、要么都回滚（与 castle.confirm 同一套做法）。
    // 锁内嵌事务在本仓是安全的：这里调用的都是单语句（upsert/log），
    // 不经过任何再持 withWriteLock 的函数，无重入死锁风险。
    await withWriteTransaction(async () => {
      const stRow = (
        await db.execute({
          sql: 'SELECT streak_rewarded FROM daily_practice WHERE child_id = ? AND day = ?',
          args: [childId, dateStr()],
        })
      ).rows[0];
      if (MILESTONE_DAYS.includes(practiceStreak!) && Number(stRow?.streak_rewarded ?? 0) !== 1) {
        // 先查候选萌可（图鉴里下一只未拥有的 col_ 萌可）
        const ownedKeys = (
          await db.execute({
            sql: 'SELECT moko_key FROM moko_owned WHERE child_id = ?',
            args: [childId],
          })
        ).rows.map((r) => String(r.moko_key));
        const candidate = mokoCollection.find(
          (m) => m.key.startsWith('col_') && !ownedKeys.includes(m.key)
        );
        // +10 星星币与事件日志独立于「是否能再解锁新萌可」，
        // 否则图鉴集齐后（无候选萌可）里程碑奖励会静默消失。
        await db.execute({
          sql: 'UPDATE castle_state SET star_coins = star_coins + 10 WHERE child_id = ?',
          args: [childId],
        });
        const mokoNote = candidate ? `解锁新萌可「${candidate.name}」，并` : '';
        await logGrowthEvent(
          childId,
          'milestone',
          '🌟',
          `连续 ${practiceStreak} 日一练达成！`,
          `${mokoNote}收获 10 星星币！`
        );
        if (candidate) {
          await db.execute({
            sql: `INSERT INTO moko_owned (child_id, moko_key, subject, stage, stage_at, mood, status)
                  VALUES (?, ?, NULL, 'obtained', CURRENT_TIMESTAMP, 3, 'resident')
                  ON CONFLICT(child_id, moko_key) DO UPDATE SET status = 'resident', mood = 3`,
            args: [childId, candidate.key],
          });
          milestone = {
            mokoKey: candidate.key,
            mokoName: candidate.name ?? '新萌可',
            img: candidate.img ?? '',
          };
        }
        await db.execute({
          sql: 'UPDATE daily_practice SET streak_rewarded = 1 WHERE child_id = ? AND day = ?',
          args: [childId, dateStr()],
        });
      }
    });
  }

  const rewards =
    newlyMokos.length > 0 ? { mokos: newlyMokos, sunlight: sunlightGain, prosperity } : undefined;

  // 交卷后把整局按题序重放一遍：分数/电量/连击/三站成绩都由纯规则算出，
  // 客户端那份即时账只是「第一遍」，服务端这份是权威值（GA「规则在服务端有第二份执行」）。
  const quest = replayQuest(
    answers,
    questions.map((item) => ({
      answer: item.answer,
      subject: item.subject,
      // 错题重练不计入通过判定，与上面 subjects 循环同口径
      graded: item.kind !== 'mistake',
    }))
  );

  return {
    ok: true,
    correct: correctTotal,
    total: gradedTotal, // 与 correct 同口径（非错题），见上方 gradedTotal 注释
    completed: allDone,
    subjects,
    quest,
    practiceStreak,
    rewards,
    milestone,
    tickets: ticketGain, // confirm 内部统一发放捕捉券；这里回传本次确认的科目数供页面展示
  };
}
