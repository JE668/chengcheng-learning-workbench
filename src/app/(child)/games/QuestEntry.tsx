'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMountEffect } from '@/lib/use-mount-effect';
import { QUEST_STAGE_COUNT, dayKey, loadQuestDone } from '@/lib/game-quest';

/**
 * 乐园首页的「今日三关」入口。
 * 首帧（SSR 与水合）只画标题和固定副文案；挂载后才读本地进度，
 * 免得服务端不知道孩子跑到第几关时出现水合不一致。
 */
export default function QuestEntry() {
  const [done, setDone] = useState<number | null>(null);

  useMountEffect(() => {
    const list = loadQuestDone(dayKey()).filter((i) => i >= 0 && i < QUEST_STAGE_COUNT);
    setDone(list.length);
  });

  const all = done !== null && done >= QUEST_STAGE_COUNT;
  const line =
    done === null || done === 0
      ? '三科各一关，跑完盖徽章'
      : all
        ? '今日三关跑完了 ✓'
        : '今日 ' + done + '/' + QUEST_STAGE_COUNT + ' · 接着跑';

  return (
    <Link
      href="/games/quest"
      data-testid="quest-entry"
      data-done={done === null ? undefined : String(done)}
      className="group relative flex min-h-[6.25rem] flex-col justify-between overflow-hidden rounded-[1.35rem] border-2 border-white/70 bg-gradient-to-br from-[#f7c4bd] to-[#ee9f9a] p-3.5 text-[#5b4032] shadow-[0_6px_0_rgba(190,140,100,0.35),0_12px_20px_-12px_rgba(120,80,50,0.5)] transition hover:-translate-y-0.5 hover:shadow-xl"
    >
      <span className="flex items-center justify-between gap-1">
        <span className="text-2xl" aria-hidden>
          🧭
        </span>
        {done !== null && (
          <span
            data-testid="quest-entry-progress"
            data-count={done}
            aria-label={'今日三关已跑完 ' + done + ' / ' + QUEST_STAGE_COUNT}
            className="flex items-center gap-1"
          >
            {Array.from({ length: QUEST_STAGE_COUNT }, (_, i) => (
              <span
                key={i}
                data-testid={'quest-entry-dot-' + i}
                data-done={i < done ? '1' : '0'}
                className={
                  'h-2 w-2 rounded-full ' +
                  (i < done ? 'bg-white' : 'bg-white/50 ring-1 ring-[#5b4032]/30')
                }
              />
            ))}
          </span>
        )}
      </span>
      <span className="mt-2 block">
        <span className="block text-base font-black leading-tight">今日三关</span>
        <span
          data-testid="quest-entry-line"
          className="mt-1 block text-[11px] font-bold leading-snug text-[#4f3a2c]"
        >
          {line}
        </span>
      </span>
    </Link>
  );
}
