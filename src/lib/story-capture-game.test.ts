import { describe, expect, it } from 'vitest';
import {
  CAPTURE_PAD_COUNT,
  CAPTURE_SEQ_LEN,
  STORY_CAPTURE_ID,
  capturePraise,
  captureSequence,
  captureStars,
  judgeCaptureTap,
} from './story-capture-game';

describe('星光收服仪式 · 规则', () => {
  it('同一个章节永远同一串星光，长度 3、取值 0..3、相邻不同', () => {
    for (let i = 0; i < 300; i++) {
      const id = 'chapter-' + i;
      const seq = captureSequence(id);
      expect(seq).toEqual(captureSequence(id));
      expect(seq).toHaveLength(CAPTURE_SEQ_LEN);
      for (const p of seq) {
        expect(Number.isInteger(p)).toBe(true);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThan(CAPTURE_PAD_COUNT);
      }
      expect(seq[0]).not.toBe(seq[1]);
      expect(seq[1]).not.toBe(seq[2]);
    }
  });

  it('不同章节会派生出不同的星光顺序（不是一串写死）', () => {
    const set = new Set<string>();
    for (let i = 0; i < 60; i++) set.add(captureSequence('ch-' + i).join(''));
    expect(set.size).toBeGreaterThan(20);
  });

  it('判点击：对到一半 ok，最后一颗 done，点错或越界 wrong', () => {
    const seq = [0, 2, 1];
    expect(judgeCaptureTap(seq, 0, 0)).toBe('ok');
    expect(judgeCaptureTap(seq, 1, 2)).toBe('ok');
    expect(judgeCaptureTap(seq, 2, 1)).toBe('done');
    expect(judgeCaptureTap(seq, 0, 1)).toBe('wrong');
    expect(judgeCaptureTap(seq, 1, 0)).toBe('wrong');
    expect(judgeCaptureTap(seq, 3, 1)).toBe('wrong');
    expect(judgeCaptureTap(seq, -1, 0)).toBe('wrong');
    expect(judgeCaptureTap(seq, 0.5, 0)).toBe('wrong');
  });

  it('星级：一次点亮 3★；试错 1~2 次 2★；更多次（或异常值）也至少 1★', () => {
    expect(captureStars(0)).toBe(3);
    expect(captureStars(1)).toBe(2);
    expect(captureStars(2)).toBe(2);
    expect(captureStars(3)).toBe(1);
    expect(captureStars(99)).toBe(1);
    expect(captureStars(-5)).toBe(3);
    expect(captureStars(Number.NaN)).toBe(3);
    expect(capturePraise(0)).toContain('一次点亮');
    expect(capturePraise(3)).toContain('你把它请出来啦');
  });

  it('错题回流的虚拟游戏 id 固定，成长册 weeklyTopTags 才会聚合到同一行', () => {
    expect(STORY_CAPTURE_ID).toBe('story-capture');
  });
});
