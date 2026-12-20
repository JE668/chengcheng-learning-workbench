import { NextRequest, NextResponse } from 'next/server';
import { getChapter } from '@/lib/story';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * GET ?chapterId=：按需取章节正文（段落 / 提示 / 小问题）。
 * 故事页首屏只拿元数据，展开或朗读时再来这里取正文——整本书不进客户端 JS 包。
 * 只回展示所需字段，不回 quiz.answer（答案只在 POST /api/story/quiz 校验路径里）。
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });
  const chapterId = new URL(req.url).searchParams.get('chapterId');
  if (!chapterId) return NextResponse.json({ error: '缺少 chapterId' }, { status: 400 });
  const chapter = getChapter(chapterId);
  if (!chapter) return NextResponse.json({ error: '章节不存在' }, { status: 404 });
  return NextResponse.json({
    chapterId: chapter.id,
    paragraphs: chapter.paragraphs,
    tip: chapter.tip ?? null,
    quiz: chapter.quiz
      ? {
          q: chapter.quiz.q,
          options: chapter.quiz.options,
          type: chapter.quiz.type ?? null,
          explain: chapter.quiz.explain ?? null,
          tag: chapter.quiz.tag ?? null,
        }
      : null,
  });
}
