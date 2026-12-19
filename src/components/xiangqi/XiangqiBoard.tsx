'use client';

import type { Board, Move, PieceType, Pos, Side } from '@/lib/xiangqi/board';

/**
 * 象棋棋盘（纯展示 + 点击回调）。
 *
 * 棋盘是 10 行 × 9 列，r=0 在上（黑方底线），r=9 在下（红方底线）。
 * 这里只管画：可选中的子、可走的落点、上一手的起止格，全部由外面算好传进来。
 */
const GLYPH: Record<Side, Record<PieceType, string>> = {
  red: { K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵' },
  black: { K: '将', A: '士', B: '象', N: '马', R: '车', C: '炮', P: '卒' },
};

const key = (p: Pos) => p.r + '-' + p.c;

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
  return (
    <div
      data-testid={testid}
      className="rounded-2xl bg-[#d8a765] p-1 ring-1 ring-[#6b3d13]/60 shadow-[0_6px_0_rgba(0,0,0,0.35)]"
    >
      <div className="grid grid-cols-9 gap-[2px]">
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
                className={
                  'relative flex aspect-square items-center justify-center rounded-[5px] transition ' +
                  (isSel ? 'bg-[#f7d169]' : isLast ? 'bg-[#f4e0b0]' : 'bg-[#f0d8a8]') +
                  (isTarget ? ' ring-2 ring-emerald-500 ring-offset-0' : '')
                }
              >
                {isTarget && !piece ? (
                  <span className="h-2 w-2 rounded-full bg-emerald-600/70" />
                ) : null}
                {piece ? (
                  <span
                    className={
                      'flex h-[84%] w-[84%] items-center justify-center rounded-full text-[12px] font-black sm:text-sm ' +
                      (piece.side === 'red'
                        ? 'bg-[#fff6e4] text-[#b91c1c] ring-2 ring-[#b91c1c]/80'
                        : 'bg-[#2b2018] text-[#ffe6b8] ring-2 ring-[#f3cf90]/60')
                    }
                  >
                    {glyph}
                  </span>
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
