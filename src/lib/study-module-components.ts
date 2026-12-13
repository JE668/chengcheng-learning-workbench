'use client';

/**
 * 学习模块的组件引用表（从 study-modules.ts 拆出来）。
 *
 * 为什么拆：study-modules.ts 里同时放「元数据」和「70 个 next/dynamic 懒加载引用」时，
 * webpack 会把这些 lazy chunk 全部并进引用该文件的页面资产里——学习 Hub（/study）只用
 * 元数据渲染学科卡，却要背上十个学科模块的实现代码（实测 154KB）。
 * 拆开后：元数据文件零 import 边，Hub/故事/错题页只拿标签；只有真正的模块页
 * （/study/[subject]/[module]）才引用这张表，按需拉当前模块。
 */
import { createElement, type ComponentType } from 'react';
import dynamic from 'next/dynamic';

/**
 * 全量学习模块都通过 next/dynamic 懒加载：
 * 此处原本 70+ 个模块组件全部静态打包，打开任何一个模块页都会下载/解析全部模块代码。
 * 改为动态导入后，每个模块独立 chunk，首屏只载当前模块。
 */
function lazy<C extends ComponentType<Record<string, never>>>(
  loader: () => Promise<{ default: C }>
): C {
  // 注：本文件是 .ts，loading 兜底用 createElement 而非 JSX
  return dynamic(loader, {
    loading: () =>
      createElement(
        'div',
        {
          className:
            'rounded-2xl p-8 bg-white/60 border-2 border-moko-purple/10 text-center text-gray-400',
        },
        '🐣 模块加载中…'
      ),
  }) as unknown as C;
}

const PinyinModule = lazy(() => import('@/components/study/PinyinModule'));
const CharacterModule = lazy(() =>
  import('@/components/study/chinese/CharacterModule').then((m) => ({ default: m.CharacterModule }))
);
const PoemModule = lazy(() =>
  import('@/components/study/chinese/PoemModule').then((m) => ({ default: m.PoemModule }))
);
const TraceModule = lazy(() =>
  import('@/components/study/chinese/TraceModule').then((m) => ({ default: m.TraceModule }))
);
const CharacterQuizModule = lazy(() =>
  import('@/components/study/chinese/CharacterQuizModule').then((m) => ({
    default: m.CharacterQuizModule,
  }))
);
const CharacterLessonModule = lazy(() =>
  import('@/components/study/ChineseExtra').then((m) => ({ default: m.CharacterLessonModule }))
);
const TextModule = lazy(() =>
  import('@/components/study/ChineseExtra').then((m) => ({ default: m.TextModule }))
);
const StrokeRadicalModule = lazy(() =>
  import('@/components/study/MokoStudy').then((m) => ({ default: m.StrokeRadicalModule }))
);
const TextCharModule = lazy(() =>
  import('@/components/study/MokoStudy').then((m) => ({ default: m.TextCharModule }))
);
const SplitModule = lazy(() =>
  import('@/components/study/MokoStudy').then((m) => ({ default: m.SplitModule }))
);
const NumberSenseModule = lazy(() =>
  import('@/components/study/MathModules').then((m) => ({ default: m.NumberSenseModule }))
);
const CompareModule = lazy(() =>
  import('@/components/study/MathModules').then((m) => ({ default: m.CompareModule }))
);
const ShapeModule = lazy(() =>
  import('@/components/study/MathModules').then((m) => ({ default: m.ShapeModule }))
);
const MathQuizModule = lazy(() =>
  import('@/components/study/MathModules').then((m) => ({ default: m.MathQuizModule }))
);
const AngleModule = lazy(() =>
  import('@/components/study/MathModules').then((m) => ({ default: m.AngleModule }))
);
const CarryModule = lazy(() =>
  import('@/components/study/MathModules').then((m) => ({ default: m.CarryModule }))
);
const PositionModule = lazy(() =>
  import('@/components/study/MathExtra').then((m) => ({ default: m.PositionModule }))
);
const SolidShapeModule = lazy(() =>
  import('@/components/study/MathExtra').then((m) => ({ default: m.SolidShapeModule }))
);
const Numbers1120Module = lazy(() =>
  import('@/components/study/MathExtra').then((m) => ({ default: m.Numbers1120Module }))
);
const ClockModule = lazy(() =>
  import('@/components/study/MathExtra').then((m) => ({ default: m.ClockModule }))
);
const FindPatternModule = lazy(() =>
  import('@/components/study/PatternModule').then((m) => ({ default: m.FindPatternModule }))
);
const LetterModule = lazy(() =>
  import('@/components/study/english/LetterModule').then((m) => ({ default: m.LetterModule }))
);
const WordModule = lazy(() =>
  import('@/components/study/english/WordModule').then((m) => ({ default: m.WordModule }))
);
const EnListenModule = lazy(() =>
  import('@/components/study/english/EnListenModule').then((m) => ({ default: m.EnListenModule }))
);
const EnSpeakModule = lazy(() =>
  import('@/components/study/english/EnSpeakModule').then((m) => ({ default: m.EnSpeakModule }))
);
const UnitModule = lazy(() =>
  import('@/components/study/english/UnitModule').then((m) => ({ default: m.UnitModule }))
);
const PinyinBlendModule = lazy(() =>
  import('@/components/study/chinesenew/PinyinBlendModule').then((m) => ({
    default: m.PinyinBlendModule,
  }))
);
const StrokeOrderModule = lazy(() =>
  import('@/components/study/chinesenew/StrokeOrderModule').then((m) => ({
    default: m.StrokeOrderModule,
  }))
);
const TextComprehensionModule = lazy(() =>
  import('@/components/study/chinesenew/TextComprehensionModule').then((m) => ({
    default: m.TextComprehensionModule,
  }))
);
const SentenceBuildModule = lazy(() =>
  import('@/components/study/chinesenew/SentenceBuildModule').then((m) => ({
    default: m.SentenceBuildModule,
  }))
);
const SchoolPrepModule = lazy(() =>
  import('@/components/study/chinesenew/SchoolPrepModule').then((m) => ({
    default: m.SchoolPrepModule,
  }))
);
const MathWordProblemModule = lazy(() =>
  import('@/components/study/MathNew').then((m) => ({ default: m.MathWordProblemModule }))
);
const OrdinalModule = lazy(() =>
  import('@/components/study/MathNew').then((m) => ({ default: m.OrdinalModule }))
);
const ClockHalfModule = lazy(() =>
  import('@/components/study/MathNew').then((m) => ({ default: m.ClockHalfModule }))
);
const CompareMoreModule = lazy(() =>
  import('@/components/study/MathNew').then((m) => ({ default: m.CompareMoreModule }))
);
const CalendarModule = lazy(() =>
  import('@/components/study/MathNew').then((m) => ({ default: m.CalendarModule }))
);
const EnglishPhonicsModule = lazy(() =>
  import('@/components/study/EnglishNew').then((m) => ({ default: m.EnglishPhonicsModule }))
);
const EnglishSentenceModule = lazy(() =>
  import('@/components/study/EnglishNew').then((m) => ({ default: m.EnglishSentenceModule }))
);
const MathTableModule = lazy(() =>
  import('@/components/study/MathTable').then((m) => ({ default: m.MathTableModule }))
);
const BorrowModule = lazy(() =>
  import('@/components/study/MathRegroup').then((m) => ({ default: m.BorrowModule }))
);
const PictureEquationModule = lazy(() =>
  import('@/components/study/MathRegroup').then((m) => ({ default: m.PictureEquationModule }))
);
const EnListenPicModule = lazy(() =>
  import('@/components/study/EnglishListen').then((m) => ({ default: m.EnListenPicModule }))
);
const EnInitialSoundModule = lazy(() =>
  import('@/components/study/EnglishListen').then((m) => ({ default: m.EnInitialSoundModule }))
);
const EnTprModule = lazy(() =>
  import('@/components/study/EnglishListen').then((m) => ({ default: m.EnTprModule }))
);
const WordFormModule = lazy(() =>
  import('@/components/study/ChineseWordForm').then((m) => ({ default: m.WordFormModule }))
);
const FingerReadModule = lazy(() =>
  import('@/components/study/ChineseFingerRead').then((m) => ({ default: m.FingerReadModule }))
);
const PoemFunModule = lazy(() =>
  import('@/components/study/PoemFun').then((m) => ({ default: m.PoemFunModule }))
);
const MyDayModule = lazy(() =>
  import('@/components/study/MyDay').then((m) => ({ default: m.MyDayModule }))
);
const CharTransformModule = lazy(() =>
  import('@/components/study/CharTransform').then((m) => ({ default: m.CharTransformModule }))
);
const ProverbModule = lazy(() =>
  import('@/components/study/MokoFun').then((m) => ({ default: m.ProverbModule }))
);
const AntonymModule = lazy(() =>
  import('@/components/study/MokoFun').then((m) => ({ default: m.AntonymModule }))
);
const QuantifierModule = lazy(() =>
  import('@/components/study/MokoFun').then((m) => ({ default: m.QuantifierModule }))
);
const RiddleModule = lazy(() =>
  import('@/components/study/MokoFun').then((m) => ({ default: m.RiddleModule }))
);
const NurseryRhymeModule = lazy(() =>
  import('@/components/study/NurseryRhyme').then((m) => ({ default: m.NurseryRhymeModule }))
);
const SafetyModule = lazy(() =>
  import('@/components/study/Safety').then((m) => ({ default: m.SafetyModule }))
);
const EnSongModule = lazy(() =>
  import('@/components/study/EnSong').then((m) => ({ default: m.EnSongModule }))
);
const EnSpellModule = lazy(() =>
  import('@/components/study/EnSpell').then((m) => ({ default: m.EnSpellModule }))
);
const SimilarCharModule = lazy(() =>
  import('@/components/study/SimilarChar').then((m) => ({ default: m.SimilarCharModule }))
);
const OnomatopoeiaModule = lazy(() =>
  import('@/components/study/Onomatopoeia').then((m) => ({ default: m.OnomatopoeiaModule }))
);
const PolyphonicModule = lazy(() =>
  import('@/components/study/Polyphonic').then((m) => ({ default: m.PolyphonicModule }))
);
const PinyinTipsModule = lazy(() =>
  import('@/components/study/PinyinTips').then((m) => ({ default: m.PinyinTipsModule }))
);
const PictographModule = lazy(() =>
  import('@/components/study/Pictograph').then((m) => ({ default: m.PictographModule }))
);
const IdiomModule = lazy(() =>
  import('@/components/study/Idiom').then((m) => ({ default: m.IdiomModule }))
);
const NeutralToneModule = lazy(() =>
  import('@/components/study/NeutralTone').then((m) => ({ default: m.NeutralToneModule }))
);
const TextUnderstandingModule = lazy(() =>
  import('@/components/study/TextComprehension').then((m) => ({
    default: m.TextComprehensionModule,
  }))
);
const WritingTraceModule = lazy(() =>
  import('@/components/study/WritingTrace').then((m) => ({ default: m.WritingTraceModule }))
);
const ToneModule = lazy(() =>
  import('@/components/study/ToneQuiz').then((m) => ({ default: m.ToneModule }))
);
const LetterDiscriminateModule = lazy(() =>
  import('@/components/study/LetterDiscriminate').then((m) => ({
    default: m.LetterDiscriminateModule,
  }))
);
const RazVocabModule = lazy(() =>
  import('@/components/study/RazVocab').then((m) => ({ default: m.RazVocabModule }))
);

/** 模块 key -> 模块组件 */
const MODULE_COMPONENTS: Record<string, ComponentType<Record<string, never>>> = {
  pinyin: PinyinModule,
  lessons: CharacterLessonModule,
  characters: CharacterModule,
  strokes: StrokeRadicalModule,
  texts: TextModule,
  textchars: TextCharModule,
  poems: PoemModule,
  trace: TraceModule,
  quiz: CharacterQuizModule,
  'pinyin-blend': PinyinBlendModule,
  'strokes-order': StrokeOrderModule,
  reading: TextComprehensionModule,
  sentence: SentenceBuildModule,
  'school-prep': SchoolPrepModule,
  'word-form': WordFormModule,
  'finger-read': FingerReadModule,
  'poem-fun': PoemFunModule,
  'my-day': MyDayModule,
  proverbs: ProverbModule,
  'nursery-rhymes': NurseryRhymeModule,
  antonyms: AntonymModule,
  quantifiers: QuantifierModule,
  riddles: RiddleModule,
  safety: SafetyModule,
  'char-transform': CharTransformModule,
  'similar-char': SimilarCharModule,
  onomatopoeia: OnomatopoeiaModule,
  polyphonic: PolyphonicModule,
  'pinyin-tips': PinyinTipsModule,
  pictograph: PictographModule,
  idiom: IdiomModule,
  'neutral-tone': NeutralToneModule,
  'text-comprehension': TextUnderstandingModule,
  'writing-trace': WritingTraceModule,
  'tone-quiz': ToneModule,
  'letter-discriminate': LetterDiscriminateModule,
  count: NumberSenseModule,
  compare: CompareModule,
  position: PositionModule,
  shape: ShapeModule,
  solid: SolidShapeModule,
  split: SplitModule,
  '1120': Numbers1120Module,
  calc: MathQuizModule,
  carry: CarryModule,
  clock: ClockModule,
  angle: AngleModule,
  pattern: FindPatternModule,
  'word-problem': MathWordProblemModule,
  ordinal: OrdinalModule,
  'clock-half': ClockHalfModule,
  'compare-more': CompareMoreModule,
  calendar: CalendarModule,
  'mult-table': MathTableModule,
  borrow: BorrowModule,
  'pic-eq': PictureEquationModule,
  letters: LetterModule,
  units: UnitModule,
  words: WordModule,
  listen: EnListenModule,
  speak: EnSpeakModule,
  phonics: EnglishPhonicsModule,
  sentences: EnglishSentenceModule,
  'en-listen-pic': EnListenPicModule,
  'en-initial': EnInitialSoundModule,
  'en-tpr': EnTprModule,
  'en-songs': EnSongModule,
  'en-spell': EnSpellModule,
  'raz-vocab': RazVocabModule,
};

/** 按模块 key 取组件；未知 key 返回 undefined（调用方自己 notFound） */
export function getModuleComponent(key: string): ComponentType<Record<string, never>> | undefined {
  return MODULE_COMPONENTS[key];
}
