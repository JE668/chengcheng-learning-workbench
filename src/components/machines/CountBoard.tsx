'use client';

import { useState } from 'react';
import { sfxClick } from '@/lib/sfx';

interface CountBoardProps {
  /** 要数的图形个数（≤ 12，排 4 列） */
  count: number;
  /** 点确认时回传孩子数出来的个数 */
  onCommit: (counted: number) => void;
  disabled?: boolean;
}

/**
 * 数数板：一颗一颗点，点过的星星变成序号，孩子必须真的「数」出来才能提交。
 * 相比「输入框填数字」，这个机关把答案变成操作的结果 —— 数错了自己看得见。
 * 再点一次已数的星星可以取消（后面的序号会自动重排）。
 */
export function CountBoard({ count, onCommit, disabled = false }: CountBoardProps) {
  // order 存「点过的星星下标」，按点击顺序排列，序号就是它在数组里的位置 + 1。
  const [order, setOrder] = useState<number[]>([]);

  const toggle = (index: number) => {
    if (disabled) return;
    try {
      sfxClick();
    } catch {
      /* 音效异常不影响数数 */
    }
    setOrder((prev) => (prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]));
  };

  const counted = order.length;

  return (
    <div data-testid="count-board" className="rounded-3xl bg-[#fff8e6] ring-1 ring-[#f6e0b8] p-4">
      <p className="text-sm font-bold text-[#8a4a1f]">一颗一颗点，数到几就确认几</p>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {Array.from({ length: count }, (_, index) => {
          const rank = order.indexOf(index);
          const on = rank >= 0;
          return (
            <button
              key={index}
              type="button"
              data-testid={'count-star-' + index}
              data-counted={on ? '1' : '0'}
              aria-label={'第 ' + (index + 1) + ' 颗星'}
              onClick={() => toggle(index)}
              disabled={disabled}
              className={
                'flex h-12 items-center justify-center rounded-2xl text-2xl transition active:scale-90 ' +
                (on
                  ? 'bg-[#f6d48a] text-amber-900 shadow-inner ring-2 ring-amber-500'
                  : 'bg-white text-[#8a4a1f] shadow hover:-translate-y-0.5')
              }
            >
              {on ? <span className="text-lg font-black tabular-nums">{rank + 1}</span> : '⭐'}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <p
          data-testid="count-total"
          data-count={counted}
          className="flex-1 text-left text-base font-black text-amber-800"
        >
          已经数到 <span className="text-xl tabular-nums">{counted}</span> 个
        </p>
        <button
          type="button"
          data-testid="count-reset"
          onClick={() => setOrder([])}
          disabled={disabled || counted === 0}
          className="rounded-full bg-white px-4 py-2 text-sm font-bold text-[#8a4a1f] shadow ring-1 ring-[#f0d08a] active:scale-95 disabled:opacity-40"
        >
          ↺ 重数
        </button>
        <button
          type="button"
          data-testid="count-confirm"
          onClick={() => onCommit(counted)}
          disabled={disabled || counted === 0}
          className="rounded-full bg-gradient-to-r from-[#b196d8] to-[#b99ad6] px-5 py-2 text-sm font-black text-[#4a2c1c] shadow active:scale-95 disabled:opacity-40"
        >
          就是 {counted} 个 ✓
        </button>
      </div>
    </div>
  );
}
