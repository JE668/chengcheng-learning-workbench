'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';

import { CHARACTERS } from '@/lib/study-data/characters';
import { POEMS } from '@/lib/study-data/poems';

import { speakZh, praise } from '@/lib/speak';
import { trackActivity } from '@/lib/activity';
import { useModuleProgress } from '@/lib/module-progress';
import { makeRng } from '@/lib/ga-engine';
import { ModuleStars } from '@/components/study/ModuleStars';
import { FeltCard } from '@/components/design-system';

const PUNCT = new Set(['，', '。', '？', '！', '、', '；', '：', '“', '”', '《', '》']);

type Token =
  | { kind: 'punct'; text: string }
  | { kind: 'char'; text: string }
  | { kind: 'blank'; expected: string; slot: number };

function buildLines(poemLines: string[]): Token[][] {
  const lines: Token[][] = [];
  let slot = 0;
  for (const line of poemLines) {
    const chars = line.split('');
    const letters = chars.filter((c) => !PUNCT.has(c));
    const total = letters.length;
    let letterSeen = 0;
    const tokens: Token[] = [];
    for (const c of chars) {
      if (PUNCT.has(c)) {
        tokens.push({ kind: 'punct', text: c });
        continue;
      }
      letterSeen += 1;
      // 每行至少藏 1 个；其余每 3 个藏 1 个（但不藏最后一个字，便于押韵记忆）
      const hide = letterSeen === 1 || (letterSeen % 3 === 0 && letterSeen < total);
      if (hide) {
        tokens.push({ kind: 'blank', expected: c, slot });
        slot += 1;
      } else {
        tokens.push({ kind: 'char', text: c });
      }
    }
    lines.push(tokens);
  }
  return lines;
}

function pickDistractors(blanks: string[], n: number): string[] {
  const used = new Set(blanks);
  const pool = CHARACTERS.map((c) => c.char).filter((c) => !used.has(c));
  const out: string[] = [];
  let i = 3;
  while (out.length < n && i < pool.length) {
    out.push(pool[i % pool.length]);
    i += 7;
  }
  return out;
}

export default function PoemFillPage() {
  const [pIdx, setPIdx] = useState(0);
  const poem = POEMS[pIdx];
  // 古诗填空（poem-fill）关卡进度：每首填对记 3 星，让孩子看到累计星星
  const { record: recordPoemFill } = useModuleProgress('chinese', 'poem-fill');

  const lines = useMemo(() => buildLines(poem.lines), [poem]);
  const blankCount = useMemo(() => lines.flat().filter((t) => t.kind === 'blank').length, [lines]);
  const blanks = useMemo(
    () =>
      lines
        .flat()
        .filter((t): t is Extract<Token, { kind: 'blank' }> => t.kind === 'blank')
        .map((t) => t.expected),
    [lines]
  );

  const [slots, setSlots] = useState<(string | null)[]>(() => Array(blankCount).fill(null));
  const [wrongSlot, setWrongSlot] = useState<number | null>(null);
  const [consumed, setConsumed] = useState<Set<number>>(new Set());
  const [solved, setSolved] = useState(false);

  // 候选字卡顺序：必须用确定性种子洗牌。旧实现用 Math.random()，SSR 与客户端首帧
  // 洗出不同顺序 → React #418（hydration 文本不一致，只在线上/生产暴露）。
  // 种子由诗的内容派生：同一首诗每次进入顺序一致，换诗即换顺序。
  const candidates = useMemo(() => {
    const seed = [...poem.lines.join('')].reduce(
      (acc, ch) => acc * 31 + ch.charCodeAt(0),
      pIdx + 11
    );
    const rng = makeRng(seed);
    return rng.shuffle([...blanks, ...pickDistractors(blanks, Math.min(3, blanks.length))]);
  }, [blanks, poem.lines, pIdx]);

  const reset = useCallback(() => {
    setSlots(Array(blankCount).fill(null));
    setConsumed(new Set());
    setWrongSlot(null);
    setSolved(false);
  }, [blankCount]);

  const gotoPoem = (i: number) => {
    // 按目标诗的空格数重置——用当前 blankCount 是 stale state：
    // POEMS 各诗空格数不同（8/12/14），从少切到多会提前判定完成、
    // 从多切到少则永远凑不满、卡死无法得星。
    const targetLines = buildLines(POEMS[i].lines);
    const targetBlanks = targetLines
      .flat()
      .filter((t): t is Extract<Token, { kind: 'blank' }> => t.kind === 'blank')
      .map((t) => t.expected);
    setPIdx(i);
    setSlots(Array(targetBlanks.length).fill(null));
    setConsumed(new Set());
    setWrongSlot(null);
    setSolved(false);
  };

  const nextPoem = () => gotoPoem((pIdx + 1) % POEMS.length);
  const prevPoem = () => gotoPoem((pIdx - 1 + POEMS.length) % POEMS.length);

  const tapCard = (cardIdx: number, char: string) => {
    if (consumed.has(cardIdx) || solved) return;
    const slotIdx = slots.findIndex((s) => s === null);
    if (slotIdx === -1) return;
    const expected = blanks[slotIdx];
    if (char === expected) {
      const ns = [...slots];
      ns[slotIdx] = char;
      setSlots(ns);
      setConsumed((prev) => new Set(prev).add(cardIdx));
      if (ns.every((s) => s !== null)) {
        setSolved(true);
        recordPoemFill(3);
        trackActivity('poem');
        setTimeout(() => speakZh(poem.lines.join(''), 0.7), 500);
        setTimeout(() => praise(), 1200);
      }
    } else {
      setWrongSlot(slotIdx);
      setTimeout(() => setWrongSlot(null), 700);
    }
  };

  const readAll = () => speakZh(poem.lines.join(''), 0.7);

  return (
    <div className="max-w-3xl mx-auto fade-up">
      <Link href="/study" className="text-[#5b4032] font-black no-underline">
        ‹ 返回学习城堡
      </Link>
      <div className="flex items-center justify-between mt-2 mb-1">
        <h1 className="page-title">古诗填空背诵 📜</h1>
        <ModuleStars subject="chinese" moduleKey="poem-fill" />
      </div>
      <p className="text-[#6b5040] mb-4">
        把缺少的字从下方字卡里点出来补上，全部填对就能听萌可念整首诗啦！
      </p>

      <FeltCard theme="gold" className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-2xl font-black text-[#5b4032]">{poem.title}</h2>
            <p className="text-sm text-[#6b5040]">〔{poem.author}〕</p>
          </div>
          <button
            onClick={readAll}
            className="rounded-2xl px-4 py-2 bg-moko-gold text-amber-950 font-black shadow hover:scale-105 transition text-sm"
          >
            🔊 朗读全诗
          </button>
        </div>

        <div className="space-y-3 text-2xl leading-relaxed font-bold tracking-wide">
          {lines.map((toks, li) => (
            <div key={li} className="flex flex-wrap items-end gap-1">
              {toks.map((t, ci) => {
                if (t.kind === 'punct')
                  return (
                    <span key={ci} className="text-[#6b5040] mx-0.5">
                      {t.text}
                    </span>
                  );
                if (t.kind === 'char')
                  return (
                    <span key={ci} className="text-[#5b4032]">
                      {t.text}
                    </span>
                  );
                const filled = slots[t.slot];
                const isWrong = wrongSlot === t.slot;
                return (
                  <span
                    key={ci}
                    className={`inline-flex items-center justify-center w-9 h-10 rounded-lg border-2 mx-0.5 ${
                      isWrong
                        ? 'border-moko-pink bg-moko-pink/15 text-[#b0523a]'
                        : filled
                          ? 'border-moko-cyan bg-moko-cyan/10 text-[#5b4032]'
                          : 'border-dashed border-[#ecd6c1] text-[#6b5040]'
                    }`}
                  >
                    {filled ?? '＿'}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </FeltCard>

      {solved && (
        <FeltCard theme="gold" className="p-4 text-center">
          <div className="text-4xl mb-1">🎉🌟🎉</div>
          <p className="text-[#5b4032] font-black">
            太棒啦！这首诗你填对啦，跟着萌可一起背一遍吧～
          </p>
        </FeltCard>
      )}

      <FeltCard className="mt-5 p-5" theme="purple">
        <h3 className="text-lg font-black text-[#5b4032] mb-3">🔤 字卡（点一点补到上面）</h3>
        <div className="flex flex-wrap gap-3">
          {candidates.map((c, ci) => (
            <button
              key={ci}
              disabled={consumed.has(ci) || solved}
              onClick={() => tapCard(ci, c)}
              className={`w-14 h-14 rounded-2xl text-2xl font-black shadow transition ${
                consumed.has(ci) || solved
                  ? 'bg-[#f6e7d6] text-[#6b5040]'
                  : 'bg-moko-cyan/15 text-[#5b4032] hover:scale-110 active:scale-95'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="mt-4 flex gap-3">
          <button
            onClick={reset}
            className="rounded-2xl px-5 py-2 bg-[#f0e2d3] text-[#5b4032] font-black shadow hover:scale-105 transition"
          >
            🧽 重填
          </button>
          <button
            onClick={prevPoem}
            className="rounded-2xl px-5 py-2 bg-moko-yellow text-amber-950 font-black shadow hover:scale-105 transition"
          >
            ‹ 上一首
          </button>
          <button
            onClick={nextPoem}
            className="rounded-2xl px-5 py-2 bg-[#b0523a] text-white font-black shadow hover:scale-105 transition"
          >
            下一首 ›
          </button>
        </div>

        <div className="mt-5 p-5">
          <h3 className="text-lg font-black text-[#5b4032] mb-3">💡 背诵小帮手</h3>
          <ul className="text-[#6b5040] text-sm space-y-1 list-disc list-inside">
            <li>先点「朗读全诗」听两遍，脑子里有画面再填空更容易。</li>
            <li>点错的字卡会变红一下，别急，换一张试试。</li>
            <li>填对全部空后，跟着萌可大声背出来，比死记硬背记得牢。</li>
          </ul>
        </div>
      </FeltCard>
    </div>
  );
}
