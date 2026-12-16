// @vitest-environment node
/**
 * RazVocab 只借一个标题，不该把整张 RAZ_BOOKS 表（11KB）拉进客户端包。
 * razBookTitle 必须与生成器写进 RAZ_BOOKS 的 title 同源同值。
 */
import { describe, it, expect } from 'vitest';
import { RAZ_BOOKS } from './raz-books';
import { razBookTitle } from './raz-book-title';
import { RAZ_VOCAB } from './raz-vocab';

describe('razBookTitle', () => {
  it('与 RAZ_BOOKS 的 title 完全一致', () => {
    expect(RAZ_BOOKS.length).toBeGreaterThan(0);
    for (const b of RAZ_BOOKS) expect(razBookTitle(b.id)).toBe(b.title);
  });

  it('词表引用的绘本 id 都能还原出非空标题（含仅词表出现、未生成绘本的 id）', () => {
    const ids = new Set(
      Object.values(RAZ_VOCAB)
        .flat()
        .map((w) => w.book)
    );
    const byId = new Map(RAZ_BOOKS.map((b) => [b.id, b.title]));
    expect(ids.size).toBeGreaterThan(0);
    for (const id of ids) {
      expect(razBookTitle(id)).not.toBe('');
      const title = byId.get(id);
      if (title) expect(razBookTitle(id)).toBe(title);
    }
  });
});
