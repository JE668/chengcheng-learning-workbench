import { NextRequest, NextResponse } from 'next/server';
import { safeJson } from '@/lib/safe-json';
import { getCurrentUser } from '@/lib/auth';
import { getChapter } from '@/lib/story';
import { createStoryRead } from '@/lib/repo/story';

/** 标记某一集剧情已读完（捕捉萌可前必须先读完故事） */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: '无权限' }, { status: 403 });

  const { chapterId } = await safeJson<{ chapterId: string }>(req, {});
  const chapter = getChapter(chapterId);
  if (!chapter) return NextResponse.json({ error: '章节不存在' }, { status: 404 });

  await createStoryRead(user.id, chapterId);

  return NextResponse.json({ ok: true, chapterId });
}
