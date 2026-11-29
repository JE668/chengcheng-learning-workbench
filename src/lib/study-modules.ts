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

/** 学科键名联合类型 */
export type StudySubject = 'chinese' | 'math' | 'english';

/** 学习模块组件类型（无 props，通过 StudyModuleProvider 获取上下文） */
type StudyComponent = ComponentType<Record<string, never>>;

export interface StudyModuleMeta {
  key: string;
  label: string;
  emoji: string;
  desc: string;
  Component: StudyComponent;
  color: string;
}

/** 每个学科的「小页面」清单（细化到每一项一个页面） */
export const STUDY_MODULES: Record<StudySubject, StudyModuleMeta[]> = {
  chinese: [
    {
      key: 'pinyin',
      label: '拼音乐园',
      emoji: '🔤',
      desc: '单韵母 · 声母 · 复韵母 · 整体认读',
      Component: PinyinModule,
      color: 'bg-moko-pink',
    },
    {
      key: 'lessons',
      label: '识字课文',
      emoji: '📖',
      desc: '天地人·金木水火土…按课本单元',
      Component: CharacterLessonModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'characters',
      label: '识字小能手',
      emoji: '✏️',
      desc: '按类别认字，看释义选字',
      Component: CharacterModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'strokes',
      label: '笔画与偏旁',
      emoji: '✍️',
      desc: '基本笔画 · 常用偏旁部首',
      Component: StrokeRadicalModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'texts',
      label: '课文朗读',
      emoji: '📜',
      desc: '一年级上册课文，点读跟读',
      Component: TextModule,
      color: 'bg-moko-purple',
    },
    {
      key: 'textchars',
      label: '课文生字',
      emoji: '📘',
      desc: '一年级上册课文 1~14 生字',
      Component: TextCharModule,
      color: 'bg-moko-pink',
    },
    {
      key: 'poems',
      label: '古诗诵读',
      emoji: '🌙',
      desc: '小学必背古诗词',
      Component: PoemModule,
      color: 'bg-moko-purple',
    },
    {
      key: 'trace',
      label: '描红练习',
      emoji: '✍️',
      desc: '跟着模板写一写',
      Component: TraceModule,
      color: 'bg-moko-pink',
    },
    {
      key: 'quiz',
      label: '识字闯关',
      emoji: '🎯',
      desc: '难度会自己调整哦',
      Component: CharacterQuizModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'pinyin-blend',
      label: '拼音拼读',
      emoji: '🀄',
      desc: '声母韵母拼一拼',
      Component: PinyinBlendModule,
      color: 'bg-moko-pink',
    },
    {
      key: 'strokes-order',
      label: '笔顺动画',
      emoji: '✍️',
      desc: '看萌可写一写笔画顺序',
      Component: StrokeOrderModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'reading',
      label: '阅读理解',
      emoji: '📖',
      desc: '读短句答小问题',
      Component: TextComprehensionModule,
      color: 'bg-moko-purple',
    },
    {
      key: 'sentence',
      label: '连词成句',
      emoji: '🔤',
      desc: '把词语排成一句话',
      Component: SentenceBuildModule,
      color: 'bg-moko-pink',
    },
    {
      key: 'school-prep',
      label: '整理书包',
      emoji: '🎒',
      desc: '上学前要带些什么',
      Component: SchoolPrepModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'word-form',
      label: '组词造句',
      emoji: '✍️',
      desc: '给字组词，再说一句完整的话',
      Component: WordFormModule,
      color: 'bg-moko-pink',
    },
    {
      key: 'finger-read',
      label: '指读高亮',
      emoji: '👆',
      desc: '点字跟读，小手指跟着滑过去',
      Component: FingerReadModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'poem-fun',
      label: '古诗游乐场',
      emoji: '🌙',
      desc: '诗中有画·诗句排序·飞花令',
      Component: PoemFunModule,
      color: 'bg-moko-purple',
    },
    {
      key: 'my-day',
      label: '我的一天',
      emoji: '🕒',
      desc: '听一听一天的安排，排排序',
      Component: MyDayModule,
      color: 'bg-moko-blue',
    },
    {
      key: 'proverbs',
      label: '智慧名言',
      emoji: '📘',
      desc: '睿智萌可教你谚语：日积月累藏智慧',
      Component: ProverbModule,
      color: 'bg-moko-purple',
    },
    {
      key: 'nursery-rhymes',
      label: '儿歌乐园',
      emoji: '🎵',
      desc: '唱唱萌可带你念经典儿歌，和大人一起读',
      Component: NurseryRhymeModule,
      color: 'bg-moko-pink',
    },
    {
      key: 'antonyms',
      label: '反义词',
      emoji: '😈',
      desc: '淘气萌可打乱了反义词，快来配对',
      Component: AntonymModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'quantifiers',
      label: '量词宝箱',
      emoji: '🎁',
      desc: '宝盒萌可考考你：一（ ）猫？',
      Component: QuantifierModule,
      color: 'bg-moko-violet',
    },
    {
      key: 'riddles',
      label: '谜语宝箱',
      emoji: '🔍',
      desc: '好奇萌可出谜语，猜中有惊喜',
      Component: RiddleModule,
      color: 'bg-moko-cyan',
    },
    {
      key: 'safety',
      label: '安全小课堂',
      emoji: '🌸',
      desc: '温柔萌可教安全常识，做个安全小卫士',
      Component: SafetyModule,
      color: 'bg-moko-mint',
    },
    {
      key: 'char-transform',
      label: '汉字变变变',
      emoji: '🔍',
      desc: '发现汉字规律：人→从→众，木→林→森',
      Component: CharTransformModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'similar-char',
      label: '形近字辨认',
      emoji: '👀',
      desc: '一字之差，意思大变：地/他、日/目…',
      Component: SimilarCharModule,
      color: 'bg-moko-cyan',
    },
    {
      key: 'onomatopoeia',
      label: '拟声词乐园',
      emoji: '🎵',
      desc: '听听看：小狗汪汪、小猫喵喵、小鸭嘎嘎',
      Component: OnomatopoeiaModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'polyphonic',
      label: '多音字认认认',
      emoji: '🔀',
      desc: '一个字好几种读音：了/乐/好/得',
      Component: PolyphonicModule,
      color: 'bg-moko-violet',
    },
    {
      key: 'pinyin-tips',
      label: '拼音口诀歌',
      emoji: '🔤',
      desc: 'a o e、b p m f…口诀记起来更快哦',
      Component: PinyinTipsModule,
      color: 'bg-moko-pink',
    },
    {
      key: 'pictograph',
      label: '象形字博物馆',
      emoji: '🎨',
      desc: '古人怎样造字？日→太阳，月→月亮，一字一图',
      Component: PictographModule,
      color: 'bg-moko-green',
    },
    {
      key: 'idiom',
      label: '成语填空',
      emoji: '📚',
      desc: '缺一个字：耳（）一新、面红耳（）…',
      Component: IdiomModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'neutral-tone',
      label: '轻声小课堂',
      emoji: '🎵',
      desc: '妈妈、爸爸、哥哥…哪个字读轻声？',
      Component: NeutralToneModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'text-comprehension',
      label: '课文理解',
      emoji: '📖',
      desc: '读读《鹅》《画》，回答小问题',
      Component: TextUnderstandingModule,
      color: 'bg-moko-purple',
    },
    {
      key: 'writing-trace',
      label: '书写描红',
      emoji: '✍️',
      desc: '田字格里跟着写，记住笔顺规则',
      Component: WritingTraceModule,
      color: 'bg-moko-cyan',
    },
    {
      key: 'tone-quiz',
      label: '声调辨别',
      emoji: '🎵',
      desc: '一声平、二声扬…听音选声调',
      Component: ToneModule,
      color: 'bg-moko-pink',
    },
    {
      key: 'letter-discriminate',
      label: '形近字母辨析',
      emoji: '🔍',
      desc: 'l/b、d/q、f/t…长得像的字母辨一辨',
      Component: LetterDiscriminateModule,
      color: 'bg-moko-violet',
    },
  ],
  math: [
    {
      key: 'count',
      label: '数感启蒙',
      emoji: '🔟',
      desc: '1~10 数一数',
      Component: NumberSenseModule,
      color: 'bg-moko-blue',
    },
    {
      key: 'compare',
      label: '比一比',
      emoji: '⚖️',
      desc: '比大小、比多少',
      Component: CompareModule,
      color: 'bg-moko-cyan',
    },
    {
      key: 'position',
      label: '位置',
      emoji: '🧭',
      desc: '上·下·前·后·左·右',
      Component: PositionModule,
      color: 'bg-moko-blue',
    },
    {
      key: 'shape',
      label: '图形王国',
      emoji: '🔷',
      desc: '圆、方、角，认图形',
      Component: ShapeModule,
      color: 'bg-moko-mint',
    },
    {
      key: 'solid',
      label: '立体图形',
      emoji: '📦',
      desc: '长方体·正方体·圆柱·球',
      Component: SolidShapeModule,
      color: 'bg-moko-mint',
    },
    {
      key: 'split',
      label: '分与合',
      emoji: '🍬',
      desc: '2~10 的分与合，正正萌可分糖果',
      Component: SplitModule,
      color: 'bg-moko-blue',
    },
    {
      key: '1120',
      label: '11~20 各数',
      emoji: '🔢',
      desc: '1个十和几个一',
      Component: Numbers1120Module,
      color: 'bg-moko-blue',
    },
    {
      key: 'calc',
      label: '加减法闯关',
      emoji: '➕➖',
      desc: '难度会自己调整哦',
      Component: MathQuizModule,
      color: 'bg-moko-cyan',
    },
    {
      key: 'carry',
      label: '进位加法',
      emoji: '➕',
      desc: '20 以内进位加法',
      Component: CarryModule,
      color: 'bg-moko-cyan',
    },
    {
      key: 'clock',
      label: '认识钟表',
      emoji: '🕐',
      desc: '认识整时',
      Component: ClockModule,
      color: 'bg-moko-cyan',
    },
    {
      key: 'angle',
      label: '角的世界',
      emoji: '📐',
      desc: '锐角、直角、钝角',
      Component: AngleModule,
      color: 'bg-moko-blue',
    },
    {
      key: 'pattern',
      label: '找规律',
      emoji: '🔍',
      desc: '发现顺序里的秘密',
      Component: FindPatternModule,
      color: 'bg-moko-violet',
    },
    {
      key: 'word-problem',
      label: '应用题',
      emoji: '🧮',
      desc: '20 以内加减应用题',
      Component: MathWordProblemModule,
      color: 'bg-moko-blue',
    },
    {
      key: 'ordinal',
      label: '序数排队',
      emoji: '🚩',
      desc: '第1~第10 排第几',
      Component: OrdinalModule,
      color: 'bg-moko-cyan',
    },
    {
      key: 'clock-half',
      label: '钟表半时',
      emoji: '🕡',
      desc: '认识几点半',
      Component: ClockHalfModule,
      color: 'bg-moko-cyan',
    },
    {
      key: 'compare-more',
      label: '比轻重长短',
      emoji: '⚖️',
      desc: '谁更重谁更长',
      Component: CompareMoreModule,
      color: 'bg-moko-blue',
    },
    {
      key: 'calendar',
      label: '星期日历',
      emoji: '📅',
      desc: '星期·日历·天气',
      Component: CalendarModule,
      color: 'bg-moko-blue',
    },
    {
      key: 'mult-table',
      label: '乘法口诀树',
      emoji: '🌳',
      desc: '萌可陪你背会九九乘法口诀',
      Component: MathTableModule,
      color: 'bg-moko-blue',
    },
    {
      key: 'borrow',
      label: '退位减法',
      emoji: '➖',
      desc: '20 以内退位减，借一当十',
      Component: BorrowModule,
      color: 'bg-moko-rose',
    },
    {
      key: 'pic-eq',
      label: '看图列式',
      emoji: '🖼️',
      desc: '看图画，列出加法算式',
      Component: PictureEquationModule,
      color: 'bg-moko-blue',
    },
  ],
  english: [
    {
      key: 'letters',
      label: '字母乐园',
      emoji: '🔤',
      desc: 'A ~ Z 认读',
      Component: LetterModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'units',
      label: '单元通关',
      emoji: '🗂️',
      desc: '人教版一年级起点 7 个单元',
      Component: UnitModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'words',
      label: '单词世界',
      emoji: '📚',
      desc: '动物·食物·颜色…点读跟读',
      Component: WordModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'listen',
      label: '听音选词',
      emoji: '🎧',
      desc: '难度会自己调整哦',
      Component: EnListenModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'speak',
      label: '口语跟读',
      emoji: '🎙️',
      desc: '逐词挑战，评发音',
      Component: EnSpeakModule,
      color: 'bg-moko-violet',
    },
    {
      key: 'phonics',
      label: '自然拼读',
      emoji: '🔡',
      desc: 'CVC 词 c-a-t',
      Component: EnglishPhonicsModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'sentences',
      label: '常见句型',
      emoji: '💬',
      desc: 'I can… / This is…',
      Component: EnglishSentenceModule,
      color: 'bg-moko-violet',
    },
    {
      key: 'en-listen-pic',
      label: '听音选图',
      emoji: '🖼️',
      desc: '听英语，选对应的图',
      Component: EnListenPicModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'en-initial',
      label: '首音辨析',
      emoji: '🔤',
      desc: '哪个单词以这个音开头',
      Component: EnInitialSoundModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'en-tpr',
      label: 'TPR 动作',
      emoji: '🏃',
      desc: '听指令做动作',
      Component: EnTprModule,
      color: 'bg-moko-violet',
    },
    {
      key: 'en-songs',
      label: '英文音乐会',
      emoji: '🎵',
      desc: '唱唱萌可带唱英文儿歌，甜心萌可伴舞',
      Component: EnSongModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'en-spell',
      label: '拼写练习',
      emoji: '✍️',
      desc: '看 emoji 猜单词，选出正确的字母填上',
      Component: EnSpellModule,
      color: 'bg-moko-yellow',
    },
    {
      key: 'raz-vocab',
      label: 'RAZ 词汇练习',
      emoji: '🔤',
      desc: 'RAZ AA 核心词，按主题分类练习',
      Component: RazVocabModule,
      color: 'bg-moko-purple',
    },
  ],
};

/** 学科主题环境光（方案②-3「糖果房间」）：
 *  每个学科一个专属色，模块页顶部注入主题色渐变光晕——不识字的孩子
 *  靠颜色就知道自己在哪个「房间」。色值与 moko 色板同源。
 *  纪律（KidLearn Do/Don't）：光晕透明度 ≤0.13，保证正文对比度。 */
export const SUBJECT_META: Record<
  StudySubject,
  { label: string; emoji: string; color: string; sub: string; theme: string }
> = {
  chinese: {
    label: '语文城堡',
    emoji: '📖',
    color: 'text-moko-rose',
    sub: '爱心萌可陪你认字读诗',
    theme: 'rgba(255, 111, 165, 0.12)', // 粉房间
  },
  math: {
    label: '数学星球',
    emoji: '🔢',
    color: 'text-moko-blue',
    sub: '正正萌可带你算算比一比',
    theme: 'rgba(56, 189, 248, 0.12)', // 蓝房间
  },
  english: {
    label: '英语乐园',
    emoji: '🔤',
    color: 'text-moko-yellow',
    sub: '唱唱萌可教你字母单词',
    theme: 'rgba(252, 211, 77, 0.15)', // 金房间
  },
};
