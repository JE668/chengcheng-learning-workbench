import { describe, expect, it } from 'vitest';
import {
  QUEST_BATTERY_MAX,
  QUEST_BASE_SCORE,
  QUEST_STREAK_BONUS,
  judgeQuestAnswer,
  questPassed,
  questStations,
  replayQuest,
  stationOfSubject,
  type QuestItem,
} from './daily-quest';

const ITEMS: QuestItem[] = [
  { answer: 0, subject: '语文' },
  { answer: 1, subject: '语文' },
  { answer: 2, subject: '数学' },
  { answer: 0, subject: '数学' },
  { answer: 1, subject: '英语' },
];

describe('萌可闯关规则层', () => {
  it('按学科切成三站，错题重练不计入、没有题的站不出现', () => {
    const stations = questStations(ITEMS);
    expect(stations.map((s) => s.key)).toEqual(['chinese', 'math', 'english']);
    expect(stations.map((s) => s.total)).toEqual([2, 2, 1]);
    expect(stations[0].indexes).toEqual([0, 1]);

    const withMistake = questStations([...ITEMS, { answer: 0, subject: '语文', graded: false }]);
    expect(withMistake[0].total).toBe(2);

    const onlyMath = questStations([{ answer: 0, subject: '数学' }]);
    expect(onlyMath.map((s) => s.key)).toEqual(['math']);
    expect(stationOfSubject('错题')).toBe('chinese');
  });

  it('全对 5 题：分数 10+15+20+25+30，电量按 0.5/1 回补', () => {
    const replay = replayQuest([0, 1, 2, 0, 1], ITEMS);
    expect(replay.score).toBe(100);
    expect(replay.correct).toBe(5);
    expect(replay.total).toBe(5);
    expect(replay.maxStreak).toBe(5);
    expect(replay.battery).toBe(9);
    expect(replay.steps.map((s) => s.battery)).toEqual([9.5, 9, 9, 9, 9]);
    expect(replay.stations.every((s) => s.passed)).toBe(true);
    expect(replay.cleared).toBe(3);
  });

  it('答错清连击、不加分、只耗一格电', () => {
    const replay = replayQuest([1, 1, 2, 0, 1], ITEMS);
    expect(replay.steps[0]).toMatchObject({ ok: false, streak: 0, delta: 0, battery: 9 });
    // 第二题重新从 streak 1 起算：只有基础分
    expect(replay.steps[1]).toMatchObject({ ok: true, streak: 1, delta: QUEST_BASE_SCORE });
    expect(replay.score).toBe(QUEST_BASE_SCORE * 4 + QUEST_STREAK_BONUS * 6);
    expect(replay.correct).toBe(4);
  });

  it('未作答的题跳过：不计分、不耗电、不进 steps', () => {
    const replay = replayQuest([-1, 1, 2, -1, 1], ITEMS);
    expect(replay.steps.map((s) => s.index)).toEqual([1, 2, 4]);
    // 三题都答对：前两次回 0.5、第三次起连击 ≥3 回 1 → 10 - 3 + 2 = 9
    expect(replay.battery).toBe(9);
    expect(replay.total).toBe(5);
    expect(replay.correct).toBe(3);
  });

  it('通过门槛：80% 向上取整（5 题对 4 过、对 3 不过；2 题对 2 过）', () => {
    expect(questPassed(4, 5)).toBe(true);
    expect(questPassed(3, 5)).toBe(false);
    expect(questPassed(2, 2)).toBe(true);
    expect(questPassed(0, 0)).toBe(false);

    const fiveMath: QuestItem[] = Array.from({ length: 5 }, () => ({ answer: 0, subject: '数学' }));
    const replay = replayQuest([0, 0, 0, 0, 1], fiveMath);
    expect(replay.stations[0]).toMatchObject({ total: 5, correct: 4, passed: true });
  });

  it('页面即时账与整局重放同源：逐题累加 === replayQuest', () => {
    const answers = [0, 0, 2, 0, 0];
    let streak = 0;
    let score = 0;
    let battery = QUEST_BATTERY_MAX;
    answers.forEach((answer, index) => {
      const ok = answer === ITEMS[index].answer;
      const judged = judgeQuestAnswer(ok, streak);
      streak = judged.streak;
      score += judged.delta;
      battery = Math.max(0, Math.min(QUEST_BATTERY_MAX, battery - 1 + judged.regen));
    });
    const replay = replayQuest(answers, ITEMS);
    expect(score).toBe(replay.score);
    expect(streak).toBe(replay.streak);
    expect(battery).toBe(replay.battery);
  });
});
