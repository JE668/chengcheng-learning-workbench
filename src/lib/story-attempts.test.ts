import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, beforeEach } from 'vitest';
import {
  STORY_TRY_KEY,
  STORY_TRY_LIMIT,
  bumpStoryWrong,
  clearStoryWrong,
  readStoryWrong,
} from './story-attempts';

beforeEach(() => {
  localStorage.clear();
});

describe('故事小问题的错题次数', () => {
  it('答错一次加一次，写在本机，刷新也读得回来', () => {
    expect(readStoryWrong('c1')).toBe(0);
    expect(bumpStoryWrong('c1')).toBe(1);
    expect(bumpStoryWrong('c1')).toBe(2);
    // 模拟刷新：直接读 localStorage 里的表
    const raw = JSON.parse(localStorage.getItem(STORY_TRY_KEY) || '{}');
    expect(raw.c1).toBe(2);
    expect(readStoryWrong('c1')).toBe(2);
  });

  it('按章节分开记，清掉一章不影响别的', () => {
    bumpStoryWrong('c1');
    bumpStoryWrong('c2');
    bumpStoryWrong('c2');
    clearStoryWrong('c1');
    expect(readStoryWrong('c1')).toBe(0);
    expect(readStoryWrong('c2')).toBe(2);
    // 清一个没记过的章节不报错、也不写坏数据
    clearStoryWrong('c3');
    expect(readStoryWrong('c2')).toBe(2);
  });

  it('空章节号不落账', () => {
    expect(bumpStoryWrong('')).toBe(0);
    expect(localStorage.getItem(STORY_TRY_KEY)).toBeNull();
  });

  it('坏数据一律当成没答错过', () => {
    localStorage.setItem(STORY_TRY_KEY, 'not json');
    expect(readStoryWrong('c1')).toBe(0);
    localStorage.setItem(STORY_TRY_KEY, '"str"');
    expect(readStoryWrong('c1')).toBe(0);
    localStorage.setItem(STORY_TRY_KEY, JSON.stringify({ c1: 'x', c2: -3, c3: 0, c4: 2.7 }));
    expect(readStoryWrong('c1')).toBe(0);
    expect(readStoryWrong('c2')).toBe(0);
    expect(readStoryWrong('c3')).toBe(0);
    expect(readStoryWrong('c4')).toBe(2);
  });

  it('记满上限后丢最旧的一章，新的那章还在', () => {
    for (let i = 0; i < STORY_TRY_LIMIT + 3; i += 1) bumpStoryWrong('ch' + i);
    const all = JSON.parse(localStorage.getItem(STORY_TRY_KEY) || '{}');
    expect(Object.keys(all)).toHaveLength(STORY_TRY_LIMIT);
    expect(all.ch0).toBeUndefined();
    expect(all['ch' + (STORY_TRY_LIMIT + 2)]).toBe(1);
  });

  it('StoryClient 真的接上了：答错落盘、捕捉前读出来再清掉、答对记一条周报流水', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/(child)/story/StoryClient.tsx'), 'utf8');
    expect(src).toContain("from '@/lib/story-attempts'");
    expect(src).toContain('wrongRef.current[c.id] = bumpStoryWrong(c.id);');
    expect(src).toContain('readStoryWrong(chapterId)');
    expect(src).toContain('clearStoryWrong(chapterId);');
    expect(src).toContain("recordRunLog('story-capture', 1, attempts, 10);");
  });
});
