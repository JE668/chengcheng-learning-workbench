'use client';

import { useMemo, useState } from 'react';

import { POEMS, POEM_PICTURE_Q } from '@/lib/study-data/poems';

import { StudyQuiz, type QuizItem } from './StudyQuiz';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- 诗中有画 ---------- */
function buildPictureItems(): QuizItem[] {
  return POEM_PICTURE_Q.map((q) => ({
    prompt: (
      <span>
        「{q.hint}」<br />
        这一句诗讲的是哪一幅画？
      </span>
    ),
    speak: q.hint,
    options: shuffle(q.options),
    answer: q.answer,
    kind: '诗中有画',
  }));
}

/* ---------- 飞花令（简化：找出含某字的诗句） ---------- */
const FEIHUA_KEYWORDS = ['月', '花', '风', '鸟', '山', '水'];
function buildFeihuaItems(): QuizItem[] {
  const allLines = POEMS.flatMap((p) => p.lines);
  const items: QuizItem[] = [];
  for (const kw of FEIHUA_KEYWORDS) {
    const withKw = allLines.filter((l) => l.includes(kw));
    const without = shuffle(allLines.filter((l) => !l.includes(kw)));
    if (withKw.length === 0) continue;
    withKw.slice(0, 3).forEach((correct) => {
      const distractors = without.slice(0, 3);
      items.push({
        prompt: (
          <span>
            哪句诗里有「<b className="text-rose-600">{kw}</b>」字？
          </span>
        ),
        speak: `哪句诗里有${kw}字`,
        options: shuffle([correct, ...distractors]),
        answer: correct,
        kind: '飞花令',
      });
    });
  }
  return items;
}

/* ---------- 父组件：三个标签页 ---------- */
type Tab = 'picture' | 'order' | 'feihua';
const TABS: { key: Tab; label: string; emoji: string }[] = [
  { key: 'picture', label: '诗中有画', emoji: '🖼️' },
  { key: 'order', label: '诗句排序', emoji: '🔢' },
  { key: 'feihua', label: '飞花令', emoji: '🌸' },
];

export function PoemFunModule() {
  const [tab, setTab] = useState<Tab>('picture');
  const pictureItems = useMemo(() => buildPictureItems(), []);
  const feihuaItems = useMemo(() => buildFeihuaItems(), []);

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 bg-gradient-to-br from-moko-purple to-moko-pink text-white shadow-lg text-center">
        <div className="text-4xl mb-1">🌙✨</div>
        <h2 className="text-2xl font-black">古诗趣味游乐场</h2>
        <p className="text-sm opacity-90 mt-1">
          希望萌可：古诗也能很好玩 —— 配画、排序、飞花令，样样都行！
        </p>
      </div>

      <div className="flex gap-2 justify-center">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-full font-bold text-sm active:scale-95 transition ${
              tab === t.key
                ? 'bg-purple-600 text-white shadow'
                : 'bg-white text-violet-900 border-2 border-moko-violet/30'
            }`}
          >
            {t.emoji} {t.label}
          </button>
        ))}
      </div>

      {tab === 'picture' && (
        <StudyQuiz
          items={pictureItems}
          subject="语文"
          color="bg-moko-purple"
          textColor="text-violet-900"
          autoSpeak="zh"
          moduleKey="poem-fun"
          variant="picture"
          roundSize={6}
        />
      )}
      {/* 诗句排序：题面给出已排好的前几句，孩子从剩下的句子里点下一句。
          出题、对错、算星全部由服务端 /api/module-progress/{run,answer} 决定，
          客户端不再自报星级（原 LineOrder 的 record() 已移除）。 */}
      {tab === 'order' && (
        <StudyQuiz
          items={[]}
          subject="语文"
          color="bg-moko-purple"
          textColor="text-violet-900"
          autoSpeak="zh"
          moduleKey="poem-fun"
          variant="order"
          roundSize={6}
        />
      )}
      {tab === 'feihua' && (
        <StudyQuiz
          items={feihuaItems}
          subject="语文"
          color="bg-moko-purple"
          textColor="text-violet-900"
          autoSpeak="zh"
          moduleKey="poem-fun"
          variant="feihua"
          roundSize={8}
        />
      )}
    </div>
  );
}
