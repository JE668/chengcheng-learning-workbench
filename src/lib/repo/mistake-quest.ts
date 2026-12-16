/**
 * 错题闯关服务端判分仓储层（v30：mistake_quest_runs 快照表）。
 *
 * 和 16 个 /games 小游戏的区别：题目来自孩子的到期错题（数据库行），不能只靠种子重建，
 * 所以开局时把 buildQuest 的结果快照落库（含答案，只留服务端）；客户端拿到的题面不含
 * answer / wrong。每次作答由 recordQuestAnswer 在写锁 + 事务里判对错、记流水、推进 SM-2；
 * 结算由 verifyMistakeQuest 基于快照重放算分，客户端上报的分数一律不作数。
 */
import { getDb, withWriteLock } from '@/lib/db';
import { MISTAKE_QUEST_GAME_ID, type QuestQuestion } from '@/lib/mistake-quest';
import { reviewMistake } from '@/lib/mistakes';
import { createGameRun, getGameRun, updateGameRunActions } from '@/lib/repo/game-runs';

/** 开局：写 game_runs 台账 + 题目快照（同事务，要么都成要么都不成）。 */
export async function createMistakeQuestRun(input: {
  runId: string;
  childId: number;
  seed: number;
  questions: QuestQuestion[];
}): Promise<void> {
  await withWriteLock(async () => {
    const db = getDb();
    await db.execute('BEGIN IMMEDIATE');
    try {
      await createGameRun({
        id: input.runId,
        childId: input.childId,
        gameId: MISTAKE_QUEST_GAME_ID,
        level: 1,
        seed: input.seed,
      });
      await db.execute({
        sql: 'INSERT INTO mistake_quest_runs (run_id, child_id, questions) VALUES (?, ?, ?)',
        args: [input.runId, input.childId, JSON.stringify(input.questions)],
      });
      await db.execute('COMMIT');
    } catch (e) {
      await db.execute('ROLLBACK');
      throw e;
    }
  });
}

/** 读回开局快照题目（含答案，只在服务端用）。 */
export async function getMistakeQuestSnapshot(runId: string): Promise<QuestQuestion[] | null> {
  const res = await getDb().execute({
    sql: 'SELECT questions FROM mistake_quest_runs WHERE run_id = ?',
    args: [runId],
  });
  const row = res.rows[0];
  if (!row) return null;
  try {
    const parsed = JSON.parse(String(row.questions));
    return Array.isArray(parsed) ? (parsed as QuestQuestion[]) : null;
  } catch {
    return null;
  }
}

/** game_runs.actions 里存的是「按题序的作答选项」JSON 数组。 */
export function parseQuestActions(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export type QuestAnswerOutcome =
  | { kind: 'not_found' }
  | { kind: 'settled' }
  | { kind: 'out_of_range' }
  | { kind: 'bad_option' }
  | { kind: 'bad_order' }
  | {
      kind: 'ok';
      /** 这一次是否新记下的（false = 之前已答过，本次只回放判定） */
      recorded: boolean;
      correct: boolean;
      /** 实际记下的选项（幂等重试时可能与本次传的不同） */
      action: string;
      answer: string;
      wrong: string | null;
      actions: string[];
    };

/**
 * 记一次作答（服务端权威判对错）。
 * 在写锁 + 事务里：重读台账 → 校验题号/选项 → 记流水 → reviewMistake 推进 SM-2。
 * 同一题重复提交（网络重试）只回放第一次的结果，不重复推进复习计划。
 */
export async function recordQuestAnswer(input: {
  runId: string;
  childId: number;
  index: number;
  option: string;
}): Promise<QuestAnswerOutcome> {
  return withWriteLock(async () => {
    const db = getDb();
    await db.execute('BEGIN IMMEDIATE');
    try {
      const outcome = await recordQuestAnswerLocked(input);
      await db.execute('COMMIT');
      return outcome;
    } catch (e) {
      await db.execute('ROLLBACK');
      throw e;
    }
  });
}

async function recordQuestAnswerLocked(input: {
  runId: string;
  childId: number;
  index: number;
  option: string;
}): Promise<QuestAnswerOutcome> {
  const { runId, childId, index, option } = input;
  const run = await getGameRun(runId);
  if (!run || run.childId !== childId || run.gameId !== MISTAKE_QUEST_GAME_ID) {
    return { kind: 'not_found' };
  }
  const questions = await getMistakeQuestSnapshot(runId);
  if (!questions) return { kind: 'not_found' };
  if (run.status !== 'active') return { kind: 'settled' };
  if (!Number.isInteger(index) || index < 0 || index >= questions.length) {
    return { kind: 'out_of_range' };
  }
  const q = questions[index];
  if (!q.options.includes(option)) return { kind: 'bad_option' };
  const actions = parseQuestActions(run.actions);
  if (index < actions.length) {
    const prev = actions[index];
    return {
      kind: 'ok',
      recorded: false,
      correct: prev === q.answer,
      action: prev,
      answer: q.answer,
      wrong: q.wrong,
      actions,
    };
  }
  if (index > actions.length) return { kind: 'bad_order' };
  const correct = option === q.answer;
  const next = [...actions, option];
  const updated = await updateGameRunActions(runId, next);
  if (!updated) return { kind: 'settled' };
  await reviewMistake(childId, q.id, correct, correct ? null : 'concept');
  return {
    kind: 'ok',
    recorded: true,
    correct,
    action: option,
    answer: q.answer,
    wrong: q.wrong,
    actions: next,
  };
}
