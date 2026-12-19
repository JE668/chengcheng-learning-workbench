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
  genMultiStepWordProblemQ,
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
   核心生成逻辑：6 关 × 3 题（萌可闯关）
   ------------------------------------------------------------
   关卡结构与 src/lib/game-rules/daily-stage.ts 的 DAILY_STAGES 一一对应；
   题目顺序即关卡顺序（第 i 关 = 下标 i*3 .. i*3+2），客户端按 3 题一段切关，
   题目里不额外存 stage 字段 —— 这样旧存档（25 题的平铺题组）也能按学科回退成关卡。
   ============================================================ */

/** 今日闯关的关数（与 DAILY_STAGES.length 一致） */
export const DAILY_STAGE_COUNT = 6;
/** 每关题数 */
export const DAILY_STAGE_SIZE = 3;

export async function generateQuestions(childId: number): Promise<PracticeQuestion[]> {
  const streak = await computePracticeStreak(childId, dateStr());
  const diffLevel = Math.min(4, Math.floor(streak / 7)); // 0~4：每 7 天升一级
  const hardAt = (idx: number) => idx < diffLevel; // 前 diffLevel 道用难题
  const usedChars = new Set<string>();
  const usedEn = new Set<string>();

  /** 生成一关：生成器先洗牌再出题，同一关的题型顺序每天也不一样 */
  const build = (fns: (() => PracticeQuestion)[]): PracticeQuestion[] =>
    shuffle(fns).map((fn) => fn());

  // 关 1「拼音森林」语文识别：听音 / 听写 / 识字（高难度或随机换古诗）
  const stage1 = build([
    () => genUniquePinyinQ(usedChars),
    () => genUniqueDictationQ(usedChars),
    () =>
      diffLevel >= 3 || Math.random() < 0.5 ? genUniquePoemQ() : genUniqueChineseQuizQ(usedChars),
  ]);

  // 关 2「字词温泉」语文理解：反义词 / 谚语 / 谜语 —— 低级别也要「想得通」
  const stage2 = build([() => genUniqueAntonymQ(), () => genProverbQ(), () => genRiddleQ()]);

  // 关 3「算术矿山」数学口算：三道全走 genMathQ，前 diffLevel 道用难题。
  // 刻意排除除法：一年级尚未学除法，避免超纲。
  const stage3 = [genMathQ(hardAt(0)), genMathQ(hardAt(1)), genMathQ(hardAt(2))];

  // 关 4「应用城堡」数学应用：应用题 + 乘法 + 三位数加减 / 钟表（随难度换题型）
  const stage4 = build([
    () => genWordProblemQ(),
    () => (diffLevel >= 1 ? genMultiplyQ() : genWordProblemQ()),
    () => (diffLevel >= 2 ? genThreeDigitAddSubQ() : genClockQ()),
  ]);

  // 关 5「单词集市」英语：听音选词 / 看图选词 / 首字母
  const stage5 = build([
    () => genUniqueEnglishQ(usedEn, diffLevel),
    () => genUniqueEnPicQ(usedEn, diffLevel),
    () => genUniqueEnInitialQ(diffLevel),
  ]);

  // 关 6「萌可王座」Boss：到期错题优先（最多 2 道），缺额用算法题 / 多步应用题补齐。
  // 错题必须排在最后的 Boss 关：它们不计入三科通过率（kind === 'mistake'），
  // 放在前面会把「答错就掉勇气」的节奏打乱成「一进来就碰难题」。
  const boss: PracticeQuestion[] = [];
  try {
    const due = await getDueMistakes(childId, 6);
    for (const m of due) {
      if (boss.length >= 2) break;
      const q = genMistakeQ(m, due);
      if (q) boss.push(q);
    }
  } catch {
    /* 错题本还没建表 / 查询失败时，Boss 关全部用难题补齐 */
  }
  // ⚠️ 必须过滤掉没有生成器的主题：ALGORITHM_TOPICS 与 ALGORITHM_GENERATORS 是
  // 两个各自维护的清单（`adding-parens` 只在主题表里），不过滤就会 gen(1) 抛
  // TypeError 让整个 GET /api/daily-practice 500，且是偶发（只有抽中坏主题才炸）。
  const algoFillers = ALGORITHM_TOPICS.filter((topic) => ALGORITHM_GENERATORS[topic.id]).map(
    (topic) => () => {
      const gen = ALGORITHM_GENERATORS[topic.id];
      return genAlgorithmQ(gen(1)); // 第 1 关难度
    }
  );
  const fillers = shuffle([
    () => genMultiplyQ(),
    () => genMultiStepWordProblemQ(),
    () => genThreeDigitAddSubQ(),
    ...algoFillers,
  ]);
  let fi = 0;
  while (boss.length < DAILY_STAGE_SIZE && fi < fillers.length) {
    boss.push(fillers[fi]());
    fi++;
  }

  return [...stage1, ...stage2, ...stage3, ...stage4, ...stage5, ...boss];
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
