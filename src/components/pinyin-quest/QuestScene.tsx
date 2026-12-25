'use client';

import type { ReactNode } from 'react';

/**
 * 拼音闯关的舞台外壳：和第 34–38 个游戏用同一套视觉语言。
 *
 * 之前这个板块是浅色 ClayCard（圆角粉/青卡片 + 白底），和第 34 个游戏之后的
 * 深色场景（夜景电路、草原晨光、夜空时间轴）放在一起像两个 App。
 * 现在统一成：深色径向渐变舞台 + 奶油色提示卡 + 立体奶油色字卡 + 紫色主按钮。
 */
export type QuestTone = 'violet' | 'amber' | 'rose' | 'mint';

/** 每种舞台的三种渐变色：亮部 / 中间 / 底色。 */
const TONES: Record<QuestTone, [string, string, string]> = {
  violet: ['#5b3ea8', '#2a1a52', '#0f0a24'],
  amber: ['#8a4a17', '#5a2c0d', '#2a1508'],
  rose: ['#8a2f52', '#451a2c', '#1a0a12'],
  mint: ['#2f7a6a', '#1a4a42', '#07181a'],
};

/** 立体奶油色字卡：和 word-bake / sentence-train 的字母卡同一套。 */
export const QUEST_TILE =
  'rounded-xl bg-gradient-to-b from-[#fff6d8] to-[#f0cf8a] text-[#3a2408] shadow-[0_3px_0_#8a5a2d] transition active:translate-y-[2px] active:shadow-none';
/** 已选中 */
export const QUEST_TILE_ACTIVE =
  'rounded-xl bg-gradient-to-b from-[#ffe9a8] to-[#efb04a] text-[#3a2408] ring-2 ring-[#f6e0b8] shadow-[0_3px_0_#8a5a2d]';
/** 答对 */
export const QUEST_TILE_RIGHT =
  'rounded-xl bg-gradient-to-b from-[#c9f5d8] to-[#7fd6a2] text-[#0b3a22] ring-2 ring-emerald-200 shadow-[0_3px_0_#2a7a4a]';
/** 答错（抖动） */
export const QUEST_TILE_WRONG =
  'rounded-xl bg-gradient-to-b from-[#ffd9d9] to-[#f0a0a0] text-[#7a2c2c] ring-2 ring-rose-200 animate-[mokoShake_0.4s_ease-in-out]';
/** 用掉了 / 锁住了 */
export const QUEST_TILE_DEAD = 'rounded-xl bg-white/10 text-white/30 shadow-none';
/** 主按钮 */
export const QUEST_BTN =
  'rounded-xl bg-gradient-to-b from-violet-400 to-violet-600 text-sm font-black text-white shadow-[0_3px_0_#4c1d95] transition active:translate-y-[2px] active:shadow-none disabled:opacity-40';
/** 次按钮 */
export const QUEST_BTN_GHOST =
  'rounded-xl bg-white/12 text-sm font-black text-white/85 ring-1 ring-white/20 transition active:scale-95 disabled:opacity-40';

export function starText(stars: number): string {
  const n = Math.max(0, Math.min(3, Math.trunc(stars)));
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

/** 深色舞台：渐变底 + 一层稀疏星点，所有内容都放在它里面。 */
export function QuestScene({
  children,
  tone = 'violet',
  testid = 'quest-scene',
}: {
  children: ReactNode;
  tone?: QuestTone;
  testid?: string;
}) {
  const [a, b, c] = TONES[tone];
  return (
    <div
      data-testid={testid}
      className="relative flex min-h-[calc(100dvh-11rem)] select-none flex-col overflow-hidden rounded-[1.6rem] text-violet-50 md:min-h-[calc(100dvh-7rem)]"
      style={{
        background:
          'radial-gradient(circle at 32% -12%, ' + a + ' 0%, ' + b + ' 42%, ' + c + ' 100%)',
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 12% 18%, #ffffff88 0 1.5px, transparent 2px), radial-gradient(circle at 78% 46%, #ffffff66 0 1.5px, transparent 2px), radial-gradient(circle at 42% 82%, #ffffff44 0 1px, transparent 1.5px)',
          backgroundSize: '150px 150px, 200px 200px, 120px 120px',
        }}
      />
      <div className="relative flex flex-1 flex-col p-3 pb-[calc(1rem_+_env(safe-area-inset-bottom))] sm:p-4">
        {children}
      </div>
    </div>
  );
}

/** 关卡顶栏：返回 + 标题 + 右侧进度。 */
export function QuestBar({
  onBack,
  backLabel = '← 返回',
  title,
  right,
}: {
  onBack: () => void;
  backLabel?: string;
  title: string;
  right?: string;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={onBack}
        className="shrink-0 rounded-xl bg-white/10 px-2.5 py-1.5 text-xs font-black text-white/80 ring-1 ring-white/15 active:scale-95"
      >
        {backLabel}
      </button>
      <h2 className="min-w-0 truncate text-sm font-black md:text-base">{title}</h2>
      {right ? (
        <span className="shrink-0 rounded-xl bg-black/25 px-2 py-1 text-xs font-black tabular-nums text-white/70">
          {right}
        </span>
      ) : (
        <span className="w-8" />
      )}
    </div>
  );
}

/** 奶油色面板：题目区、复盘区都用它，和深色舞台形成对比。 */
export function QuestPanel({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={
        'rounded-2xl bg-[#fff4dc] text-[#2a1a3a] shadow-[0_4px_0_rgba(0,0,0,0.35)] ' + className
      }
    >
      {children}
    </div>
  );
}

export default QuestScene;
