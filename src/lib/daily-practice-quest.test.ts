// @vitest-environment node
/**
 * 交卷时的服务端重放（GA「规则在服务端有第二份执行」）。
 *
 * submitPractice 除了发奖，还要把整局按题序重放一遍，回传权威分数/电量/三站成绩；
 * 页面只用 payload.quest.score 展示，客户端改自己的即时账骗不到分。
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { ensureSchema, getDb } from '@/lib/db';
import { dateStr } from '@/lib/date';
import { submitPractice } from '@/lib/daily-practice';
import type { PracticeQuestion } from '@/lib/daily-practice/types';
import { replayQuest } from '@/lib/game-rules/daily-quest';

const CHILD = 7801;

const QUESTIONS: PracticeQuestion[] = [
  {
    id: 'q-py-1',
    kind: 'pinyin',
    subject: '语文',
    prompt: '「妈」的拼音是？',
    han: '妈',
    audioText: '妈',
    options: ['mā', 'má'],
    answer: 0,
    explain: '一声平',
  },
  {
    id: 'q-py-2',
    kind: 'pinyin',
    subject: '语文',
    prompt: '「马」的拼音是？',
    han: '马',
    audioText: '马',
    options: ['mǎ', 'mà'],
    answer: 0,
    explain: '三声',
  },
  {
    id: 'q-m-1',
    kind: 'math',
    subject: '数学',
    prompt: '3 + 4 = ?',
    options: ['7', '8'],
    answer: 0,
    explain: '3 + 4 = 7',
  },
  {
    id: 'q-en-1',
    kind: 'english',
    subject: '英语',
    prompt: '「苹果」用英语怎么说？',
    word: 'apple',
    cn: '苹果',
    emoji: '🍎',
    options: ['apple', 'pear'],
    answer: 0,
    explain: 'apple 苹果',
  },
];

async function seed() {
  await ensureSchema();
  const db = getDb();
  await db.execute({
    sql: `INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name)
          VALUES (?, 'quest-child', '', 'child', '测试娃')`,
    args: [CHILD],
  });
  await db.execute({ sql: 'DELETE FROM daily_practice WHERE child_id = ?', args: [CHILD] });
  await db.execute({ sql: 'DELETE FROM daily_checkins WHERE child_id = ?', args: [CHILD] });
  await db.execute({
    sql: `INSERT INTO daily_practice (child_id, day, completed, correct, total, questions)
          VALUES (?, ?, 0, 0, ?, ?)`,
    args: [CHILD, dateStr(), QUESTIONS.length, JSON.stringify(QUESTIONS)],
  });
}

beforeEach(seed);

describe('submitPractice · 服务端闯关重放', () => {
  it('回传的 quest 与纯规则 replayQuest 逐项一致', async () => {
    // 语文第 2 题故意答错：语文 1/2 不过、数学与英语各 1/1 过
    const answers = [0, 1, 0, 0];
    const result = await submitPractice(CHILD, answers);
    const expected = replayQuest(
      answers,
      QUESTIONS.map((item) => ({ answer: item.answer, subject: item.subject, graded: true }))
    );
    expect(result.quest).toBeTruthy();
    expect(result.quest!.score).toBe(expected.score);
    expect(result.quest!.battery).toBe(expected.battery);
    expect(result.quest!.maxStreak).toBe(expected.maxStreak);
    expect(result.quest!.correct).toBe(3);
    expect(result.quest!.total).toBe(4);
    expect(result.quest!.steps.map((step) => step.ok)).toEqual([true, false, true, true]);
    expect(
      result.quest!.stations.map((station) => [
        station.name,
        station.correct,
        station.total,
        station.passed,
      ])
    ).toEqual([
      ['语文', 1, 2, false],
      ['数学', 1, 1, true],
      ['英语', 1, 1, true],
    ]);
    expect(result.quest!.cleared).toBe(2);
  });

  it('分数只由答案决定：全对分数高于错一题，且与客户端上报无关', async () => {
    const allRight = await submitPractice(CHILD, [0, 0, 0, 0]);
    await seed();
    const oneWrong = await submitPractice(CHILD, [0, 1, 0, 0]);
    expect(allRight.quest!.score).toBeGreaterThan(oneWrong.quest!.score);
    expect(allRight.quest!.maxStreak).toBe(4);
    expect(oneWrong.quest!.maxStreak).toBe(2);
  });
});
