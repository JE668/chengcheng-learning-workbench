'use client';

import { useState, useSyncExternalStore } from 'react';
import {
  LESSONS,
  PIECE_GUIDE,
  PUZZLES,
  UNITS,
  lessonsOf,
  type UnitKey,
} from '@/lib/xiangqi/lessons';
import {
  doneCount,
  getProgressServerSnapshot,
  getProgressSnapshot,
  handCount,
  markLessonDone,
  markPuzzleSolved,
  subscribeProgress,
} from '@/lib/xiangqi/progress';
import { ENDGAMES, endgameById } from '@/lib/xiangqi/endgames';
import { sfxClick } from '@/lib/sfx';
import { QuestScene } from '@/components/pinyin-quest/QuestScene';
import EndgameView from './EndgameView';
import LessonView from './LessonView';
import PuzzleView from './PuzzleView';

type Open =
  { kind: 'lesson'; id: string } | { kind: 'puzzle'; id: string } | { kind: 'endgame'; id: string };

/**
 * 象棋学堂首页：五个单元 tab + 课表 + 杀法闯关。
 *
 * 进度从 localStorage 来（useSyncExternalStore），首帧是空进度，所以 SSR 与客户端首帧一致。
 * 课/题用 key={id} 重挂载来重置内部状态——不用 useEffect 里 setState，避免 lint 预算超标。
 */
export default function XiangqiStudio() {
  const progress = useSyncExternalStore(
    subscribeProgress,
    getProgressSnapshot,
    getProgressServerSnapshot
  );
  const [unit, setUnit] = useState<UnitKey>('basics');
  const [open, setOpen] = useState<Open | null>(null);

  if (open) {
    const lesson = open.kind === 'lesson' ? LESSONS.find((l) => l.id === open.id) : undefined;
    if (lesson) {
      return (
        <QuestScene tone="amber" testid="xq-studio">
          <LessonView
            key={lesson.id}
            lesson={lesson}
            onBack={() => setOpen(null)}
            onDone={(hand) => {
              markLessonDone(lesson.id, hand);
              setOpen(null);
            }}
          />
        </QuestScene>
      );
    }
    const puzzle = open.kind === 'puzzle' ? PUZZLES.find((p) => p.id === open.id) : undefined;
    if (puzzle) {
      return (
        <QuestScene tone="amber" testid="xq-studio">
          <PuzzleView
            key={puzzle.id}
            puzzle={puzzle}
            onBack={() => setOpen(null)}
            onSolved={(hand) => markPuzzleSolved(puzzle.id, hand)}
          />
        </QuestScene>
      );
    }

    const eg = open.kind === 'endgame' ? endgameById(open.id) : undefined;
    if (eg) {
      const idx = ENDGAMES.findIndex((e) => e.id === eg.id);
      const next = ENDGAMES[idx + 1];
      return (
        <QuestScene tone="amber" testid="xq-studio">
          <EndgameView
            key={eg.id}
            endgame={eg}
            onBack={() => setOpen(null)}
            onWin={(hand) => markPuzzleSolved(eg.id, hand)}
            onNext={next ? () => setOpen({ kind: 'endgame', id: next.id }) : undefined}
          />
        </QuestScene>
      );
    }
  }

  return (
    <QuestScene tone="amber" testid="xq-studio">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-base font-black md:text-lg">🀄 象棋学堂</h2>
        <span className="flex items-center gap-1.5">
          <span className="rounded-xl bg-black/25 px-2 py-1 text-xs font-black tabular-nums text-white/70">
            {doneCount(progress)} / {LESSONS.length + PUZZLES.length + ENDGAMES.length}
          </span>
          <span
            data-testid="xq-hands"
            className="rounded-xl bg-black/25 px-2 py-1 text-xs font-black tabular-nums text-[#ffe9a8]"
          >
            亲手 {handCount(progress)}
          </span>
        </span>
      </div>
      <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
        {UNITS.map((u) => (
          <button
            key={u.key}
            type="button"
            data-testid={'xq-unit-' + u.key}
            data-active={unit === u.key ? 'true' : undefined}
            onClick={() => {
              sfxClick();
              setUnit(u.key);
            }}
            className={
              'shrink-0 rounded-xl px-3 py-1.5 text-xs font-black transition ' +
              (unit === u.key
                ? 'bg-[#ffe9a8] text-[#3a2408] shadow-[0_3px_0_#8a5a2d]'
                : 'bg-white/12 text-white/75 ring-1 ring-white/20 active:scale-95')
            }
          >
            {u.icon} {u.title}
          </button>
        ))}
      </div>
      <p className="mb-2 text-xs font-bold text-white/60">
        {UNITS.find((u) => u.key === unit)?.desc}
      </p>
      {unit === 'basics' ? (
        <div className="mb-1 flex items-baseline gap-1.5">
          <span className="text-[11px] font-black text-white/75">🧩 棋子图鉴</span>
          <span className="text-[10px] font-bold text-white/45">点一张，直接看它怎么走</span>
        </div>
      ) : null}
      {unit === 'basics' ? (
        <div data-testid="xq-guide" className="mb-2 flex gap-2 overflow-x-auto pb-1">
          {PIECE_GUIDE.map((g) => {
            const learned = progress.lessons.includes(g.lessonId);
            const hand = progress.hands.includes(g.lessonId);
            return (
              <button
                key={g.key}
                type="button"
                data-testid={'xq-guide-' + g.key}
                data-done={learned ? 'true' : 'false'}
                data-hand={hand ? 'true' : 'false'}
                onClick={() => {
                  sfxClick();
                  setOpen({ kind: 'lesson', id: g.lessonId });
                }}
                className="flex w-[9.5rem] shrink-0 flex-col gap-1 rounded-2xl bg-white/10 p-2 text-left ring-1 ring-white/15 transition active:scale-95"
              >
                <div className="flex items-center gap-1.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#ffe9a8] text-sm font-black text-[#7a2a12] shadow-[0_2px_0_#8a5a2d]">
                    {g.glyph}
                  </span>
                  <span className="truncate text-xs font-black text-white/90">
                    {g.name}
                    {learned ? (hand ? ' ✓✓' : ' ✓') : ''}
                  </span>
                </div>
                <span className="text-[11px] font-bold leading-snug text-white/65">{g.move}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {lessonsOf(unit).map((l) => {
          const learned = progress.lessons.includes(l.id);
          const hand = progress.hands.includes(l.id);
          return (
            <button
              key={l.id}
              type="button"
              data-testid={'xq-item-' + l.id}
              data-done={learned ? 'true' : 'false'}
              data-hand={hand ? 'true' : 'false'}
              onClick={() => {
                sfxClick();
                setOpen({ kind: 'lesson', id: l.id });
              }}
              className="flex flex-col gap-1 rounded-2xl bg-[#fff4dc] p-3 text-left text-[#2a1a3a] shadow-[0_4px_0_rgba(0,0,0,0.35)] transition active:translate-y-[2px] active:shadow-none"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black">{l.title}</span>
                <span className="shrink-0 rounded-lg bg-black/10 px-1.5 py-0.5 text-[10px] font-black text-[#7a4a1d]">
                  {learned ? (hand ? '亲手 ✓✓' : '看答案 ✓') : l.tag}
                </span>
              </div>
              <span className="text-xs font-bold leading-relaxed text-[#5a3a1a]">{l.summary}</span>
            </button>
          );
        })}
      </div>
      <div className="mb-1 mt-3 text-xs font-black text-white/70">⚔️ 杀法闯关</div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {PUZZLES.map((p) => {
          const solved = progress.puzzles.includes(p.id);
          const hand = progress.hands.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              data-testid={'xq-puzzle-' + p.id}
              data-done={solved ? 'true' : 'false'}
              data-hand={hand ? 'true' : 'false'}
              onClick={() => {
                sfxClick();
                setOpen({ kind: 'puzzle', id: p.id });
              }}
              className={
                'flex flex-col gap-1 rounded-2xl p-3 text-left shadow-[0_4px_0_rgba(0,0,0,0.35)] transition active:translate-y-[2px] active:shadow-none ' +
                (solved
                  ? 'bg-emerald-100 text-emerald-950'
                  : 'bg-white/10 text-white/85 ring-1 ring-white/20')
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black">{p.title}</span>
                <span className="shrink-0 rounded-lg bg-black/15 px-1.5 py-0.5 text-[10px] font-black">
                  {solved ? (hand ? '亲手 ✓✓' : '看答案 ✓') : p.tag}
                </span>
              </div>
              <span className="text-xs font-bold leading-relaxed opacity-80">{p.summary}</span>
            </button>
          );
        })}
      </div>
      <div className="mb-1 mt-3 text-xs font-black text-white/70">🐲 和萌可下残局</div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ENDGAMES.map((e) => {
          const won = progress.puzzles.includes(e.id);
          const hand = progress.hands.includes(e.id);
          return (
            <button
              key={e.id}
              type="button"
              data-testid={'xq-endgame-card-' + e.id}
              data-done={won ? 'true' : 'false'}
              data-hand={hand ? 'true' : 'false'}
              onClick={() => {
                sfxClick();
                setOpen({ kind: 'endgame', id: e.id });
              }}
              className={
                'flex flex-col gap-1 rounded-2xl p-3 text-left shadow-[0_4px_0_rgba(0,0,0,0.35)] transition active:translate-y-[2px] active:shadow-none ' +
                (won
                  ? 'bg-emerald-100 text-emerald-950'
                  : 'bg-white/10 text-white/85 ring-1 ring-white/20')
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black">{e.title}</span>
                <span className="shrink-0 rounded-lg bg-black/15 px-1.5 py-0.5 text-[10px] font-black">
                  {won ? (hand ? '亲手 ✓✓' : '看提示 ✓') : e.tag}
                </span>
              </div>
              <span className="text-xs font-bold leading-relaxed opacity-80">{e.desc}</span>
              <span className="text-[10px] font-bold opacity-60">上限 {e.goal} 步 · 你执红</span>
            </button>
          );
        })}
      </div>
    </QuestScene>
  );
}
