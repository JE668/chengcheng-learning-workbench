import { NextResponse } from 'next/server';
import { storySummaries } from '@/lib/story';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * GET：全部章节的元数据（不含正文）。
 * moko-house 这类客户端页用它拿章节列表，避免 import 整本 story.ts（22KB 正文）。
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });
  return NextResponse.json({ chapters: storySummaries });
}
