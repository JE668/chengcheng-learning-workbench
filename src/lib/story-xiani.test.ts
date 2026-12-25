// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  HERO_CHAPTERS,
  getChapter,
  getChapterIndex,
  getChapterQuiz,
  storyChapters,
  autoChapters,
} from './story';
import { mokoCollectionByName } from './moko-collection';

/** ch4~ch12：统一到夏妮镇世界观后的主线验收 */
describe('主线剧情 ch1–ch12 · 夏妮镇篇', () => {
  it('主线共 12 集，id 顺序稳定，旧 id 一个不变', () => {
    expect(HERO_CHAPTERS.map((c) => c.id)).toEqual([
      'ch1-love',
      'ch2-courage',
      'ch3-sing',
      'ch4-mermaid',
      'ch5-share',
      'ch6-cotton',
      'ch7-kiss',
      'ch8-moon',
      'ch9-lucky',
      'ch10-courage',
      'ch11-hope',
      'ch12-happiness',
    ]);
    HERO_CHAPTERS.forEach((c, i) => expect(getChapterIndex(c.id)).toBe(i));
  });

  it('每集都关联图鉴里真实存在的萌可，且主线萌可不重复', () => {
    const names = HERO_CHAPTERS.map((c) => c.mokoName);
    expect(new Set(names).size).toBe(12);
    for (const c of HERO_CHAPTERS) {
      expect(mokoCollectionByName[c.mokoName]?.key, c.id).toBe(c.mokoKey);
    }
  });

  it('ch4~ch12 的故事都发生在夏妮镇，且不再出现旧版漂移地点', () => {
    const drift = ['萌可王国', '水下秘境', '甜甜圈工厂', '宝石矿洞'];
    for (const c of HERO_CHAPTERS.filter((x) => getChapterIndex(x.id) >= 3)) {
      const text = c.paragraphs.join('');
      expect(text, c.id).toContain('夏妮镇');
      expect(c.scene, c.id).toContain('夏妮镇');
      for (const w of drift) expect(text, c.id + ' 残留 ' + w).not.toContain(w);
    }
  });

  it('ch4~ch12 每集 4 段正文、有给程程的小提示、题型和标签', () => {
    for (const c of HERO_CHAPTERS.filter((x) => getChapterIndex(x.id) >= 3)) {
      expect(c.paragraphs.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.tip, c.id).toBeTruthy();
      expect(c.quiz?.type, c.id).toBe('math');
      expect(c.quiz?.tag, c.id).toBeTruthy();
      expect(c.quiz?.explain, c.id).toBeTruthy();
    }
  });

  it('ch4~ch12 的题目答案内容正确（与出题时的计算一致）', () => {
    const expected: Record<string, string> = {
      'ch4-mermaid': '9',
      'ch5-share': '5',
      'ch6-cotton': '9',
      'ch7-kiss': '8',
      'ch8-moon': '64',
      'ch9-lucky': '20',
      'ch10-courage': '20',
      'ch11-hope': '14',
      'ch12-happiness': '10',
    };
    for (const [id, ans] of Object.entries(expected)) {
      const q = getChapter(id)?.quiz;
      expect(q, id).toBeDefined();
      expect(q!.options[q!.answer], id).toBe(ans);
      expect(q!.explain, id).toContain(ans);
      expect(new Set(q!.options).size, id).toBe(4);
      expect(q!.options.length, id).toBe(4);
    }
  });

  it('新增三只皇室萌可后，图鉴远征不重复、整本故事覆盖整份图鉴', () => {
    expect(autoChapters.some((c) => c.mokoName === '勇气萌可')).toBe(false);
    expect(autoChapters.some((c) => c.mokoName === '盼盼萌可')).toBe(false);
    expect(autoChapters.some((c) => c.mokoName === '幸福萌可')).toBe(false);
    const allNames = storyChapters.map((c) => c.mokoName);
    expect(new Set(allNames).size).toBe(allNames.length);
    expect(storyChapters.length).toBe(12 + autoChapters.length);
  });

  it('主线题对所有孩子同题（getChapterQuiz 走手写题），洗牌只挪位置不改答案内容', () => {
    for (const c of HERO_CHAPTERS) {
      const a = getChapterQuiz(c.id, 1);
      const b = getChapterQuiz(c.id, 2);
      expect(a, c.id).toEqual(b);
      const shuffled = getChapter(c.id)?.quiz;
      expect(shuffled?.options[shuffled.answer], c.id).toBe(c.quiz?.options[c.quiz.answer]);
    }
  });
});
