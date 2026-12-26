'use client';

import type { FinalReviewVisual, ShapeKind } from '@/lib/final-review/types';

/** 计数器：十位、个位两根杆子，珠子从下往上串。 */
function Abacus({ tens, ones }: { tens: number; ones: number }) {
  const rod = (n: number, testid: string) => (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex h-[132px] w-12 flex-col-reverse items-center justify-start gap-1 rounded-xl bg-[#f7ead9] px-2 py-2 ring-1 ring-[#ecd6c1]">
        {Array.from({ length: n }).map((_, i) => (
          <span
            key={i}
            className="block h-4 w-8 rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] shadow-[0_2px_0_#c97c48]"
          />
        ))}
      </div>
      <span
        className="rounded-full bg-white/85 px-2 py-0.5 text-sm font-black text-[#5b4032]"
        data-testid={testid}
      >
        {n} 颗
      </span>
    </div>
  );
  return (
    <div className="flex items-end justify-center gap-6" data-testid="abacus">
      <div className="flex flex-col items-center gap-1">
        <span className="text-sm font-black text-[#6b5040]">十位</span>
        {rod(tens, 'abacus-tens')}
      </div>
      <div className="flex flex-col items-center gap-1">
        <span className="text-sm font-black text-[#6b5040]">个位</span>
        {rod(ones, 'abacus-ones')}
      </div>
    </div>
  );
}

/** 数轴 + 青蛙跳格子：每个 hop 画一条弧线箭头。 */
function NumberLine({ max, hops }: { max: number; hops: { from: number; to: number }[] }) {
  const step = 30;
  const padX = 22;
  const w = padX * 2 + max * step;
  const y = 92;
  const x = (n: number) => padX + n * step;
  const last = hops[hops.length - 1];
  return (
    <svg
      viewBox={`0 0 ${w} 132`}
      className="mx-auto h-auto w-full max-w-[560px]"
      role="img"
      aria-label={`数轴 0 到 ${max}`}
      data-testid="number-line"
    >
      <line
        x1={x(0)}
        y1={y}
        x2={x(max)}
        y2={y}
        stroke="#c9a98c"
        strokeWidth={3}
        strokeLinecap="round"
      />
      {Array.from({ length: max + 1 }).map((_, n) => (
        <g key={n}>
          <line x1={x(n)} y1={y - 6} x2={x(n)} y2={y + 6} stroke="#c9a98c" strokeWidth={2.5} />
          <text
            x={x(n)}
            y={y + 24}
            textAnchor="middle"
            fontSize={14}
            fontWeight={800}
            fill="#5b4032"
          >
            {n}
          </text>
        </g>
      ))}
      {hops.map((h, i) => {
        const fwd = h.to >= h.from;
        const x1 = x(h.from);
        const x2 = x(h.to);
        const mid = (x1 + x2) / 2;
        const lift = 22 + Math.min(34, Math.abs(x2 - x1) * 0.3);
        const color = fwd ? '#3f8f70' : '#d96b5a';
        const controlY = y - lift;
        const tipX = x2 + (fwd ? -7 : 7);
        return (
          <g key={i}>
            <path
              d={`M ${x1} ${y - 8} Q ${mid} ${controlY} ${tipX} ${y - 16}`}
              fill="none"
              stroke={color}
              strokeWidth={4}
              strokeLinecap="round"
            />
            <polygon
              points={`${x2},${y - 9} ${tipX - 7 * (fwd ? -1 : 1)},${y - 24} ${tipX + 7 * (fwd ? -1 : 1)},${y - 10}`}
              fill={color}
            />
          </g>
        );
      })}
      {last && (
        <text x={x(last.to)} y={y - 52} textAnchor="middle" fontSize={24} aria-hidden>
          🐸
        </text>
      )}
    </svg>
  );
}

/** 分组看图：被划掉的（crossed）用 ✕ 盖住。 */
function Groups({
  groups,
}: {
  groups: { emoji: string; count: number; crossed?: number; label?: string }[];
}) {
  return (
    <div className="flex flex-wrap items-end justify-center gap-4" data-testid="groups">
      {groups.map((g, gi) => (
        <div
          key={gi}
          className="flex max-w-[280px] flex-col items-center gap-1 rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-[#ecd6c1]"
        >
          <div className="flex flex-wrap justify-center gap-1.5">
            {Array.from({ length: g.count }).map((_, i) => {
              const crossed = i >= g.count - (g.crossed ?? 0);
              return (
                <span
                  key={i}
                  className="relative inline-flex h-8 w-8 items-center justify-center text-[26px] leading-none"
                >
                  <span className={crossed ? 'opacity-35 grayscale' : ''} aria-hidden>
                    {g.emoji}
                  </span>
                  {crossed && (
                    <span
                      className="absolute inset-0 flex items-center justify-center text-xl font-black text-[#e2796f]"
                      aria-hidden
                    >
                      ✕
                    </span>
                  )}
                </span>
              );
            })}
          </div>
          {g.label && <span className="text-sm font-bold text-[#6b5040]">{g.label}</span>}
        </div>
      ))}
    </div>
  );
}

/** 一排小图标：highlight 高亮其中一只。 */
function Row({ items, highlight }: { items: string[]; highlight?: number }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5" data-testid="row">
      {items.map((it, i) => (
        <span
          key={i}
          className={
            'flex h-11 w-11 items-center justify-center rounded-2xl text-2xl ' +
            (i === highlight
              ? 'bg-[#ffe3a7] ring-2 ring-[#f2a66a] shadow-[0_2px_0_#e8c48a]'
              : 'bg-white/70 ring-1 ring-[#ecd6c1]')
          }
          aria-hidden
        >
          {it}
        </span>
      ))}
    </div>
  );
}

/** 立体图形小图标（正方体 / 长方体 / 圆柱 / 球）。 */
export function ShapeIcon({ kind }: { kind: ShapeKind }) {
  const stroke = '#c97c48';
  if (kind === 'sphere') {
    return (
      <svg viewBox="0 0 56 56" className="h-14 w-14" aria-hidden>
        <defs>
          <radialGradient id="fr-sphere" cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="#ffe3c8" />
            <stop offset="100%" stopColor="#f2a66a" />
          </radialGradient>
        </defs>
        <circle cx="28" cy="28" r="22" fill="url(#fr-sphere)" stroke={stroke} strokeWidth="2.5" />
        <ellipse
          cx="21"
          cy="20"
          rx="6"
          ry="3.5"
          fill="#fff"
          opacity="0.55"
          transform="rotate(-25 21 20)"
        />
      </svg>
    );
  }
  if (kind === 'cylinder') {
    return (
      <svg viewBox="0 0 56 56" className="h-14 w-14" aria-hidden>
        <path
          d="M12 14 V42 A16 6 0 0 0 44 42 V14 Z"
          fill="#f8c98a"
          stroke={stroke}
          strokeWidth="2.5"
        />
        <ellipse cx="28" cy="14" rx="16" ry="6" fill="#ffe3c8" stroke={stroke} strokeWidth="2.5" />
        <path d="M20 18 V42" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
      </svg>
    );
  }
  const wide = kind === 'cuboid';
  const x0 = wide ? 8 : 14;
  const w = wide ? 34 : 24;
  const frontY = 24;
  const frontH = wide ? 20 : 22;
  const dx = 7;
  const dy = 6;
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14" aria-hidden>
      <polygon
        points={`${x0},${frontY} ${x0 + dx},${frontY - dy} ${x0 + w + dx},${frontY - dy} ${x0 + w},${frontY}`}
        fill="#ffe3c8"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <polygon
        points={`${x0 + w},${frontY} ${x0 + w + dx},${frontY - dy} ${x0 + w + dx},${frontY + frontH - dy} ${x0 + w},${frontY + frontH}`}
        fill="#e79a62"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <rect
        x={x0}
        y={frontY}
        width={w}
        height={frontH}
        rx="2"
        fill="#f8b27a"
        stroke={stroke}
        strokeWidth="2.5"
      />
    </svg>
  );
}

/** 数一数：按 count 重复画图标（不标数量与名字，留给孩子自己数）。 */
function Shapes({ shapes }: { shapes: { shape: ShapeKind; count: number }[] }) {
  return (
    <div className="flex flex-col items-center gap-2" data-testid="shapes">
      {shapes.map((s, si) => (
        <div
          key={si}
          className="flex flex-wrap items-center justify-center gap-1"
          data-shape={s.shape}
        >
          {Array.from({ length: s.count }).map((_, i) => (
            <ShapeIcon key={i} kind={s.shape} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** 渲染一道题的视觉素材；没有视觉素材返回 null。 */
export function QuestionVisual({ visual }: { visual?: FinalReviewVisual }) {
  if (!visual) return null;
  const caption = 'caption' in visual ? visual.caption : undefined;
  return (
    <div
      className="mx-auto mb-3 flex w-full flex-col items-center rounded-[1.5rem] bg-[#fffdf8] px-3 py-4 ring-1 ring-[#f0dcc8]"
      data-testid="question-visual"
      data-visual-kind={visual.kind}
    >
      {visual.kind === 'abacus' && <Abacus tens={visual.tens} ones={visual.ones} />}
      {visual.kind === 'numberLine' && <NumberLine max={visual.max} hops={visual.hops} />}
      {visual.kind === 'groups' && <Groups groups={visual.groups} />}
      {visual.kind === 'row' && <Row items={visual.items} highlight={visual.highlight} />}
      {visual.kind === 'shapes' && <Shapes shapes={visual.shapes} />}
      {visual.kind === 'passage' && (
        <div className="w-full rounded-2xl bg-white/85 px-4 py-3 text-left ring-1 ring-[#f0dcc8]">
          {visual.title && (
            <p className="mb-1 text-base font-black text-[#4f3a2c]">{visual.title}</p>
          )}
          <p className="text-lg leading-relaxed text-[#5b4032]">{visual.text}</p>
        </div>
      )}
      {visual.kind === 'line' && (
        <div className="rounded-2xl bg-white/85 px-4 py-3 text-center text-2xl font-black tracking-wide text-[#4f3a2c] md:text-3xl">
          {visual.text}
        </div>
      )}
      {caption && <p className="mt-2 text-sm font-bold text-[#8a6a52]">{caption}</p>}
    </div>
  );
}
