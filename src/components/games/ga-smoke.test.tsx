import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// GA 化 33 个游戏的冒烟测试：能挂载、首帧确定性、不抛错、暴露 GaHud 或自有标题。
// 目的不是测玩法细节（各游戏另有确定性用例），而是防止改动共享 ga-hook 时静默炸掉某个游戏。

vi.mock('next/image', () => ({
  __esModule: true,
  // 测试替身：next/image 的优化管线在 jsdom 里没意义，这里只要一个 emoji 图片标签。
  default: (props: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={(props.alt as string | undefined) ?? ''} />
  ),
}));
vi.mock('@/lib/sfx', () => ({
  sfxCorrect: vi.fn(),
  sfxWrong: vi.fn(),
  sfxClick: vi.fn(),
  sfxComplete: vi.fn(),
  sfxStar: vi.fn(),
  sfxBadge: vi.fn(),
}));
// speak 模块还导出 speakPinyin / speakWord 等，统一用 importOriginal 合并后覆盖副作用函数
vi.mock('@/lib/speak', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/speak')>();
  return {
    ...actual,
    speakZh: vi.fn(),
    speakEn: vi.fn(),
    praise: vi.fn(),
    playTtsEnd: vi.fn(async () => {}),
  };
});

import MakeTen from './MakeTen';
import CountChallenge from './CountChallenge';
import WordMatch from './WordMatch';
import PinyinSpell from './PinyinSpell';
import ToneDetective from './ToneDetective';
import PinyinEliminate from './PinyinEliminate';
import WordChain from './WordChain';
import AngleMagic from './AngleMagic';
import LetterAdventure from './LetterAdventure';
import Schulte from './Schulte';
import SpotDifference from './SpotDifference';
import SoundMemory from './SoundMemory';
import OralMaster from './OralMaster';
import HanziSignshop from './HanziSignshop';
import MoneyShop from './MoneyShop';
import ClockShop from './ClockShop';
import ParcelSort from './ParcelSort';
import SentenceTrain from './SentenceTrain';
import NumberHop from './NumberHop';
import RadicalForge from './RadicalForge';
import FoodChain from './FoodChain';
import LightCircuit from './LightCircuit';
import MagnetPoles from './MagnetPoles';
import AntonymBridge from './AntonymBridge';
import ShadowClock from './ShadowClock';
import ToneSlide from './ToneSlide';
import FloatSink from './FloatSink';
import ShadowMeasure from './ShadowMeasure';
import LiquidLayers from './LiquidLayers';
import TimeTeller from './TimeTeller';
import WordBake from './WordBake';
import MeasurePost from './MeasurePost';
import XiangqiDaily from './XiangqiDaily';
import StrokeLine from './StrokeLine';
import SudokuIsle from './SudokuIsle';
import TypoDetective from './TypoDetective';
import CastleDefense from './CastleDefense';
import IdiomDuel from './IdiomDuel';
import StoryFork from './StoryFork';
import CourtroomReaction from './CourtroomReaction';
import ProductionChain from './ProductionChain';
import DecimalChain from './DecimalChain';
import EquationDetective from './EquationDetective';
import BeatMath from './BeatMath';
import MathChallenge from './MathChallenge';
import CharacterMatch from './CharacterMatch';
import CompareBalance from './CompareBalance';

type Game = {
  name: string;
  Comp: (p: { onFinish: (s: number) => void; level?: number }) => React.ReactElement;
};

const GAMES: Game[] = [
  { name: 'HanziSignshop', Comp: HanziSignshop },
  { name: 'MoneyShop', Comp: MoneyShop },
  { name: 'ClockShop', Comp: ClockShop },
  { name: 'StrokeLine', Comp: StrokeLine },
  { name: 'ParcelSort', Comp: ParcelSort },
  { name: 'SentenceTrain', Comp: SentenceTrain },
  { name: 'NumberHop', Comp: NumberHop },
  { name: 'RadicalForge', Comp: RadicalForge },
  { name: 'FoodChain', Comp: FoodChain },
  { name: 'LightCircuit', Comp: LightCircuit },
  { name: 'MagnetPoles', Comp: MagnetPoles },
  { name: 'AntonymBridge', Comp: AntonymBridge },
  { name: 'ShadowClock', Comp: ShadowClock },
  { name: 'ToneSlide', Comp: ToneSlide },
  { name: 'FloatSink', Comp: FloatSink },
  { name: 'ShadowMeasure', Comp: ShadowMeasure },
  { name: 'LiquidLayers', Comp: LiquidLayers },
  { name: 'TimeTeller', Comp: TimeTeller },
  { name: 'WordBake', Comp: WordBake },
  { name: 'MeasurePost', Comp: MeasurePost },
  { name: 'XiangqiDaily', Comp: XiangqiDaily },
  { name: 'SudokuIsle', Comp: SudokuIsle },
  { name: 'TypoDetective', Comp: TypoDetective },
  { name: 'CastleDefense', Comp: CastleDefense },
  { name: 'IdiomDuel', Comp: IdiomDuel },
  { name: 'StoryFork', Comp: StoryFork },
  { name: 'CourtroomReaction', Comp: CourtroomReaction },
  { name: 'ProductionChain', Comp: ProductionChain },
  { name: 'DecimalChain', Comp: DecimalChain },
  { name: 'EquationDetective', Comp: EquationDetective },
  { name: 'BeatMath', Comp: BeatMath },
  { name: 'MathChallenge', Comp: MathChallenge },
  { name: 'CharacterMatch', Comp: CharacterMatch },
  { name: 'CompareBalance', Comp: CompareBalance },
  { name: 'MakeTen', Comp: MakeTen },
  { name: 'CountChallenge', Comp: CountChallenge },
  { name: 'WordMatch', Comp: WordMatch },
  { name: 'PinyinSpell', Comp: PinyinSpell },
  { name: 'ToneDetective', Comp: ToneDetective },
  { name: 'PinyinEliminate', Comp: PinyinEliminate },
  { name: 'WordChain', Comp: WordChain },
  { name: 'AngleMagic', Comp: AngleMagic },
  { name: 'LetterAdventure', Comp: LetterAdventure },
  { name: 'Schulte', Comp: Schulte },
  { name: 'SpotDifference', Comp: SpotDifference },
  { name: 'SoundMemory', Comp: SoundMemory },
  { name: 'OralMaster', Comp: OralMaster },
];

// 部分游戏（ToneDetective / SoundMemory / WordChain）挂载即触发 TTS 预读。
// 这里把 fetch 与 Audio 都堵死，避免真实网络请求在测试进程里抛未捕获拒绝。
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }))
  );
  vi.stubGlobal(
    'Audio',
    class {
      play() {
        return Promise.resolve();
      }
      pause() {}
    }
  );
});

describe('GA 化游戏 · 冒烟', () => {
  for (const g of GAMES) {
    for (const level of [1, 2, 3]) {
      it(g.name + ' 能挂载（level ' + level + '）', () => {
        const onFinish = vi.fn();
        const { container, unmount } = render(<g.Comp onFinish={onFinish} level={level} />);
        // 有可见内容即可（各游戏首屏不同：有的先出关卡说明，有的直接出题）
        expect((container.textContent ?? '').trim().length).toBeGreaterThan(0);
        expect(container.querySelectorAll('button').length).toBeGreaterThan(0);
        unmount();
      });
    }
  }

  it('固定种子可复现：?seed= 相同则两局题目完全一致（GA 确定性契约）', () => {
    window.history.replaceState({}, '', '/?seed=20261213');
    for (const g of GAMES) {
      const a = render(<g.Comp onFinish={vi.fn()} level={1} />);
      const first = a.container.textContent;
      a.unmount();
      const b = render(<g.Comp onFinish={vi.fn()} level={1} />);
      expect(b.container.textContent).toBe(first);
      b.unmount();
    }
    window.history.replaceState({}, '', '/');
  });

  it('精彩环节：Schulte 首屏暴露 GaHud 电量条', () => {
    render(<Schulte onFinish={vi.fn()} level={1} />);
    expect(screen.getByTestId('ga-hud')).toBeTruthy();
  });
});
