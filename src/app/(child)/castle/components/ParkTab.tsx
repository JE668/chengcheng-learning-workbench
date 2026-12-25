'use client';

import { FeltCard, type FeltTone } from '@/components/design-system';

interface ParkRide {
  emoji: string;
  name: string;
  gameId: string;
  desc: string;
  tone: FeltTone;
}

/** 萌可游乐园的游乐项目：每个项目通往一个已有的闯关游戏（gameId 必须是 moko.ts games 里的 id）。 */
export const PARK_RIDES: ParkRide[] = [
  {
    emoji: '🎡',
    name: '摩天轮',
    gameId: 'clock-shop',
    desc: '升到最高处，看清钟面上的时针和分针',
    tone: 'sky',
  },
  {
    emoji: '🎠',
    name: '旋转木马',
    gameId: 'math-challenge',
    desc: '木马转一圈，口算又快又准',
    tone: 'rose',
  },
  {
    emoji: '🎪',
    name: '识字马戏团',
    gameId: 'hanzi-signshop',
    desc: '用偏旁拼出形声字，把招牌挂满一条街',
    tone: 'peach',
  },
  {
    emoji: '🍿',
    name: '爆米花小铺',
    gameId: 'word-bake',
    desc: '听发音、拼单词，把单词烤得香喷喷',
    tone: 'sand',
  },
  {
    emoji: '🎭',
    name: '小剧场',
    gameId: 'courtroom-reaction',
    desc: '坐上审判席，找出病句的病因',
    tone: 'lilac',
  },
  {
    emoji: '🏰',
    name: '城堡巡游',
    gameId: 'castle-defense',
    desc: '算对口算题，守住小小城堡',
    tone: 'mint',
  },
];

export function ParkTab() {
  return (
    <div className="space-y-4" data-testid="castle-park">
      <FeltCard tone="sky">
        <h2 className="section-title">🎡 萌可游乐园</h2>
        <p className="text-xs text-[#6b5040] mt-1">
          魔法钥匙季里，萌可城堡旁边就是萌可游乐园。选一个游乐项目，马上出发去闯关！
        </p>
      </FeltCard>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {PARK_RIDES.map((ride) => (
          <FeltCard
            key={ride.gameId}
            tone={ride.tone}
            href={`/games/${ride.gameId}`}
            hoverable
            className="flex items-center gap-3"
          >
            <span className="text-4xl shrink-0" aria-hidden="true">
              {ride.emoji}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-black text-[#5b4032]">{ride.name} →</span>
              <span className="block text-xs text-[#6b5040] mt-0.5">{ride.desc}</span>
            </span>
          </FeltCard>
        ))}
      </div>
      <p className="text-xs text-[#6b5040]">
        每完成一个游乐项目，记得回城堡看看萌可们有没有更精神哦～
      </p>
    </div>
  );
}
