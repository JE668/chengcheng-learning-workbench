'use client';

import { useMemo } from 'react';

import { buildUnitWordItems } from '@/lib/study-data/units';
import { WORD_FORM } from '@/lib/study-data/yiketie';

import { StudyQuiz, type QuizItem } from './StudyQuiz';
import { useModuleProgress } from '@/lib/module-progress';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildItems(): QuizItem[] {
  const items: QuizItem[] = [];
  for (const it of WORD_FORM) {
    // 1) 组词
    items.push({
      prompt: (
        <span>
          给「<b className="text-[#b0523a]">{it.char}</b>」组一个词，下面哪个对？
        </span>
      ),
      speak: `给${it.char}组一个词，下面哪个对`,
      options: shuffle([it.word, ...it.wrongWords]),
      answer: it.word,
      kind: '组词',
    });
    // 2) 造句
    items.push({
      prompt: (
        <span>
          用「<b className="text-[#b0523a]">{it.word}</b>」说一句话，哪句说得通？
        </span>
      ),
      speak: `用${it.word}说一句话，哪句说得通`,
      options: shuffle([it.sentenceOk, ...it.sentenceWrong]),
      answer: it.sentenceOk,
      kind: '造句',
    });
  }
  // 课本生字表派生的组词题：和识字课文、家长听写用的是同一份单元词语，
  // 手写的 WORD_FORM 只补造句这种没法自动生成的题型。
  for (const it of buildUnitWordItems()) {
    items.push({
      prompt: (
        <span>
          给「<b className="text-[#b0523a]">{it.char}</b>」组一个词，下面哪个对？
          <span className="block text-xs text-[#6b5040] font-normal mt-1">
            课本第 {it.chapter} 单元 · {it.unit}
          </span>
        </span>
      ),
      speak: `给${it.char}组一个词，下面哪个对`,
      options: shuffle([it.word, ...it.wrongWords]),
      answer: it.word,
      kind: '组词',
      chapter: it.unit,
    });
  }
  return items;
}

export function WordFormModule() {
  const items = useMemo(() => buildItems(), []);
  const { stars } = useModuleProgress('chinese', 'word-form');
  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 bg-gradient-to-br from-[#f4a6b4] to-[#f6b8b2] text-[#4a2c1c] shadow-lg text-center">
        <div className="text-4xl mb-1">✍️🌟</div>
        <h2 className="text-2xl font-black">萌可组词造句屋</h2>
        <p className="text-sm opacity-90 mt-1">
          爱心萌可：先给字找个好朋友（组词），再说一句完整的话（造句）！已集 {stars} 颗星
        </p>
      </div>
      <StudyQuiz
        items={items}
        subject="语文"
        color="bg-moko-pink"
        textColor="text-[#b0523a]"
        autoSpeak="zh"
        moduleKey="word-form"
        roundSize={8}
      />
    </div>
  );
}
