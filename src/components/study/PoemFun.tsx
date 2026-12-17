'use client';

import { useMemo, useRef, useState } from 'react';

import { POEMS, POEM_PICTURE_Q, type PoemItem } from '@/lib/study-data/poems';

import { StudyQuiz, type QuizItem } from './StudyQuiz';
import { useModuleProgress } from '@/lib/module-progress';
import { speakZh, praise } from '@/lib/speak';
import { useMountEffect } from '@/lib/use-mount-effect';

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

/* ---------- 诗句排序 ---------- */
function LineOrder() {
  const { record } = useModuleProgress('chinese', 'poem-fun');
  const correctRef = useRef(0);
  // ⚠️ 首帧必须**确定**：这个组件会被 SSR，若初始化器里就 Math.random()，
  // 服务端 HTML 与客户端首帧会选中不同的诗，React 会报 hydration 不匹配并丢弃子树重渲染。
  // 按项目既有约定：首帧取固定值，挂载后再随机换一首。
  const [poem, setPoem] = useState<PoemItem>(() => POEMS[0]);
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<'idle' | 'right' | 'wrong'>('idle');
  const scrambled = useMemo(() => shuffle(poem.lines.map((_, i) => i)), [poem]);

  // 挂载后换一首随机的（此时已不参与 SSR，不会造成 hydration 不一致）
  useMountEffect(() => {
    setPoem(POEMS[Math.floor(Math.random() * POEMS.length)]);
  });

  function tapLine(origIdx: number) {
    if (result !== 'idle') return;
    if (selected.includes(origIdx)) return;
    setSelected((s) => [...s, origIdx]);
  }
  function tapSelected(pos: number) {
    if (result !== 'idle') return;
    setSelected((s) => s.filter((_, i) => i !== pos));
  }
  function check() {
    const made = selected.map((i) => poem.lines[i]).join('');
    const target = poem.lines.join('');
    const ok = made === target;
    setResult(ok ? 'right' : 'wrong');
    if (ok) {
      // 先读诗，读完再夸——避免两条语音叠加
      if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
      speakZh(target, 0.6);
      // 延迟 2.5 秒再夸（等诗读完），不再和读诗叠加
      setTimeout(() => praise(), 2500);
      correctRef.current += 1;
      record(Math.min(3, Math.ceil(correctRef.current / 2)));
      setTimeout(() => {
        if (typeof window !== 'undefined' && window.speechSynthesis)
          window.speechSynthesis.cancel();
        setResult('idle');
        setSelected([]);
        setPoem(POEMS[Math.floor(Math.random() * POEMS.length)]);
      }, 3500);
    } else {
      speakZh('再排一排，看看顺序对不对～');
      setTimeout(() => {
        setResult('idle');
        setSelected([]);
      }, 2000);
    }
  }

  return (
    <div className="rounded-2xl p-5 bg-white shadow-lg border-2 border-moko-pink/20">
      <p className="text-gray-600 mb-1">🔢 把诗句按正确的顺序点出来，连成一首完整的诗！</p>
      <p className="text-xs text-violet-900 font-bold mb-3">
        《{poem.title}》· {poem.author}
      </p>
      <div className="min-h-[64px] rounded-2xl bg-moko-pink/10 border-2 border-dashed border-moko-pink/40 p-3 flex flex-col gap-1 justify-center">
        {selected.length === 0 ? (
          <span className="text-gray-500 text-sm text-center">点下面的诗句，排到这里～</span>
        ) : (
          selected.map((origIdx, pos) => (
            <button
              key={pos}
              onClick={() => tapSelected(pos)}
              className="text-left px-3 py-1.5 rounded-xl bg-rose-600 text-white font-medium shadow active:scale-95 transition"
            >
              {poem.lines[origIdx]}
            </button>
          ))
        )}
      </div>
      <div className="grid gap-2 mt-4">
        {scrambled.map((origIdx) => {
          const used = selected.includes(origIdx);
          return (
            <button
              key={origIdx}
              disabled={used || result !== 'idle'}
              onClick={() => tapLine(origIdx)}
              className={`py-2.5 rounded-xl font-medium shadow active:scale-95 transition ${
                used
                  ? 'bg-gray-100 text-gray-500'
                  : 'bg-white text-violet-900 border-2 border-moko-violet'
              }`}
            >
              {poem.lines[origIdx]}
            </button>
          );
        })}
      </div>
      <div className="flex justify-center mt-4 gap-3">
        <button
          onClick={() => setSelected([])}
          disabled={result !== 'idle'}
          className="px-4 py-2 rounded-full bg-gray-100 text-gray-600 font-bold text-sm active:scale-95 transition"
        >
          🧼 重排
        </button>
        <button
          onClick={check}
          disabled={selected.length === 0 || result !== 'idle'}
          className="px-6 py-2 rounded-full bg-pink-600 text-white font-bold text-sm active:scale-95 transition disabled:opacity-50"
        >
          ✅ 检查
        </button>
      </div>
      {result !== 'idle' && (
        <p
          className={`text-center mt-3 font-bold ${result === 'right' ? 'text-green-600' : 'text-red-500'}`}
        >
          {result === 'right' ? '🎉 排对啦，真会读诗！' : '💡 顺序还不对，再试试～'}
        </p>
      )}
    </div>
  );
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
      {tab === 'order' && <LineOrder />}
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
