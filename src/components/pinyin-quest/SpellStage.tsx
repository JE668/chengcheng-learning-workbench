'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClayCard } from '@/components/design-system';
import { GaHud } from '@/components/games/GaHud';
import { makeRng } from '@/lib/ga-engine';
import { speakPinyin } from '@/lib/speak';
import { sfxCorrect, sfxWrong, sfxClick, sfxStar } from '@/lib/sfx';
import {
  buildSpellQuestions,
  judgeSpell,
  TONE_NAMES,
  TONE_SYMBOLS,
  matchSpoken,
  spokenHint,
  type StageReport,
  type Tone,
} from '@/lib/pinyin-quest/rules';
import { useSpeechToText } from '@/lib/pinyin-quest/recognition';
import type { Paper } from '@/lib/pinyin-quest/data';

type Row = 'initial' | 'final' | 'tone';

/**
 * ② 拼装台：看图 / 看词，把「声母 + 韵母 + 声调」装成音节。
 *
 * 为什么拆成三盘：一年级考卷第二部分考的就是「拼读」——孩子要能指认
 * ‘白云的 bái 由 b + ai + 二声组成’，而不是整体认字。三盘全对才放行，
 * 错哪盘就只清空哪盘，避免重选全部（挫败感最低）。
 */
export default function SpellStage({
  paper,
  seed,
  onDone,
  onExit,
}: {
  paper: Paper;
  seed: number;
  onDone: (report: StageReport) => void;
  onExit: () => void;
}) {
  const questions = useMemo(() => buildSpellQuestions(paper, makeRng(seed)), [paper, seed]);
  const [idx, setIdx] = useState(0);
  const [pick, setPick] = useState<{ initial?: string; final?: string; tone?: Tone }>({});
  const [wrongRows, setWrongRows] = useState<Row[]>([]);
  const [tries, setTries] = useState(0);
  const [solved, setSolved] = useState(false);
  const [spokenOk, setSpokenOk] = useState(false);
  const [battery, setBattery] = useState(4);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [hint, setHint] = useState('');
  const correctRef = useRef(0);
  const mistakesRef = useRef<StageReport['mistakes']>([]);
  const finishedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const mic = useSpeechToText();
  const question = questions[idx];

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const advance = useCallback(() => {
    if (finishedRef.current) return;
    setPick({});
    setWrongRows([]);
    setTries(0);
    setSolved(false);
    setSpokenOk(false);
    setHint('');
    if (idx + 1 >= questions.length) {
      finishedRef.current = true;
      onDone({
        correct: correctRef.current,
        total: questions.length,
        mistakes: mistakesRef.current,
      });
    } else {
      setIdx(idx + 1);
    }
  }, [idx, onDone, questions.length]);

  function check(next: { initial?: string; final?: string; tone?: Tone }) {
    if (!question || solved) return;
    if (next.initial === undefined || next.final === undefined || next.tone === undefined) {
      setPick(next);
      return;
    }
    const result = judgeSpell(
      { initial: next.initial, final: next.final, tone: next.tone },
      question.answer
    );
    setPick(next);
    if (result.ok) {
      correctRef.current += 1;
      setScore((s) => s + 10);
      setBattery((b) => Math.min(4, b + 1));
      setStreak((s) => s + 1);
      setSolved(true);
      setWrongRows([]);
      setHint('拼对啦！' + question.syllable.py + ' 就是「' + question.syllable.han + '」');
      sfxCorrect();
      speakPinyin(question.syllable.py, 0, question.syllable.speak ?? question.syllable.han);
      return;
    }
    setWrongRows(result.wrong);
    setTries((t) => t + 1);
    setBattery((b) => Math.max(0, b - 1));
    setStreak(0);
    sfxWrong();
    const label =
      result.wrong[0] === 'initial' ? '声母' : result.wrong[0] === 'final' ? '韵母' : '声调';
    if (tries + 1 >= 2) {
      // 两次都不对：记错、亮答案、走人（不在同一题上耗到孩子烦）
      mistakesRef.current.push({
        pair: '拼' + question.answer.initial + question.answer.final,
        shown: [next.initial, next.final, TONE_SYMBOLS[next.tone]].join(''),
        answer: question.syllable.py,
      });
      setSolved(true);
      setHint('正确答案是 ' + question.syllable.py + ' ，听一听再跟读一遍');
      speakPinyin(question.syllable.py, 0, question.syllable.speak ?? question.syllable.han);
      timerRef.current = window.setTimeout(advance, 1400);
      return;
    }
    setHint(label + '再想想～只重选这一个盘就行');
    setPick((p) => {
      const clean = { ...p };
      for (const row of result.wrong) delete clean[row];
      return clean;
    });
  }

  async function readAloud() {
    if (!question) return;
    const outcome = await mic.listen();
    if (!outcome.text) {
      setHint(spokenHint(outcome.text, question.han));
      return;
    }
    const match = matchSpoken(outcome.text, question.han, 'word');
    if (match.ok) {
      setSpokenOk(true);
      setHint('读得真准！「' + question.han + '」过关 🎤');
      sfxStar();
    } else {
      setHint(spokenHint(outcome.text, question.han));
    }
  }

  if (!question) return null;

  const toneOptions: Tone[] = [1, 2, 3, 4, 0];
  const rows: { key: Row; label: string; options: string[] }[] = [
    { key: 'initial', label: '声母', options: question.initialOptions },
    { key: 'final', label: '韵母', options: question.finalOptions },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            sfxClick();
            onExit();
          }}
          className="rounded-xl px-3 py-2 text-sm font-bold text-violet-700 hover:bg-violet-100"
        >
          ← 返回
        </button>
        <h2 className="text-base font-black text-violet-900 md:text-lg">拼装台 · {paper.title}</h2>
        <span className="text-sm font-bold text-gray-500">
          {idx + 1}/{questions.length}
        </span>
      </div>

      <GaHud
        battery={battery}
        maxBattery={4}
        score={score}
        streak={streak}
        extra={question.syllable.py}
      />

      <ClayCard theme="gold" surface className="p-5">
        <div className="mb-4 flex items-center gap-4">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white text-5xl shadow-inner">
            {question.emoji ?? question.han.charAt(0)}
          </div>
          <div>
            <p className="text-3xl font-black text-amber-900">{question.han}</p>
            <p className="text-sm font-bold text-amber-700">拼一拼：{question.syllable.py}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              sfxClick();
              speakPinyin(
                question.syllable.py,
                0,
                question.syllable.speak ?? question.syllable.han
              );
            }}
            className="ml-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500 text-2xl text-white shadow-md active:scale-95"
            aria-label="听一听这个音节"
          >
            🔊
          </button>
        </div>

        <div className="space-y-3">
          {rows.map((row) => (
            <div key={row.key}>
              <p className="mb-1 text-xs font-bold text-amber-800">{row.label}</p>
              <div className="flex flex-wrap gap-2">
                {row.options.map((option) => {
                  const active = pick[row.key] === option;
                  const bad = wrongRows.includes(row.key) && active === false;
                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={solved}
                      onClick={() => {
                        sfxClick();
                        check({ ...pick, [row.key]: option });
                      }}
                      className={[
                        'min-w-[64px] rounded-2xl px-4 py-3 text-xl font-black transition',
                        active
                          ? 'bg-amber-500 text-white shadow-md'
                          : bad
                            ? 'bg-white text-amber-900 opacity-60'
                            : 'bg-white text-amber-900 shadow-sm hover:bg-amber-50 active:scale-95',
                      ].join(' ')}
                    >
                      {option || '——'}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div>
            <p className="mb-1 text-xs font-bold text-amber-800">声调</p>
            <div className="flex flex-wrap gap-2">
              {toneOptions.map((tone) => {
                const active = pick.tone === tone;
                const bad = wrongRows.includes('tone') && !active;
                return (
                  <button
                    key={tone}
                    type="button"
                    disabled={solved}
                    onClick={() => {
                      sfxClick();
                      check({ ...pick, tone });
                    }}
                    className={[
                      'rounded-2xl px-4 py-3 text-base font-black transition',
                      active
                        ? 'bg-amber-500 text-white shadow-md'
                        : bad
                          ? 'bg-white text-amber-900 opacity-60'
                          : 'bg-white text-amber-900 shadow-sm hover:bg-amber-50 active:scale-95',
                    ].join(' ')}
                  >
                    <span className="mr-1 text-xl">{TONE_SYMBOLS[tone] || '·'}</span>
                    {TONE_NAMES[tone]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <p className="mt-4 min-h-[22px] text-sm font-bold text-amber-800" aria-live="polite">
          {hint || '三个盘都选好，就自动判分'}
        </p>

        {solved && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={readAloud}
              disabled={mic.busy || spokenOk}
              className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white shadow disabled:opacity-60"
            >
              {mic.busy ? '🎤 正在听…' : spokenOk ? '🎤 已读到' : '🎤 读一遍（自动判对错）'}
            </button>
            <button
              type="button"
              onClick={() => {
                sfxClick();
                advance();
              }}
              className="rounded-xl bg-amber-700 px-4 py-2 text-sm font-bold text-white shadow"
            >
              {idx + 1 >= questions.length ? '完成这一关' : '下一个词 →'}
            </button>
          </div>
        )}
      </ClayCard>

      <p className="mt-3 text-center text-xs text-gray-500">
        声调按 ˉ ˊ ˇ ˋ 选；「子、朵」这类轻声选「轻声」。
      </p>
    </div>
  );
}
