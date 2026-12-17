/**
 * 学习模块闯关服务端判分仓储层（v31：study_quiz_runs 快照表）。
 *
 * 开局把本轮题目（含答案）快照落库，答案只留服务端；客户端只拿题面。
 * 每次作答由 recordStudyQuizAnswer 在写锁 + 事务里判对错、记流水；
 * 答满一轮后同事务算星并写入 module_progress（客户端上报的分一律不作数）。
 * 同一 attemptId 的重复提交（网络重试）幂等回放第一次的判定，不重复计次。
 */
import { getDb, withWriteLock } from '@/lib/db';
import { getModuleProgress, upsertModuleProgress } from '@/lib/progress-store';
import {
  quizAccuracyPct,
  starsForRound,
  type BankQuizQuestion,
  type QuizAnswerOutcome,
  type QuizProgressSnapshot,
} from '@/lib/study-quiz-meta';

export interface StudyQuizAction {
  id: string;
  q: number;
  option: string;
  correct: boolean;
}

function parseActions(raw: unknown): StudyQuizAction[] {
  try {
    const parsed = JSON.parse(String(raw ?? '[]'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (a): a is StudyQuizAction =>
        !!a &&
        typeof a === 'object' &&
        typeof a.id === 'string' &&
        typeof a.option === 'string' &&
        typeof a.correct === 'boolean' &&
        Number.isInteger(a.q)
    );
  } catch {
    return [];
  }
}

function parseQuestions(raw: unknown): BankQuizQuestion[] | null {
  try {
    const parsed = JSON.parse(String(raw ?? '[]'));
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as BankQuizQuestion[]) : null;
  } catch {
    return null;
  }
}

export interface CreateStudyQuizRunInput {
  runId: string;
  childId: number;
  subject: string;
  moduleKey: string;
  variant: string;
  seed: number;
  questions: BankQuizQuestion[];
}

/** 开局：写入本轮题目快照。 */
export async function createStudyQuizRun(input: CreateStudyQuizRunInput): Promise<void> {
  await getDb().execute({
    sql: 'INSERT INTO study_quiz_runs (run_id, child_id, subject, module_key, variant, seed, questions) VALUES (?, ?, ?, ?, ?, ?, ?)',
    args: [
      input.runId,
      input.childId,
      input.subject,
      input.moduleKey,
      input.variant,
      input.seed,
      JSON.stringify(input.questions),
    ],
  });
}

export interface RecordStudyQuizAnswerInput {
  runId: string;
  childId: number;
  questionIndex: number;
  option: string;
  attemptId: string;
}

export async function recordStudyQuizAnswer(
  input: RecordStudyQuizAnswerInput
): Promise<QuizAnswerOutcome> {
  return withWriteLock(async () => {
    const db = getDb();
    await db.execute('BEGIN IMMEDIATE');
    try {
      const outcome = await recordLocked(input);
      await db.execute('COMMIT');
      return outcome;
    } catch (e) {
      await db.execute('ROLLBACK').catch(() => {});
      throw e;
    }
  });
}

async function recordLocked(input: RecordStudyQuizAnswerInput): Promise<QuizAnswerOutcome> {
  const { runId, childId, questionIndex, option, attemptId } = input;
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT child_id, subject, module_key, questions, actions, status, stars, accuracy FROM study_quiz_runs WHERE run_id = ?',
    args: [runId],
  });
  const row = res.rows[0];
  if (!row || Number(row.child_id) !== childId) return { kind: 'not_found' };
  const questions = parseQuestions(row.questions);
  if (!questions) return { kind: 'not_found' };
  const subject = String(row.subject);
  const moduleKey = String(row.module_key);
  const actions = parseActions(row.actions);
  const right = actions.filter((a) => a.correct).length;
  const attempts = actions.length;
  const isActive = String(row.status) === 'active';

  // 幂等：同一个 attemptId 重复提交 → 回放第一次的判定（含已结算的那一次）
  const existing = actions.find((a) => a.id === attemptId);
  if (existing) {
    const settled = !isActive;
    let progress: QuizProgressSnapshot | null = null;
    if (settled) progress = await getModuleProgress(childId, subject, moduleKey);
    return {
      kind: 'ok',
      recorded: false,
      correct: existing.correct,
      answer: questions[existing.q]?.answer ?? '',
      right,
      attempts,
      answered: right,
      currentIndex: right,
      done: settled,
      stars: settled ? Number(row.stars) : 0,
      accuracy: settled ? Number(row.accuracy) : quizAccuracyPct(right, attempts),
      progress,
    };
  }
  if (!isActive) return { kind: 'settled' };
  // 只能答当前题：已答对 count 题 → 当前正在答第 count 题
  if (!Number.isInteger(questionIndex) || questionIndex !== right) {
    return { kind: 'bad_order', currentIndex: right };
  }
  const q = questions[right];
  if (!q || !q.options.includes(option)) return { kind: 'bad_option' };

  const correct = option === q.answer;
  const next: StudyQuizAction[] = [
    ...actions,
    { id: attemptId, q: questionIndex, option, correct },
  ];
  const nextRight = right + (correct ? 1 : 0);
  const done = nextRight >= questions.length;

  if (!done) {
    await db.execute({
      sql: "UPDATE study_quiz_runs SET actions = ? WHERE run_id = ? AND status = 'active'",
      args: [JSON.stringify(next), runId],
    });
    return {
      kind: 'ok',
      recorded: true,
      correct,
      answer: q.answer,
      right: nextRight,
      attempts: next.length,
      answered: nextRight,
      currentIndex: nextRight,
      done: false,
      stars: 0,
      accuracy: quizAccuracyPct(nextRight, next.length),
      progress: null,
    };
  }

  // 答满一轮：服务端算星 → 写 module_progress（同一事务）→ 标记结算
  const stars = starsForRound(nextRight, next.length);
  const accuracy = quizAccuracyPct(nextRight, next.length);
  await db.execute({
    sql: "UPDATE study_quiz_runs SET actions = ?, status = 'settled', stars = ?, accuracy = ?, settled_at = CURRENT_TIMESTAMP WHERE run_id = ? AND status = 'active'",
    args: [JSON.stringify(next), stars, accuracy, runId],
  });
  const progress = await upsertModuleProgress(childId, subject, moduleKey, stars);
  return {
    kind: 'ok',
    recorded: true,
    correct,
    answer: q.answer,
    right: nextRight,
    attempts: next.length,
    answered: nextRight,
    currentIndex: nextRight,
    done: true,
    stars,
    accuracy,
    progress,
  };
}
