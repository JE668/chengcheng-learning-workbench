import { describe, expect, it } from 'vitest';
import type { Subject } from '@/lib/types';
import {
  DAILY_STAGES,
  RUN_CLEAR_BONUS,
  STAGE_COURAGE,
  STAGE_PERFECT_BONUS,
  STAGE_SIZE,
  buildStages,
  runCleared,
  stageCleared,
  stageQuestionCount,
  starsFor,
} from './daily-stage';

const fake = (subjects: Subject[]) => subjects.map((subject) => ({ subject }));
const six = fake([
  '语文',
  '语文',
  '语文',
  '语文',
  '语文',
  '语文',
  '数学',
  '数学',
  '数学',
  '数学',
  '数学',
  '数学',
  '英语',
  '英语',
  '英语',
  '语文',
  '数学',
  '英语',
]);

describe('萌可闯关关卡规则', () => {
  it('6 关 × 3 题时按 DAILY_STAGES 切分，主题与学科一一对应', () => {
    const stages = buildStages(six);
    expect(stages).toHaveLength(DAILY_STAGES.length);
    expect(stages.map((s) => s.key)).toEqual(DAILY_STAGES.map((s) => s.key));
    expect(stages.map((s) => s.name)).toEqual(DAILY_STAGES.map((s) => s.name));
    expect(stages.every((s) => s.indexes.length === STAGE_SIZE)).toBe(true);
    expect(stages.every((s) => !s.legacy)).toBe(true);
    // 每关的题确实属于该关的学科（Boss 关除外：它是混合关）
    stages.slice(0, 5).forEach((s) => {
      for (const i of s.indexes) expect(six[i].subject).toBe(s.subject);
    });
    expect(stageQuestionCount(stages)).toBe(six.length);
    const flat = stages.flatMap((s) => s.indexes).sort((a, b) => a - b);
    expect(flat).toEqual(six.map((_, i) => i));
  });

  it('旧存档（25 题平铺）按学科回退成关卡，不丢题也不重复', () => {
    const legacy = fake([
      ...Array<Subject>(10).fill('语文'),
      ...Array<Subject>(10).fill('数学'),
      ...Array<Subject>(5).fill('英语'),
    ]);
    const stages = buildStages(legacy);
    expect(stages.every((s) => s.legacy)).toBe(true);
    // 语文 10 → 4 关(3+3+3+1)，数学 10 → 4 关，英语 5 → 2 关
    expect(stages).toHaveLength(10);
    expect(stages[0].name).toBe('语文第1关');
    expect(stageQuestionCount(stages)).toBe(25);
    const flat = stages.flatMap((s) => s.indexes).sort((a, b) => a - b);
    expect(flat).toEqual(legacy.map((_, i) => i));
  });

  it('星级：全对 3 星、对 2 题 2 星、通关保底 1 星', () => {
    expect(starsFor(3, 3)).toBe(3);
    expect(starsFor(2, 3)).toBe(2);
    expect(starsFor(1, 3)).toBe(1);
    expect(starsFor(0, 3)).toBe(1);
    expect(starsFor(2, 2)).toBe(3);
    expect(starsFor(1, 2)).toBe(2);
    expect(starsFor(3, 0)).toBe(1);
  });

  it('过关门槛：3 题允许错 1 题，2 题必须全对，0 题不算过', () => {
    expect(stageCleared(3, 3)).toBe(true);
    expect(stageCleared(2, 3)).toBe(true);
    expect(stageCleared(1, 3)).toBe(false);
    expect(stageCleared(2, 2)).toBe(true);
    expect(stageCleared(1, 2)).toBe(true);
    expect(stageCleared(0, 3)).toBe(false);
    expect(stageCleared(0, 0)).toBe(false);
  });

  it('整局判定：必须每关都过，空关卡表不算通关', () => {
    expect(runCleared([true, true, true])).toBe(true);
    expect(runCleared([true, false, true])).toBe(false);
    expect(runCleared([])).toBe(false);
  });

  it('常量口径固定：每关 3 题 / 3 点勇气 / 奖励分不自相矛盾', () => {
    expect(STAGE_SIZE).toBe(3);
    expect(STAGE_COURAGE).toBe(3);
    expect(STAGE_PERFECT_BONUS).toBeGreaterThan(0);
    expect(RUN_CLEAR_BONUS).toBeGreaterThan(STAGE_PERFECT_BONUS);
    expect(new Set(DAILY_STAGES.map((s) => s.key)).size).toBe(DAILY_STAGES.length);
    expect(DAILY_STAGES.every((s) => ['语文', '数学', '英语'].includes(s.subject))).toBe(true);
  });
});
