// @vitest-environment node
/**
 * 故事正文按需加载（2026-12-16）：
 * 首屏只拿 storySummaries（元数据），正文 paragraphs/tip/quiz 走 /api/story/chapter。
 * 钉住：摘要不夹带正文；正文接口不回 quiz.answer；未知 / 缺参的正确报错。
 */
import { describe, it, expect, vi } from 'vitest';
import type { NextRequest } from 'next/server';

// 这两条读接口要求登录（契约测试会查未登录 401）
vi.mock('@/lib/auth', () => ({ getCurrentUser: vi.fn(async () => ({ id: 1, role: 'child' })) }));
import { storyChapters, storySummaries } from '@/lib/story';
import { GET as chapterGET } from '@/app/api/story/chapter/route';
import { GET as chaptersGET } from '@/app/api/story/chapters/route';

function get(url: string): NextRequest {
  return new Request('http://l' + url) as unknown as NextRequest;
}

describe('故事章节正文按需加载', () => {
  it('storySummaries 与 storyChapters 一一对应，且不夹带正文三件套', () => {
    expect(storySummaries.length).toBe(storyChapters.length);
    expect(storySummaries.map((s) => s.id)).toEqual(storyChapters.map((c) => c.id));
    for (const s of storySummaries) {
      expect('paragraphs' in s).toBe(false);
      expect('tip' in s).toBe(false);
      expect('quiz' in s).toBe(false);
      expect(s.title).toBeTruthy();
      expect(s.mokoName).toBeTruthy();
    }
    // 锁定信息（module）与图鉴映射（mokoKey）必须仍在摘要里：列表页要用来判锁、找萌可
    expect(storySummaries.some((s) => s.module)).toBe(true);
    expect(storySummaries.some((s) => s.mokoKey)).toBe(true);
  });

  it('章节正文接口回段落到 tip 到 quiz，但不回 answer', async () => {
    const withQuiz = storyChapters.find((c) => c.quiz);
    expect(withQuiz).toBeTruthy();
    const res = await chapterGET(
      get('/api/story/chapter?chapterId=' + encodeURIComponent(withQuiz!.id))
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.chapterId).toBe(withQuiz!.id);
    expect(body.paragraphs).toEqual(withQuiz!.paragraphs);
    expect(body.tip).toBe(withQuiz!.tip ?? null);
    expect(body.quiz.q).toBe(withQuiz!.quiz!.q);
    expect(body.quiz.options).toEqual(withQuiz!.quiz!.options);
    expect('answer' in body.quiz).toBe(false);
  });

  it('缺 chapterId → 400，未知章节 → 404', async () => {
    expect((await chapterGET(get('/api/story/chapter'))).status).toBe(400);
    expect((await chapterGET(get('/api/story/chapter?chapterId=no-such-chapter'))).status).toBe(
      404
    );
  });

  it('章节列表接口只给元数据，不含正文', async () => {
    const res = await chaptersGET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { chapters: Record<string, unknown>[] };
    expect(body.chapters.length).toBe(storyChapters.length);
    expect(body.chapters.some((c) => 'paragraphs' in c || 'quiz' in c)).toBe(false);
  });
});
