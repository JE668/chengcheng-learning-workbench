// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { PAPERS } from './data';
import { emptyProgress, mergeRun, type PqProgress, type RunMode, type RunRecord } from './storage';
import { GATE_META, QUEST_GATES, buildQuest, gateBest, questStars } from './quest';

function mkRun(paperId: string, mode: RunMode, score: number, stars: 0 | 1 | 2 | 3): RunRecord {
  return { date: '2026-12-19', paperId, mode, score, stars, correct: 4, total: 4 };
}

function withRuns(...runs: RunRecord[]): PqProgress {
  let p = emptyProgress();
  for (const r of runs) p = mergeRun(p, r);
  return p;
}

/** 把前 n 关的三扇门都各记一次一星。 */
function clearFirst(papers: readonly string[], n: number): PqProgress {
  let p = emptyProgress();
  for (const paperId of papers.slice(0, n)) {
    for (const gate of QUEST_GATES) {
      p = mergeRun(p, mkRun(paperId, gate === 'boss' ? 'boss' : gate, 20, 1));
    }
  }
  return p;
}

describe('拼音闯关地图（纯函数）', () => {
  it('空台账只有第一关开着，推荐动作是第一关的听辨', () => {
    const board = buildQuest(emptyProgress());
    expect(board.levels).toHaveLength(PAPERS.length);
    expect(board.levels[0].unlocked).toBe(true);
    expect(board.levels.slice(1).every((l) => !l.unlocked)).toBe(true);
    expect(board.levels.every((l) => l.stars === 0 && !l.cleared)).toBe(true);
    expect(board.stars).toBe(0);
    expect(board.maxStars).toBe(PAPERS.length * QUEST_GATES.length * 3);
    expect(board.nextGate).toEqual({
      levelIndex: 0,
      no: 1,
      paperId: PAPERS[0].id,
      gate: 'ear',
    });
    expect(board.finished).toBe(false);
  });

  it('擂台要先把听辨和拼词各拿一星才开门', () => {
    const paperId = PAPERS[0].id;
    const onlyEar = buildQuest(withRuns(mkRun(paperId, 'ear', 30, 2)));
    expect(onlyEar.levels[0].gates.find((g) => g.gate === 'boss')?.unlocked).toBe(false);
    expect(onlyEar.levels[0].gates.find((g) => g.gate === 'boss')?.lockReason).toContain('拼词');
    expect(onlyEar.nextGate?.gate).toBe('spell');

    const both = buildQuest(withRuns(mkRun(paperId, 'ear', 30, 2), mkRun(paperId, 'spell', 20, 1)));
    expect(both.levels[0].gates.find((g) => g.gate === 'boss')?.unlocked).toBe(true);
    expect(both.nextGate?.gate).toBe('boss');
  });

  it('三扇门各一星才算过关，过关后才开下一关', () => {
    const paperId = PAPERS[0].id;
    const beforeBoss = buildQuest(
      withRuns(mkRun(paperId, 'ear', 30, 2), mkRun(paperId, 'spell', 25, 2))
    );
    expect(beforeBoss.levels[0].cleared).toBe(false);
    expect(beforeBoss.levels[1].unlocked).toBe(false);

    const afterBoss = buildQuest(
      withRuns(
        mkRun(paperId, 'ear', 30, 2),
        mkRun(paperId, 'spell', 25, 2),
        mkRun(paperId, 'boss', 40, 1)
      )
    );
    expect(afterBoss.levels[0].cleared).toBe(true);
    expect(afterBoss.levels[0].stars).toBe(5);
    expect(afterBoss.levels[1].unlocked).toBe(true);
    expect(afterBoss.cleared).toBe(1);
    expect(afterBoss.nextGate).toMatchObject({ no: 2, gate: 'ear' });
  });

  it('星星取历史最好一次，分数取最高分，局数照数', () => {
    const paperId = PAPERS[0].id;
    const best = gateBest(
      withRuns(
        mkRun(paperId, 'ear', 12, 1),
        mkRun(paperId, 'ear', 38, 3),
        mkRun(paperId, 'ear', 20, 2)
      ),
      paperId,
      'ear'
    );
    expect(best).toEqual({ stars: 3, best: 38, plays: 3 });
  });

  it('整卷模拟也算擂台这一门', () => {
    const paperId = PAPERS[0].id;
    const board = buildQuest(
      withRuns(
        mkRun(paperId, 'ear', 30, 2),
        mkRun(paperId, 'spell', 30, 2),
        mkRun(paperId, 'mock', 88, 3)
      )
    );
    const boss = board.levels[0].gates.find((g) => g.gate === 'boss');
    expect(boss?.stars).toBe(3);
    expect(boss?.best).toBe(88);
    expect(board.levels[0].cleared).toBe(true);
  });

  it('别的卷的成绩不会串到这一关', () => {
    const board = buildQuest(withRuns(mkRun(PAPERS[1].id, 'ear', 40, 3)));
    expect(board.levels[0].stars).toBe(0);
    expect(board.levels[1].stars).toBe(3);
    expect(board.levels[1].cleared).toBe(false);
  });

  it('五关全过就毕业，推荐动作为空', () => {
    const board = buildQuest(
      clearFirst(
        PAPERS.map((p) => p.id),
        PAPERS.length
      )
    );
    expect(board.cleared).toBe(PAPERS.length);
    expect(board.finished).toBe(true);
    expect(board.nextGate).toBeNull();
    expect(questStars({ runs: [], mistakes: {} })).toBe(0);
  });

  it('每扇门都有中文标签与满分，门顺序固定为 听辨→拼词→擂台', () => {
    expect(QUEST_GATES).toEqual(['ear', 'spell', 'boss']);
    expect(GATE_META.ear.max).toBe(40);
    expect(GATE_META.spell.max).toBe(40);
    expect(GATE_META.boss.max).toBe(100);
  });
});
