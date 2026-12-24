'use client';

/**
 * 服务端判分题面渲染：把 QuizPromptSpec（可 JSON 序列化的描述符）渲染成原有的 JSX。
 * 题型外观与迁移前各模块的题目卡片一致（MathNew / EnglishNew / MokoFun / PoemFun /
 * ChineseWordForm / PinyinBlendModule / TextComprehensionModule）。
 */
import type { QuizPromptSpec } from '@/lib/study-quiz-meta';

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
      {hand(180, 40, 4, '#334155')}
      {hand(hour * 30 + 15, 26, 6, '#ef4444')}
      <circle cx={cx} cy={cy} r={4} fill="#334155" />
    </svg>
  );
}

export function QuizPromptView({ spec }: { spec: QuizPromptSpec }) {
  switch (spec.t) {
    case 'text':
      return (
        <span>
          {spec.text}
          {spec.sub ? (
            <span className="block text-xs text-[#6b5040] font-normal mt-1">{spec.sub}</span>
          ) : null}
        </span>
      );
    case 'wordForm':
      return (
        <span>
          给「<b className="text-[#b0523a]">{spec.char}</b>」组一个词，下面哪个对？
          {spec.chapter !== undefined && spec.unit ? (
            <span className="block text-xs text-[#6b5040] font-normal mt-1">
              课本第 {spec.chapter} 单元 · {spec.unit}
            </span>
          ) : null}
        </span>
      );
    case 'phonics':
      return (
        <div className="space-y-1">
          <div className="text-3xl font-black text-[#5b4032] tracking-[0.2em]">{spec.sound}</div>
          <div className="text-xs text-[#6b5040]">听一听，选出对应的图</div>
        </div>
      );
    case 'sentenceBlank':
      return (
        <div className="text-2xl font-black text-[#5b4032] leading-relaxed">
          <span>{spec.before}</span>
          <span className="inline-block min-w-[3rem] border-b-4 border-moko-yellow mx-1 align-middle">
            &nbsp;
          </span>
          <span>{spec.after}</span>
        </div>
      );
    case 'ordinal':
      return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {spec.row.map((e, i) => (
              <span
                key={i}
                className="w-14 h-14 flex items-center justify-center rounded-2xl bg-moko-blue/10 text-3xl shadow-sm"
              >
                {e}
              </span>
            ))}
          </div>
          <div className="font-black text-lg text-[#2f6b8a] text-center">{spec.question}</div>
        </div>
      );
    case 'clock':
      return (
        <div className="space-y-3">
          <ClockHalfFace hour={spec.hour} />
          <div className="font-black text-[#2f6b55]">现在几点半？</div>
        </div>
      );
    case 'compare':
      return (
        <div className="flex items-center justify-center gap-4">
          <span className="text-6xl">{spec.a}</span>
          <span className="text-2xl text-[#6b5040]">VS</span>
          <span className="text-6xl">{spec.b}</span>
        </div>
      );
    case 'proverb':
      return (
        <span>
          🧙 「{spec.first}」<br />
          后半句是？
          <br />
          <span className="text-xs opacity-80">{spec.hint}</span>
        </span>
      );
    case 'antonym':
      return (
        <span>
          😈 {spec.emojiA} 「{spec.a}」<br />
          它的反义词是？
        </span>
      );
    case 'quantifier':
      return (
        <span>
          🎁 {spec.emoji} 一（ ）{spec.item}
          <br />
          选正确的量词
        </span>
      );
    case 'riddle':
      return (
        <span>
          🔍 {spec.riddle}
          <br />
          <span className="text-xs opacity-80">{spec.hint}</span>
        </span>
      );
    case 'poemPicture':
      return (
        <span>
          「{spec.hint}」<br />
          这一句诗讲的是哪一幅画？
        </span>
      );
    case 'feihua':
      return (
        <span>
          哪句诗里有「<b className="text-[#b0523a]">{spec.kw}</b>」字？
        </span>
      );
    case 'poemOrder':
      return (
        <div className="space-y-2">
          <div className="text-xs text-[#5b4032] font-bold">
            《{spec.title}》· {spec.author}
          </div>
          <div className="space-y-1">
            {spec.placed.map((line, i) => (
              <div
                key={i}
                className="text-base bg-moko-purple/5 rounded-xl px-3 py-1.5 text-[#5b4032]"
              >
                {line}
              </div>
            ))}
          </div>
          <div className="font-black text-[#5b4032]">下一句是哪一句？</div>
        </div>
      );
    case 'pinyinBlend':
      return (
        <span>
          <b>{spec.sheng}</b> 和 <b>{spec.yun}</b> 拼成什么音节？
        </span>
      );
    case 'reading':
      return (
        <div className="space-y-2">
          <div className="text-base bg-moko-purple/5 rounded-xl p-3 text-[#5b4032] leading-relaxed">
            📖 {spec.passage}
          </div>
          <div className="font-black text-[#5b4032]">
            {spec.emoji} {spec.question}
          </div>
        </div>
      );
    default:
      return <span>{String((spec as { text?: string }).text ?? '')}</span>;
  }
}
