'use client';

import {
  CLOCK_HALF,
  COMPARE_MORE,
  ORDINALS,
  WEEK_CALENDAR,
  WORD_PROBLEMS,
  type OrdinalItem,
} from '@/lib/study-data/math';

import { StudyQuiz, type QuizItem } from './StudyQuiz';
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ========================================================================
 * 数学应用题（20 以内加减）
 * ===================================================================== */
export function MathWordProblemModule() {
  const items: QuizItem[] = WORD_PROBLEMS.map((p) => ({
    prompt: (
      <span>
        {p.emoji} {p.text}
      </span>
    ),
    speak: p.text,
    options: p.options,
    answer: p.answer,
    kind: '应用题',
  }));
  return (
    <StudyQuiz
      items={items}
      subject="数学"
      color="bg-moko-blue"
      textColor="text-[#2f6b8a]"
      autoSpeak="zh"
      moduleKey="word-problem"
    />
  );
}

/* ========================================================================
 * 序数（第1~第N / 排队）
 * ===================================================================== */
export function OrdinalModule() {
  const items: QuizItem[] = ORDINALS.map((o: OrdinalItem) => {
    const ordinals = Array.from({ length: o.row.length }, (_, i) => `第${i + 1}`);
    return {
      prompt: (
        <div className="space-y-3">
          {/* emoji 行 - 不加序号标签，让孩子自己数 */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {o.row.map((e, i) => (
              <span
                key={i}
                className="w-14 h-14 flex items-center justify-center rounded-2xl bg-moko-blue/10 text-3xl shadow-sm"
              >
                {e}
              </span>
            ))}
          </div>
          <div className="font-black text-lg text-[#2f6b8a] text-center">{o.question}</div>
        </div>
      ),
      speak: o.question,
      options: ordinals,
      answer: o.answer,
      kind: '序数',
    };
  });
  return (
    <StudyQuiz
      items={items}
      subject="数学"
      color="bg-moko-blue"
      textColor="text-[#2f6b8a]"
      autoSpeak="zh"
      moduleKey="ordinal"
    />
  );
}

/* ========================================================================
 * 钟表半时（分针指 6）
 * ===================================================================== */
function ClockHalfFace({ hour }: { hour: number }) {
  const cx = 60;
  const cy = 60;
  const hand = (angleDeg: number, len: number, width: number, color: string) => {
    const a = ((angleDeg - 90) * Math.PI) / 180;
    return (
      <line
        x1={cx}
        y1={cy}
        x2={cx + len * Math.cos(a)}
        y2={cy + len * Math.sin(a)}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
      />
    );
  };
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = ((i * 30 - 90) * Math.PI) / 180;
    return (
      <line
        key={i}
        x1={cx + 52 * Math.cos(a)}
        y1={cy + 52 * Math.sin(a)}
        x2={cx + 46 * Math.cos(a)}
        y2={cy + 46 * Math.sin(a)}
        stroke="#94a3b8"
        strokeWidth={2}
      />
    );
  });
  return (
    <svg viewBox="0 0 120 120" className="w-44 h-44 mx-auto">
      <circle cx={cx} cy={cy} r={54} fill="#fff" stroke="#cbd5e1" strokeWidth={3} />
      {ticks}
      {/* 分针指向 6（30 分） */}
      {hand(180, 40, 4, '#334155')}
      {/* 时针在 hour 与 hour+1 之间（半时） */}
      {hand(hour * 30 + 15, 26, 6, '#ef4444')}
      <circle cx={cx} cy={cy} r={4} fill="#334155" />
    </svg>
  );
}

export function ClockHalfModule() {
  const items: QuizItem[] = CLOCK_HALF.map((c) => ({
    prompt: (
      <div className="space-y-3">
        <ClockHalfFace hour={c.hour} />
        <div className="font-black text-[#2f6b55]">现在几点半？</div>
      </div>
    ),
    speak: `现在是${c.label}`,
    options: shuffle(CLOCK_HALF.map((x) => x.label).filter((x) => x !== c.label))
      .slice(0, 3)
      .concat([c.label]),
    answer: c.label,
    kind: '钟表半时',
  }));
  return (
    <StudyQuiz
      items={items}
      subject="数学"
      color="bg-moko-cyan"
      textColor="text-[#2f6b55]"
      autoSpeak="zh"
      moduleKey="clock-half"
      roundSize={6}
    />
  );
}

/* ========================================================================
 * 比轻重 / 比长短
 * ===================================================================== */
export function CompareMoreModule() {
  const items: QuizItem[] = COMPARE_MORE.map((c) => ({
    prompt: (
      <div className="flex items-center justify-center gap-4">
        <span className="text-6xl">{c.a}</span>
        <span className="text-2xl text-[#6b5040]">VS</span>
        <span className="text-6xl">{c.b}</span>
      </div>
    ),
    speak: c.question,
    options: c.options,
    answer: c.answer,
    kind: '比一比',
  }));
  return (
    <StudyQuiz
      items={items}
      subject="数学"
      color="bg-moko-cyan"
      textColor="text-[#2f6b55]"
      autoSpeak="zh"
      moduleKey="compare-more"
    />
  );
}

/* ========================================================================
 * 星期 / 日历 / 天气
 * ===================================================================== */
export function CalendarModule() {
  const items: QuizItem[] = WEEK_CALENDAR.map((c) => ({
    prompt: (
      <span>
        {c.emoji} {c.question}
      </span>
    ),
    speak: c.question,
    options: c.options,
    answer: c.answer,
    kind: '星期日历',
  }));
  return (
    <StudyQuiz
      items={items}
      subject="数学"
      color="bg-moko-blue"
      textColor="text-[#2f6b8a]"
      autoSpeak="zh"
      moduleKey="calendar"
    />
  );
}
