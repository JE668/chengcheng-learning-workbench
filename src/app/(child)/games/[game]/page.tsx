'use client';

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { useState, type ComponentType } from 'react';
import { useMountEffect } from '@/lib/use-mount-effect';
import GameShell from '@/components/GameShell';
import { games } from '@/lib/moko';

/**
 * 每个小游戏单独一个懒加载 chunk。
 *
 * 原来这里静态 import 了全部 16 个游戏组件：打开任何一个游戏页，webpack 都要下载并
 * 解析整张表（实测 page chunk 74KB，是全站最大的页面 chunk），而孩子一局只会玩其中一个。
 * 改成 next/dynamic 后，路由本身只剩外壳与关卡表，进入哪个游戏才拉哪个游戏的代码。
 * 学习模块表（src/lib/study-module-components.ts）早就是同样的做法，这里补齐游戏侧。
 */
type GameProps = { onFinish: (score: number) => void; level?: number };

function GameLoading() {
  return (
    <div className="rounded-2xl border-2 border-[#b196d8]/10 bg-white/70 p-10 text-center text-sm font-bold text-[#6b5040]">
      🎮 正在装载关卡…
    </div>
  );
}

function lazyGame(
  loader: () => Promise<{ default: ComponentType<GameProps> }>
): ComponentType<GameProps> {
  return dynamic(loader, { loading: () => <GameLoading /> });
}

// 注意：每个 loader 必须是「无参箭头 + 静态 import()」，webpack 才能为每个游戏切出独立 chunk。
const gameMap: Record<string, ComponentType<GameProps>> = {
  'hanzi-signshop': lazyGame(() => import('@/components/games/HanziSignshop')),
  'money-shop': lazyGame(() => import('@/components/games/MoneyShop')),
  'clock-shop': lazyGame(() => import('@/components/games/ClockShop')),
  'sudoku-isle': lazyGame(() => import('@/components/games/SudokuIsle')),
  'production-chain': lazyGame(() => import('@/components/games/ProductionChain')),
  'decimal-chain': lazyGame(() => import('@/components/games/DecimalChain')),
  'equation-detective': lazyGame(() => import('@/components/games/EquationDetective')),
  'beat-math': lazyGame(() => import('@/components/games/BeatMath')),
  'castle-defense': lazyGame(() => import('@/components/games/CastleDefense')),
  'idiom-duel': lazyGame(() => import('@/components/games/IdiomDuel')),
  'story-fork': lazyGame(() => import('@/components/games/StoryFork')),
  'courtroom-reaction': lazyGame(() => import('@/components/games/CourtroomReaction')),
  'typo-detective': lazyGame(() => import('@/components/games/TypoDetective')),
  'word-bake': lazyGame(() => import('@/components/games/WordBake')),
  'measure-post': lazyGame(() => import('@/components/games/MeasurePost')),
  'xiangqi-daily': lazyGame(() => import('@/components/games/XiangqiDaily')),
  'sentence-train': lazyGame(() => import('@/components/games/SentenceTrain')),
  'number-hop': lazyGame(() => import('@/components/games/NumberHop')),
  'radical-forge': lazyGame(() => import('@/components/games/RadicalForge')),
  'food-chain': lazyGame(() => import('@/components/games/FoodChain')),
  'light-circuit': lazyGame(() => import('@/components/games/LightCircuit')),
  'time-teller': lazyGame(() => import('@/components/games/TimeTeller')),
  'magnet-poles': lazyGame(() => import('@/components/games/MagnetPoles')),
  'antonym-bridge': lazyGame(() => import('@/components/games/AntonymBridge')),
  'shadow-clock': lazyGame(() => import('@/components/games/ShadowClock')),
  'tone-slide': lazyGame(() => import('@/components/games/ToneSlide')),
  'float-sink': lazyGame(() => import('@/components/games/FloatSink')),
  'shadow-measure': lazyGame(() => import('@/components/games/ShadowMeasure')),
  'liquid-layers': lazyGame(() => import('@/components/games/LiquidLayers')),
  'parcel-sort': lazyGame(() => import('@/components/games/ParcelSort')),
  'stroke-line': lazyGame(() => import('@/components/games/StrokeLine')),
  'pinyin-eliminate': lazyGame(() => import('@/components/games/PinyinEliminate')),
  'character-match': lazyGame(() => import('@/components/games/CharacterMatch')),
  'math-challenge': lazyGame(() => import('@/components/games/MathChallenge')),
  'compare-balance': lazyGame(() => import('@/components/games/CompareBalance')),
  'word-match': lazyGame(() => import('@/components/games/WordMatch')),
  'letter-adventure': lazyGame(() => import('@/components/games/LetterAdventure')),
  'angle-magic': lazyGame(() => import('@/components/games/AngleMagic')),
  'count-challenge': lazyGame(() => import('@/components/games/CountChallenge')),
  'make-ten': lazyGame(() => import('@/components/games/MakeTen')),
  'tone-detective': lazyGame(() => import('@/components/games/ToneDetective')),
  'word-chain': lazyGame(() => import('@/components/games/WordChain')),
  schulte: lazyGame(() => import('@/components/games/Schulte')),
  'pinyin-spell': lazyGame(() => import('@/components/games/PinyinSpell')),
  'spot-difference': lazyGame(() => import('@/components/games/SpotDifference')),
  'sound-memory': lazyGame(() => import('@/components/games/SoundMemory')),
  'oral-master': lazyGame(() => import('@/components/games/OralMaster')),
};

export default function GamePage() {
  const { game } = useParams<{ game: string }>();
  // 🧭 今日三关进来时带 ?quest=<下标>&day=<日期>。
  // 不用 useSearchParams：它会让整页变成需要 Suspense 的动态渲染，
  // 这里只是结算页多一个按钮，挂载后从地址栏读一次就够了。
  const [quest, setQuest] = useState<{ day: string; index: number } | null>(null);
  useMountEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const day = sp.get('day');
    const idx = Number(sp.get('quest'));
    if (day && sp.has('quest') && Number.isInteger(idx) && idx >= 0) setQuest({ day, index: idx });
  });

  const info = games.find((g) => g.id === game);
  const Component = gameMap[game];
  if (!info || !Component)
    return <div className="text-center py-20 text-[#6b5040]">游戏不存在</div>;

  return (
    <GameShell
      gameId={info.id}
      title={info.title}
      mokoKey={info.mokoKey}
      levels={info.levels}
      quest={quest}
    >
      {({ onFinish, level }) => <Component onFinish={onFinish} level={level} />}
    </GameShell>
  );
}
