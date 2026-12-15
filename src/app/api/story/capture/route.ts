import { NextResponse } from 'next/server';
import {
  hasReadStory,
  hasAnsweredStoryQuiz,
  hasCapturedChapter,
  createStoryProgress,
  ensureCaptureTicketRow,
  consumeCaptureTicket,
  upsertOwnedMoko,
  createCaptureCompletion,
  runStoryCaptureTransaction,
} from '@/lib/repo/story';
import { safeJson } from '@/lib/safe-json';
import { getCurrentUser } from '@/lib/auth';
import { logGrowthEvent } from '@/lib/castle';
import { POINTS_PER_CAPTURE } from '@/lib/economy';
import { storyChapters, getChapter, getChapterIndex, resolveChapterMokoKey } from '@/lib/story';

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: 'unauthorized' }, { status: 403 });

  const { chapterId } = await safeJson<{ chapterId: string }>(req, {});
  const chapter = getChapter(chapterId);
  if (!chapter) return NextResponse.json({ error: 'chapter not found' }, { status: 404 });

  const idx = getChapterIndex(chapterId);

  // Pre-checks (read-only, can be concurrent)
  // ⚠️ TOCTOU 已知：并发请求可能同时通过 pre-check，但 pokedex 的
  // UNIQUE(child_id, moko_key) 约束保证第二个 INSERT 失败（ON CONFLICT UPDATE），
  // 不会双插。pre-check 仅做快速拒绝，不依赖锁保护。
  // Must read story first
  if (!(await hasReadStory(user.id, chapterId))) {
    return NextResponse.json(
      {
        ok: false,
        code: 'not_read',
        error: 'Please read the story first before capturing!',
      },
      { status: 409 }
    );
  }

  // Must answer quiz
  if (!(await hasAnsweredStoryQuiz(user.id, chapterId))) {
    return NextResponse.json(
      {
        ok: false,
        code: 'not_quiz',
        error: 'Please answer the quiz first!',
      },
      { status: 409 }
    );
  }

  // Sequential unlock check
  if (idx > 0) {
    if (!(await hasCapturedChapter(user.id, storyChapters[idx - 1].id))) {
      return NextResponse.json(
        { ok: false, error: 'Please capture previous chapter first' },
        { status: 409 }
      );
    }
  }

  const mokoKey = chapter.mokoKey ?? resolveChapterMokoKey(chapter.mokoName);
  if (!mokoKey) return NextResponse.json({ error: 'moko data missing' }, { status: 500 });

  // Atomic idempotent capture：事务边界由 repo/story.runStoryCaptureTransaction 持有
  // （单连接同步驱动下用手写事务 + 互斥锁串行化；sqlite3 驱动的 transaction() 会新开连接，勿用）。
  return runStoryCaptureTransaction<NextResponse>(async () => {
    // 1) Record progress (unique constraint child_id + chapter_id)
    const isNewCapture = (await createStoryProgress(user.id, chapterId)) > 0;
    if (!isNewCapture) {
      return {
        commit: true,
        value: NextResponse.json(
          { ok: false, code: 'already', error: 'Already captured!' },
          { status: 409 }
        ),
      };
    }

    // 2) Consume capture ticket for chapters after first
    if (idx > 0) {
      await ensureCaptureTicketRow(user.id);
      if ((await consumeCaptureTicket(user.id)) === 0) {
        return {
          commit: false,
          value: NextResponse.json(
            {
              ok: false,
              code: 'no_ticket',
              error: 'Need capture ticket! Do practice to earn tickets.',
            },
            { status: 409 }
          ),
        };
      }
    }

    // 3) Moko moves into castle
    await upsertOwnedMoko(user.id, mokoKey);

    // 4) Growth log（事务内，失败整体回滚）
    await logGrowthEvent(
      user.id,
      'story_capture',
      chapter.emoji,
      `Captured ${chapter.mokoName}!`,
      `Followed story "${chapter.title}" to bring ${chapter.mokoName} home.`
    );

    // 5) Capture points (only for new captures)
    await createCaptureCompletion(user.id, POINTS_PER_CAPTURE, `story:${chapterId}`);

    return {
      commit: true,
      value: NextResponse.json({ ok: true, mokoName: chapter.mokoName, chapterId }),
    };
  });
}
