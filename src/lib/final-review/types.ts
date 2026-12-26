/**
 * 📝 期末冲刺 · 数据结构
 *
 * 参考 HKUDS/Game-Anything 的「规则与视图分离」：这里的题目是纯数据，
 * 组件只负责把它渲染成卡片、计数器、数轴；判分规则也在纯函数里（见 index.ts）。
 */

export type FinalReviewSubject = 'math' | 'chinese';

/** 难度：基础（教材同步） / 提升（两步思考、易混淆、逆向）。 */
export type FinalReviewDifficulty = 'basic' | 'advanced';

export type ShapeKind = 'cube' | 'cuboid' | 'cylinder' | 'sphere';

/** 题目里的可视化素材：只描述「画什么」，怎么画交给 QuestionVisual。 */
export type FinalReviewVisual =
  /** 计数器：十位 / 个位 各几颗珠子 */
  | { kind: 'abacus'; tens: number; ones: number; caption?: string }
  /** 数轴跳格子：从 0 到 max，青蛙按 hops 依次起跳 */
  | { kind: 'numberLine'; max: number; hops: { from: number; to: number }[]; caption?: string }
  /** 分组看图：每组若干 emoji；crossed 表示被划掉（拿走）的个数 */
  | {
      kind: 'groups';
      groups: { emoji: string; count: number; crossed?: number; label?: string }[];
      caption?: string;
    }
  /** 一排小图标（排队 / 左右位置），highlight 高亮中间那个 */
  | { kind: 'row'; items: string[]; highlight?: number; caption?: string }
  /** 数一数各种立体图形各有几个 */
  | { kind: 'shapes'; shapes: { shape: ShapeKind; count: number }[]; caption?: string }
  /** 短阅读 / 儿歌片段（语文阅读题） */
  | { kind: 'passage'; title?: string; text: string }
  /** 一行大字（看拼音写汉字、古诗填空、算式接龙等） */
  | { kind: 'line'; text: string; caption?: string };

export interface FinalReviewQuestion {
  /** 全局唯一，形如 m01-q1 / c03-q5 */
  id: string;
  prompt: string;
  visual?: FinalReviewVisual;
  /** 4 个选项，顺序在出题时由种子洗牌（answer 同步重算） */
  options: string[];
  /** 正确选项在 options 里的下标（未洗牌前） */
  answer: number;
  /** 答完立刻显示的解析 */
  explain: string;
}

export interface FinalReviewLevel {
  id: string;
  subject: FinalReviewSubject;
  title: string;
  emoji: string;
  /** 地图卡片上的一句话说明 */
  tag: string;
  /** 关卡小目标，进入答题后显示在标题下 */
  intro: string;
  /** 关卡类型：专项练习 / 期末模拟卷 */
  kind: 'topic' | 'paper';
  /** 基础题池 */
  questions: FinalReviewQuestion[];
  /** 提升题池（难度区分：两步思考、逆向、易错辨析） */
  advancedQuestions?: FinalReviewQuestion[];
}

export interface FinalReviewRun {
  level: FinalReviewLevel;
  /** 本局题目（选项已按种子洗牌） */
  questions: FinalReviewQuestion[];
  seed: number;
  /** 本局难度（旧数据缺省为基础） */
  difficulty?: FinalReviewDifficulty;
}

export interface FinalReviewAnswer {
  questionId: string;
  /** 孩子选的下标；-1 表示没作答 */
  picked: number;
  correct: boolean;
}
