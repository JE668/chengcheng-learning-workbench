import { randomBytes, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { safeJson } from '@/lib/safe-json';
import { games } from '@/lib/moko';
import { hasGameVerifier } from '@/lib/game-verify';
import { createGameRun } from '@/lib/repo/game-runs';

export const dynamic = 'force-dynamic';

/**
 * 只对「服务端有重放校验器」的游戏发种子：白名单 = moko.games × game-verify.
 * 客户端先前用 ?seed= 自选种子复现同一盘，现在种子由服务端发并落库，
 * 开局请求可以带上 URL 里的 seed（复现 / e2e），服务端校验它是合法 uint32 才采用。
 */
const RUNNABLE_LEVELS: Record<string, number> = Object.fromEntries(
  games.filter((g) => hasGameVerifier(g.id)).map((g) => [g.id, g.levels.length])
);

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child')
    return NextResponse.json({ error: '无权限' }, { status: 403 });
  const body = await safeJson<{ gameId?: unknown; level?: unknown; seed?: unknown }>(req, {});
  const gameId = typeof body.gameId === 'string' ? body.gameId : '';
  const maxLevel = RUNNABLE_LEVELS[gameId];
  if (!maxLevel) {
    return NextResponse.json({ error: '未知的游戏标识' }, { status: 400 });
  }
  const level = Number(body.level);
  if (!Number.isInteger(level) || level < 1 || level > maxLevel) {
    return NextResponse.json({ error: '无效的关卡' }, { status: 400 });
  }
  let seed: number;
  if (body.seed === undefined || body.seed === null) {
    seed = randomBytes(4).readUInt32BE(0);
  } else {
    const n = Number(body.seed);
    if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) {
      return NextResponse.json({ error: '无效的种子' }, { status: 400 });
    }
    seed = n >>> 0;
  }
  const runId = randomUUID();
  await createGameRun({ id: runId, childId: user.id, gameId, level, seed });
  return NextResponse.json({ ok: true, runId, gameId, level, seed });
}
