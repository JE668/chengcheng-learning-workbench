'use client';

import { useMemo, useState } from 'react';
import { sfxClick } from '@/lib/sfx';
import { charPool } from '@/lib/game-rules/word-chain';

interface CharHookProps {
  /** 题面词的尾字，已经挂在钩子上 */
  head: string;
  /** 正确答案（两字词），用来挑字块池 */
  correct: string;
  locked?: boolean;
  /** 挂上一个字后回传拼出的词（例如 '风筝'），由游戏自己判对错 */
  onAnswer: (word: string) => void;
}

function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 确定性洗牌：同题同顺序，SSR 与客户端首帧一致 */
function shuffled(items: string[], seed: number): string[] {
  const out = items.slice();
  let s = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * 接龙挂钩：尾字已经挂在钩子左边，右边是空的。
 * 孩子要从字块里挑一个挂上去 —— 挂错就接出一个不成词的组合，自己会掉电。
 * 判断对错仍然交给游戏（和服务端重放同一套规则），机关只负责拼。
 */
export function CharHook({ head, correct, locked = false, onAnswer }: CharHookProps) {
  const blocks = useMemo(
    () => shuffled(charPool(head, correct), seedOf(head + correct)),
    [head, correct]
  );
  const [hung, setHung] = useState<string | null>(null);

  const hang = (char: string) => {
    if (locked || hung) return;
    try {
      sfxClick();
    } catch {}
    setHung(char);
    onAnswer(head + char);
  };

  return (
    <div
      data-testid="char-hook"
      className="mt-3 rounded-2xl bg-violet-50 p-3 ring-1 ring-violet-200"
    >
      <div className="flex items-center justify-center gap-1.5">
        <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-white text-3xl font-black text-violet-900 ring-1 ring-violet-200">
          {head}
        </span>
        <span className="text-xl font-black text-violet-400">→</span>
        <span
          data-testid="hook-slot"
          data-filled={hung ? '1' : '0'}
          className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-dashed border-violet-300 bg-white/70 text-3xl font-black text-violet-900"
        >
          {hung ?? '?'}
        </span>
      </div>
      <p className="mt-1.5 text-center text-xs font-bold text-violet-700">
        挑一个字挂上去，接出一个词
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {blocks.map((char, index) => (
          <button
            key={char}
            type="button"
            data-testid={'hook-char-' + index}
            data-letter={char}
            onClick={() => hang(char)}
            disabled={locked || hung !== null}
            className="h-14 w-14 rounded-xl bg-white text-3xl font-black text-violet-800 shadow ring-1 ring-violet-200 transition active:scale-95 disabled:opacity-40"
          >
            {char}
          </button>
        ))}
      </div>
    </div>
  );
}
