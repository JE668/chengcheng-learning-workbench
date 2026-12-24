'use client';

import { useMemo, useState } from 'react';
import { sfxClick } from '@/lib/sfx';

interface PinyinBlocksProps {
  /** 题面给出的声母，例如 'b' */
  init: string;
  /** 题面给出的带调韵母，例如 'ǎ' */
  final: string;
  /** 四个候选音节，拼出来的音节能对上其中哪个就交哪个 */
  options: readonly string[];
  locked?: boolean;
  /** 合成一个真实存在的音节后回传完整拼音（例如 'bǎ'） */
  onAnswer: (text: string) => void;
}

/** 干扰声母池：都是孩子学过的常见声母，拼错也不会拼出怪东西 */
const INIT_POOL = [
  'b',
  'p',
  'm',
  'f',
  'd',
  't',
  'n',
  'l',
  'g',
  'k',
  'h',
  'j',
  'q',
  'x',
  'zh',
  'ch',
  'sh',
  'r',
  'z',
  'c',
  's',
  'y',
  'w',
];

/** 由题面文本算一个稳定的种子：同一道题永远同一套积木（SSR 与客户端首帧一致） */
function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickDistractors(
  pool: readonly string[],
  avoid: string,
  count: number,
  seed: number
): string[] {
  const rest = pool.filter((item) => item !== avoid);
  if (rest.length <= count) return rest.slice();
  const out: string[] = [];
  let cursor = seed % rest.length;
  while (out.length < count) {
    const candidate = rest[cursor % rest.length];
    if (!out.includes(candidate)) out.push(candidate);
    cursor += 7;
  }
  return out;
}

/**
 * 拼音积木台：声母块与带调韵母块摊在台面上，孩子各挑一块塞进合成槽。
 * 两块一凑就自动判定 —— 拼出来正好是某个候选音节才交给老师，
 * 拼成汉语里没有的音节（比如 zh + ǎ 拼不出的组合）会把积木弹回来，不扣电。
 */
export function PinyinBlocks({
  init,
  final,
  options,
  locked = false,
  onAnswer,
}: PinyinBlocksProps) {
  const seed = useMemo(() => seedOf(init + '|' + final), [init, final]);
  const initials = useMemo(
    () => [init, ...pickDistractors(INIT_POOL, init, 2, seed)].sort(() => 0),
    [init, seed]
  );
  const finals = useMemo(() => {
    const others = options.map((o) => o.slice(init.length)).filter((f) => f && f !== final);
    const pool = Array.from(new Set([final, ...others]));
    return pool.length > 1
      ? pool
      : [final, ...pickDistractors(['ā', 'á', 'ǎ', 'à'], final, 1, seed)];
  }, [final, init, options, seed]);
  const [pickInit, setPickInit] = useState<string | null>(null);
  const [pickFinal, setPickFinal] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [tip, setTip] = useState('先挑一个声母，再挑一个带调的韵母。');

  const reset = () => {
    setPickInit(null);
    setPickFinal(null);
  };

  const settle = (a: string | null, b: string | null) => {
    if (!a || !b) return;
    const text = a + b;
    if (options.includes(text)) {
      setTip('拼出来了：' + text);
      onAnswer(text);
      return;
    }
    setShake(true);
    setTip('汉语里没有「' + text + '」这个音节，换一块韵母再试试。');
    window.setTimeout(() => {
      setShake(false);
      reset();
    }, 480);
  };

  const tapInit = (value: string) => {
    if (locked || shake) return;
    try {
      sfxClick();
    } catch {}
    const next = pickInit === value ? null : value;
    setPickInit(next);
    settle(next, pickFinal);
  };

  const tapFinal = (value: string) => {
    if (locked || shake) return;
    try {
      sfxClick();
    } catch {}
    const next = pickFinal === value ? null : value;
    setPickFinal(next);
    settle(pickInit, next);
  };

  const blockCls = (active: boolean) =>
    'h-12 min-w-12 rounded-xl px-3 text-xl font-black shadow transition active:scale-95 ' +
    (active
      ? 'bg-gradient-to-r from-[#f8b27a] to-[#ee8f6b] text-[#4a2c1c] shadow-[0_3px_0_#c97c48]'
      : 'bg-white text-[#5b4032] ring-1 ring-[#ecd6c1]');

  return (
    <div
      data-testid="pinyin-blocks"
      className={
        'mt-3 rounded-2xl bg-[#fdf3e7] p-3 ring-1 ring-[#ecd6c1] ' +
        (shake ? 'animate-[mokoShake_0.4s_ease-in-out]' : '')
      }
    >
      <div className="flex items-center justify-center gap-1.5">
        <span
          data-testid="pb-init-slot"
          data-filled={pickInit ? '1' : '0'}
          className="flex h-12 min-w-12 items-center justify-center rounded-xl border-2 border-dashed border-[#e2c9ae] bg-white/70 px-3 text-xl font-black text-[#4f3a2c]"
        >
          {pickInit ?? '声母'}
        </span>
        <span className="text-xl font-black text-[#b9a795]">＋</span>
        <span
          data-testid="pb-final-slot"
          data-filled={pickFinal ? '1' : '0'}
          className="flex h-12 min-w-12 items-center justify-center rounded-xl border-2 border-dashed border-[#e2c9ae] bg-white/70 px-3 text-xl font-black text-[#4f3a2c]"
        >
          {pickFinal ?? '韵母'}
        </span>
        <span className="text-xl font-black text-[#b9a795]">＝</span>
        <span className="flex h-12 min-w-14 items-center justify-center rounded-xl bg-[#f0e2d3] px-3 text-xl font-black text-[#4f3a2c]">
          {pickInit && pickFinal ? pickInit + pickFinal : '?'}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
        {initials.map((value, index) => (
          <button
            key={'i' + value}
            type="button"
            data-testid={'pb-init-' + index}
            data-letter={value}
            onClick={() => tapInit(value)}
            disabled={locked}
            className={blockCls(pickInit === value)}
          >
            {value}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap justify-center gap-1.5">
        {finals.map((value, index) => (
          <button
            key={'f' + value}
            type="button"
            data-testid={'pb-final-' + index}
            data-letter={value}
            onClick={() => tapFinal(value)}
            disabled={locked}
            className={blockCls(pickFinal === value)}
          >
            {value}
          </button>
        ))}
      </div>
      <p data-testid="pb-tip" className="mt-2 text-center text-xs font-bold text-[#7a5a44]">
        {tip}
      </p>
    </div>
  );
}
