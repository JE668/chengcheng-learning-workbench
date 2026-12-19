'use client';

import type { Board, Move, PieceType, Pos, Side } from '@/lib/xiangqi/board';

/**
 * 象棋棋盘（纯展示 + 点击回调）。
 *
 * 棋盘是 10 行 × 9 列，r=0 在上（黑方底线），r=9 在下（红方底线）。
 * 这里只管画：可选中的子、可走的落点、上一手的起止格，全部由外面算好传进来。
 *
 * 2026-12-19 重做：原来是 90 个 aspect-square 方块拼出来的「格子棋盘」，
 * 看起来像表格不像棋盘。现在改成一张 SVG：真棋盘线、河界断开、九宫斜线、
 * 楚河汉界、炮位与兵位十字标记、木纹底、立体棋子。
 * 交互层仍是一层透明按钮（xq-cell-r-c），testid / data-* 契约完全不变。
 */
const GLYPH: Record<Side, Record<PieceType, string>> = {
  red: { K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵' },
  black: { K: '将', A: '士', B: '象', N: '马', R: '车', C: '炮', P: '卒' },
};

const key = (p: Pos) => p.r + '-' + p.c;

/* 坐标系：格距 92，左右边距 82 / 上下边距 86 —— 正好把 8×9 格居中，
 * 边线上的子（车/帅/将）离画框还有 40+，不会被圆角裁掉。 */
const PAD_X = 82;
const PAD_Y = 86;
const STEP = 92;
const x = (c: number) => PAD_X + c * STEP;
const y = (r: number) => PAD_Y + r * STEP;

/** 炮位（2,1）(2,7) (7,1) (7,7) 与兵位：画传统十字角标。 */
const MARKERS: [number, number][] = [
  [2, 1],
  [2, 7],
  [7, 1],
  [7, 7],
  [3, 0],
  [3, 2],
  [3, 4],
  [3, 6],
  [3, 8],
  [6, 0],
  [6, 2],
  [6, 4],
  [6, 6],
  [6, 8],
];

/** 十字角标：只在棋盘内侧画两条折线，靠边的一侧自动省略。 */
function CrossMark({ r, c }: { r: number; c: number }) {
  const cx = x(c);
  const cy = y(r);
  const gap = 10;
  const len = 16;
  const left = c > 0;
  const right = c < 8;
  return (
    <g stroke="#5b3410" strokeWidth={2.5} strokeLinecap="round" opacity={0.55}>
      {left ? (
        <>
          <path d={`M${cx - gap - len} ${cy - gap} h${len}`} />
          <path d={`M${cx - gap} ${cy - gap - len} v${len}`} />
          <path d={`M${cx - gap - len} ${cy + gap} h${len}`} />
          <path d={`M${cx - gap} ${cy + gap + len} v${-len}`} />
        </>
      ) : null}
      {right ? (
        <>
          <path d={`M${cx + gap} ${cy - gap} h${len}`} />
          <path d={`M${cx + gap} ${cy - gap - len} v${len}`} />
          <path d={`M${cx + gap} ${cy + gap} h${len}`} />
          <path d={`M${cx + gap} ${cy + gap + len} v${-len}`} />
        </>
      ) : null}
    </g>
  );
}

export default function XiangqiBoard({
  board,
  selected = null,
  targets = [],
  last = null,
  onPick,
  disabled = false,
  testid = 'xq-board',
}: {
  board: Board;
  selected?: Pos | null;
  targets?: Pos[];
  last?: Move | null;
  onPick?: (p: Pos) => void;
  disabled?: boolean;
  testid?: string;
}) {
  const targetSet = new Set(targets.map(key));
  const at = (r: number, c: number) => board[r]?.[c] ?? null;

  return (
    <div
      data-testid={testid}
      className="relative w-full select-none overflow-hidden rounded-[18px] bg-[#c98f4f] p-[3px] shadow-[0_10px_24px_-8px_rgba(0,0,0,0.6)] ring-1 ring-[#4a2a0c]/70"
    >
      <div className="relative aspect-[9/10] w-full overflow-hidden rounded-[15px]">
        <svg
          viewBox="0 0 900 1000"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
          role="presentation"
        >
          <defs>
            <linearGradient id="xq-wood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f2d6a4" />
              <stop offset="45%" stopColor="#e8c184" />
              <stop offset="100%" stopColor="#d9ab68" />
            </linearGradient>
            <radialGradient id="xq-vignette" cx="50%" cy="42%" r="72%">
              <stop offset="60%" stopColor="#000000" stopOpacity="0" />
              <stop offset="100%" stopColor="#5b3410" stopOpacity="0.28" />
            </radialGradient>
            <linearGradient id="xq-red" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fffdf6" />
              <stop offset="100%" stopColor="#f0dcb4" />
            </linearGradient>
            <linearGradient id="xq-black" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fffdf6" />
              <stop offset="100%" stopColor="#e6d3ab" />
            </linearGradient>
          </defs>

          <rect width="900" height="1000" fill="url(#xq-wood)" />
          {/* 木纹：几条低透明度弧线，纯静态，不用随机数（SSR 一致性） */}
          <g stroke="#b07b3c" strokeWidth={1.4} fill="none" opacity={0.35}>
            <path d="M0 132 C 220 108, 480 168, 900 122" />
            <path d="M0 402 C 260 372, 520 442, 900 396" />
            <path d="M0 690 C 240 662, 560 726, 900 676" />
            <path d="M0 872 C 280 846, 520 906, 900 858" />
          </g>

          <rect
            x={12}
            y={12}
            width={876}
            height={976}
            rx={8}
            fill="none"
            stroke="#4a2a0c"
            strokeWidth={7}
          />
          <rect
            x={28}
            y={28}
            width={844}
            height={944}
            rx={4}
            fill="none"
            stroke="#4a2a0c"
            strokeWidth={2.5}
            opacity={0.75}
          />

          <g stroke="#4a2a0c" strokeWidth={3} strokeLinecap="square">
            {/* 10 条横线 */}
            {Array.from({ length: 10 }, (_, r) => (
              <line key={'h' + r} x1={x(0)} y1={y(r)} x2={x(8)} y2={y(r)} />
            ))}
            {/* 9 条竖线：河界处断开（最左最右贯通） */}
            {Array.from({ length: 9 }, (_, c) =>
              c === 0 || c === 8 ? (
                <line key={'v' + c} x1={x(c)} y1={y(0)} x2={x(c)} y2={y(9)} />
              ) : (
                <g key={'v' + c}>
                  <line x1={x(c)} y1={y(0)} x2={x(c)} y2={y(4)} />
                  <line x1={x(c)} y1={y(5)} x2={x(c)} y2={y(9)} />
                </g>
              )
            )}
            {/* 九宫斜线 */}
            <line x1={x(3)} y1={y(0)} x2={x(5)} y2={y(2)} />
            <line x1={x(5)} y1={y(0)} x2={x(3)} y2={y(2)} />
            <line x1={x(3)} y1={y(7)} x2={x(5)} y2={y(9)} />
            <line x1={x(5)} y1={y(7)} x2={x(3)} y2={y(9)} />
          </g>

          {MARKERS.map(([r, c]) => (
            <CrossMark key={'m' + r + '-' + c} r={r} c={c} />
          ))}

          {/* 楚河汉界 */}
          <g
            fill="#4a2a0c"
            fontFamily="KaiTi, STKaiti, 'Kaiti SC', serif"
            fontWeight={700}
            opacity={0.72}
          >
            <text x={270} y={522} fontSize={54} textAnchor="middle" letterSpacing={10}>
              楚河
            </text>
            <text x={630} y={522} fontSize={54} textAnchor="middle" letterSpacing={10}>
              漢界
            </text>
          </g>

          <rect width="900" height="1000" fill="url(#xq-vignette)" pointerEvents="none" />

          {/* 上一手：起点虚线框 + 终点角标 */}
          {last ? (
            <g>
              <rect
                x={x(last.from.c) - 37}
                y={y(last.from.r) - 37}
                width={74}
                height={74}
                rx={14}
                fill="none"
                stroke="#7c4a12"
                strokeWidth={3}
                strokeDasharray="9 7"
                opacity={0.75}
              />
              <circle
                cx={x(last.to.c)}
                cy={y(last.to.r)}
                r={43}
                fill="none"
                stroke="#f5d67b"
                strokeWidth={6}
                opacity={0.95}
              />
            </g>
          ) : null}

          {/* 可走落点：空格画十字准星，有敌子画红圈 */}
          {targets.map((t) => {
            const occupied = !!at(t.r, t.c);
            return occupied ? (
              <circle
                key={'t' + key(t)}
                cx={x(t.c)}
                cy={y(t.r)}
                r={40}
                fill="none"
                stroke="#15803d"
                strokeWidth={7}
                opacity={0.9}
              />
            ) : (
              <g key={'t' + key(t)} stroke="#15803d" strokeWidth={5} strokeLinecap="round">
                <line x1={x(t.c) - 16} y1={y(t.r)} x2={x(t.c) + 16} y2={y(t.r)} />
                <line x1={x(t.c)} y1={y(t.r) - 16} x2={x(t.c)} y2={y(t.r) + 16} />
                <circle cx={x(t.c)} cy={y(t.r)} r={22} fill="none" strokeWidth={3} opacity={0.55} />
              </g>
            );
          })}

          {/* 棋子 */}
          {board.map((row, r) =>
            row.map((piece, c) => {
              if (!piece) return null;
              const p = { r, c };
              const isSel = !!selected && selected.r === r && selected.c === c;
              const glyph = GLYPH[piece.side][piece.type];
              const ink = piece.side === 'red' ? '#b0171f' : '#221a12';
              return (
                <g
                  key={'p' + key(p)}
                  transform={`translate(${x(c)} ${isSel ? y(r) - 8 : y(r)})`}
                  style={{
                    transition: 'transform 160ms ease-out',
                    filter: isSel
                      ? 'drop-shadow(0 10px 8px rgba(0,0,0,0.45))'
                      : 'drop-shadow(0 4px 3px rgba(0,0,0,0.4))',
                  }}
                >
                  <circle r={43} fill={piece.side === 'red' ? 'url(#xq-red)' : 'url(#xq-black)'} />
                  <circle r={43} fill="none" stroke={ink} strokeWidth={4} />
                  <circle r={35} fill="none" stroke={ink} strokeWidth={2} opacity={0.85} />
                  <circle cx={-13} cy={-15} r={12} fill="#ffffff" opacity={0.45} />
                  <text
                    y={14}
                    textAnchor="middle"
                    fontSize={41}
                    fontWeight={900}
                    fill={ink}
                    fontFamily="KaiTi, STKaiti, 'Kaiti SC', serif"
                  >
                    {glyph}
                  </text>
                </g>
              );
            })
          )}
        </svg>

        {/* 交互层：透明 9×10 网格，testid 与 data-* 契约保持不变 */}
        <div className="absolute inset-0 grid grid-cols-9 grid-rows-10">
          {board.map((row, r) =>
            row.map((piece, c) => {
              const p = { r, c };
              const isSel = !!selected && selected.r === r && selected.c === c;
              const isTarget = targetSet.has(key(p));
              const isLast =
                !!last &&
                ((last.from.r === r && last.from.c === c) || (last.to.r === r && last.to.c === c));
              const glyph = piece ? GLYPH[piece.side][piece.type] : '';
              return (
                <button
                  key={key(p)}
                  type="button"
                  onClick={() => onPick?.(p)}
                  disabled={disabled || !onPick}
                  data-testid={'xq-cell-' + r + '-' + c}
                  data-piece={piece ? piece.side + piece.type : 'none'}
                  data-selected={isSel ? 'true' : undefined}
                  data-target={isTarget ? 'true' : undefined}
                  data-last={isLast ? 'true' : undefined}
                  aria-label={piece ? (piece.side === 'red' ? '红' : '黑') + glyph : '空位'}
                  className="relative flex items-center justify-center rounded-lg outline-none transition focus-visible:ring-2 focus-visible:ring-white/70"
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
