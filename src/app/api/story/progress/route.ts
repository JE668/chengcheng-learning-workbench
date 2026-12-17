import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { storyChapters } from '@/lib/story';
import {
  getCapturedChapterIds,
  getReadChapterIds,
  getQuizPassedChapterIds,
  getCaptureTicketBalance,
} from '@/lib/repo/story';
import { serverLog } from '@/lib/server-log';

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  try {
    // 已捕捉的章节
    const captured = await getCapturedChapterIds(user.id);
    // 已读完故事的章节（捕捉前必须先读）
    const read = await getReadChapterIds(user.id);
    // 已答对小问题的章节（读完故事还要答对，才能捕捉萌可）
    const quiz = await getQuizPassedChapterIds(user.id);
    // 当前可解锁的章节 = 第一集，或上一集已捕捉的下一集
    let nextIndex = 0;
    while (nextIndex < storyChapters.length && captured.includes(storyChapters[nextIndex].id)) {
      nextIndex++;
    }
    // 捕捉券余额（剧情解锁下一集需消耗）
    const tickets = await getCaptureTicketBalance(user.id);
    return NextResponse.json({
      captured,
      read,
      quiz,
      nextIndex,
      total: storyChapters.length,
      allDone: nextIndex >= storyChapters.length,
      tickets,
    });
  } catch (e) {
    serverLog.error('api.story.progress_failed', { route: '/api/story/progress', err: e });
    return NextResponse.json({ error: '数据库读取失败，请稍后重试' }, { status: 500 });
  }
}
