'use client';

import type { ReactNode } from 'react';
import type { PracticeQuestion } from '@/lib/daily-practice';
import { QuestionPrompt } from './QuestionPrompt';

/**
 * 🎮 游戏模式场景层（方案 B · 题型即玩法，参考 HKUDS/Game-Anything）。
 *
 * 每种题型不再是一张统一的表单卡，而是按题型换上主题化游戏皮肤：
 *  算式对决（数字牌）/ 天平称重（宝石堆+横梁）/ 钟表时间 / 排队数数 /
 *  应用题冒险 / 单词卡片 / 声调魔法 / 听写魔法 / 识字配对 / 谜语盒 /
 *  飞花令 / 捉捣蛋萌可。
 *
 * 场景只负责「呈现」；判定、电池、连击、打卡协议全部留在页面状态机与
 * 服务端——本层是纯展示，随时可拆。
 */

export interface SceneTheme {
  key: string;
  name: string;
  icon: string;
  grad: string;
}

/** 主题皮肤表：渐变背景 + 图标 + 场景名 */
export const SCENE_THEMES: Record<string, SceneTheme> = {
  calc: { key: 'calc', name: '算式对决', icon: '⚔️', grad: 'from-sky-400 to-blue-500' },
  balance: { key: 'balance', name: '天平称重', icon: '⚖️', grad: 'from-violet-400 to-purple-500' },
  clock: { key: 'clock', name: '钟表时间', icon: '🕐', grad: 'from-teal-400 to-cyan-500' },
  ordinal: { key: 'ordinal', name: '排队数数', icon: '🚂', grad: 'from-orange-400 to-amber-500' },
  story: { key: 'story', name: '应用题冒险', icon: '📖', grad: 'from-emerald-400 to-teal-500' },
  math: { key: 'math', name: '数学闯关', icon: '🔢', grad: 'from-blue-400 to-sky-500' },
  word: { key: 'word', name: '单词卡片', icon: '🔤', grad: 'from-rose-400 to-pink-500' },
  pinyin: { key: 'pinyin', name: '声调魔法', icon: '🔊', grad: 'from-moko-pink to-moko-rose' },
  dictation: { key: 'dictation', name: '听写魔法', icon: '✍️', grad: 'from-rose-400 to-pink-400' },
  char: { key: 'char', name: '识字配对', icon: '💡', grad: 'from-fuchsia-400 to-pink-500' },
  quiz: { key: 'quiz', name: '知识闯关', icon: '📚', grad: 'from-pink-400 to-rose-400' },
  riddle: { key: 'riddle', name: '谜语盒', icon: '🧩', grad: 'from-indigo-400 to-violet-500' },
  poem: { key: 'poem', name: '飞花令', icon: '🌙', grad: 'from-purple-400 to-violet-500' },
  mistake: {
    key: 'mistake',
    name: '捉捣蛋萌可',
    icon: '😈',
    grad: 'from-violet-400 to-purple-500',
  },
};

/** 从算式题面解析数字牌：'12 + 5 = ?' → { a: 12, op: '+', b: 5 }；非算式返回 null */
export function parseArith(prompt: string): { a: number; op: string; b: number } | null {
  // 完整锚定「数字 运算符 数字 = ?」：两步混合算式（11 + 22 − 10 = ?）不匹配，
  // 避免数字牌只画前两个数、丢掉第三个数误导孩子。
  const m = prompt.match(/^(-?\d+)\s*([+\-−–×÷])\s*(-?\d+)\s*=\s*\?$/);
  if (!m) return null;
  const op = m[2] === '+' ? '+' : m[2] === '×' ? '×' : m[2] === '÷' ? '÷' : '−';
  return { a: Number(m[1]), op, b: Number(m[3]) };
}

/** 从比大小题面解析两数：'7 __ 3（填 > < 或 =）' → { a: 7, b: 3 } */
export function parseCompare(prompt: string): { a: number; b: number } | null {
  const m = prompt.match(/^(-?\d+)\s*__\s*(-?\d+)/);
  if (!m) return null;
  return { a: Number(m[1]), b: Number(m[2]) };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** 天平倾角（度）：差值占比 × 18°，与「大小比较天平」游戏同口径 */
export function tiltDeg(a: number, b: number): number {
  return Math.round(clamp((a - b) / Math.max(a, b, 1), -1, 1) * 18);
}

/** 题型 → 场景主题 */
export function sceneThemeOf(q: PracticeQuestion): SceneTheme {
  switch (q.kind) {
    case 'math': {
      if (q.id.startsWith('cmp-')) return SCENE_THEMES.balance;
      if (q.id.startsWith('clock')) return SCENE_THEMES.clock;
      if (q.id.startsWith('od-')) return SCENE_THEMES.ordinal;
      if (q.id.startsWith('wp-') || q.id.startsWith('mwp-')) return SCENE_THEMES.story;
      if (parseArith(q.prompt)) return SCENE_THEMES.calc;
      return SCENE_THEMES.math;
    }
    case 'english':
      return SCENE_THEMES.word;
    case 'pinyin':
      return SCENE_THEMES.pinyin;
    case 'dictation':
      return SCENE_THEMES.dictation;
    case 'chinese-quiz':
      return SCENE_THEMES.char;
    case 'antonym':
    case 'proverb':
      return SCENE_THEMES.quiz;
    case 'riddle':
      return SCENE_THEMES.riddle;
    case 'poem':
      return SCENE_THEMES.poem;
    case 'mistake':
      return SCENE_THEMES.mistake;
  }
}

/* —— 天平场景：宝石堆 + 可倾斜横梁（数字大的那边沉下去） —— */

function GemStack({ n, color }: { n: number; color: string }) {
  const shown = Math.max(1, Math.min(n, 10));
  return (
    <div className="flex flex-wrap justify-center gap-0.5 w-24">
      {Array.from({ length: shown }).map((_, i) => (
        <span key={i} className={'w-4 h-4 rounded-full shadow ' + color} />
      ))}
    </div>
  );
}

function BalanceScene({ a, b }: { a: number; b: number }) {
  const tilt = tiltDeg(a, b);
  return (
    <div className="flex items-end justify-center gap-1 mb-2" style={{ minHeight: 110 }}>
      <div
        className="flex flex-col items-center"
        style={{
          transform: 'translateY(' + -tilt * 1.2 + 'px)',
          transition: 'transform 0.4s ease',
        }}
      >
        <GemStack n={a} color="bg-pink-400" />
        <div className="w-20 h-2.5 rounded-full bg-pink-300 shadow mt-1" />
      </div>
      <div className="relative flex flex-col items-center" style={{ width: 90 }}>
        <span className="text-xl mb-0.5">⚖️</span>
        <div
          className="w-24 h-2 rounded-full bg-white/80 shadow"
          style={{ transform: 'rotate(' + tilt + 'deg)', transition: 'transform 0.4s ease' }}
        />
        <div className="w-2.5 h-12 bg-white/60 rounded-b" />
      </div>
      <div
        className="flex flex-col items-center"
        style={{ transform: 'translateY(' + tilt * 1.2 + 'px)', transition: 'transform 0.4s ease' }}
      >
        <GemStack n={b} color="bg-sky-500" />
        <div className="w-20 h-2.5 rounded-full bg-sky-300 shadow mt-1" />
      </div>
    </div>
  );
}

/* —— 算式场景：数字牌 + 运算符 + 问号 —— */

const TILE_CLS =
  'w-12 h-12 md:w-14 md:h-14 flex items-center justify-center rounded-2xl bg-white/90 text-2xl md:text-3xl font-black text-violet-900 shadow';

function ArithScene({ a, op, b }: { a: number; op: string; b: number }) {
  return (
    <div className="flex items-center justify-center gap-2 mb-3">
      <span className={TILE_CLS}>{a}</span>
      <span className="text-2xl md:text-3xl font-black text-white">{op}</span>
      <span className={TILE_CLS}>{b}</span>
      <span className="text-2xl md:text-3xl font-black text-white">=</span>
      <span className={TILE_CLS + ' bg-moko-yellow !text-amber-800'}>?</span>
    </div>
  );
}

/**
 * 场景入口：按题型套主题皮肤，再复用 QuestionPrompt 的题干/图示/朗读入口。
 * 算式题的数字牌替代默认题面（hidePrompt），其余题型题面照常显示。
 */
export function QuestionScene({
  question: q,
  children,
}: {
  question: PracticeQuestion;
  /** 选项区等插槽内容，渲染在场景卡内部 */
  children?: ReactNode;
}) {
  const theme = sceneThemeOf(q);
  const isBalance = q.kind === 'math' && q.id.startsWith('cmp-');
  const cmp = isBalance ? parseCompare(q.prompt) : null;
  const arith = !isBalance && q.kind === 'math' ? parseArith(q.prompt) : null;
  return (
    <div className={'rounded-3xl bg-gradient-to-br p-4 ' + theme.grad}>
      <div className="flex items-center justify-center gap-1.5 text-white text-sm font-black mb-2">
        <span className="text-lg">{theme.icon}</span>
        <span>{theme.name}</span>
      </div>
      {cmp && <BalanceScene a={cmp.a} b={cmp.b} />}
      {arith && <ArithScene a={arith.a} op={arith.op} b={arith.b} />}
      <QuestionPrompt question={q} hidePrompt={!!arith} />
      {children}
    </div>
  );
}
