'use client';

import { useMemo, useState } from 'react';
import { sfxClick } from '@/lib/sfx';

interface DialMachineProps {
  /** 可拨的刻度（选项文本，按数值排序后逐个显示） */
  options: readonly string[];
  /** 已答对：机关锁死，只等翻页 */
  locked?: boolean;
  /** 拨到刻度并确认后回传该刻度在原 options 里的下标 */
  onChoose: (optionIndex: number) => void;
  /** 配色：闯关页是深色壳，小游戏页是白卡片 */
  variant?: 'dark' | 'light' | 'felt';
}

/**
 * 数字拨号盘：算式给在题面上，答案必须自己算出来再拨到刻度上。
 * 刻度只标数值、不打乱顺序，孩子算错了拨到隔壁数字就是错——不能靠「认选项形状」蒙。
 *
 * 只依赖 options 文本，所以闯关页（深色）和小游戏页（白卡）共用同一个机关。
 */
const FELT_SKIN = {
  box: 'mt-3 rounded-2xl bg-gradient-to-b from-[#d6ecfb] to-[#c2dff5] p-3 ring-1 ring-[#a9cde8] outline-none focus:ring-[#f2a66a]',
  pad: 'h-12 w-12 shrink-0 rounded-full bg-white text-xl font-black text-[#3f6a8f] shadow-[0_3px_0_#a9cde8] transition active:scale-90 disabled:opacity-30',
  window: 'min-w-0 flex-1 rounded-xl bg-white px-3 py-1.5 text-center ring-1 ring-[#a9cde8]',
  caption: 'text-[9px] tracking-[0.3em] text-[#4a7396]',
  value: 'font-mono text-3xl font-black tabular-nums text-[#2f5f82]',
  tickOn: 'h-5 bg-[#5f9fc9]',
  tickOff: 'h-2.5 bg-[#c7dcee]',
  tickOnText: 'text-xs font-bold tabular-nums text-[#2f5f82]',
  tickOffText: 'text-xs font-bold tabular-nums text-[#6b5040]',
  confirm:
    'mt-3 w-full rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] py-3 text-base font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] transition active:scale-95 disabled:opacity-40',
};

export function DialMachine({
  options,
  locked = false,
  onChoose,
  variant = 'dark',
}: DialMachineProps) {
  const light = variant === 'light';
  const dial = useMemo(() => {
    return options
      .map((option, index) => ({ value: Number(option), index }))
      .sort((a, b) => a.value - b.value);
  }, [options]);
  const [pos, setPos] = useState(() => Math.floor((dial.length - 1) / 2));
  const safePos = Math.min(pos, dial.length - 1);
  const current = dial[safePos];

  const move = (delta: number) => {
    if (locked) return;
    const next = safePos + delta;
    if (next < 0 || next >= dial.length) return;
    setPos(next);
    try {
      sfxClick();
    } catch {
      /* 音效异常不影响拨号 */
    }
  };

  const confirm = () => {
    if (locked) return;
    onChoose(current.index);
  };

  const skin =
    variant === 'felt'
      ? FELT_SKIN
      : light
        ? {
            box: 'mt-3 rounded-2xl bg-[#eaf4fb] p-3 ring-1 ring-[#cfe3f2] outline-none focus:ring-[#a9cde6]/70',
            pad: 'h-12 w-12 shrink-0 rounded-full bg-white text-xl font-black text-[#2f6b8a] shadow transition active:scale-90 disabled:opacity-30',
            window:
              'min-w-0 flex-1 rounded-xl bg-white px-3 py-1.5 text-center ring-1 ring-[#cfe3f2]',
            caption: 'text-[9px] tracking-[0.3em] text-[#5f8aa8]',
            value: 'font-mono text-3xl font-black tabular-nums text-[#2f6b8a]',
            tickOn: 'h-5 bg-[#7fb5de]',
            tickOff: 'h-2.5 bg-[#cfe3f2]',
            tickOnText: 'text-xs font-bold tabular-nums text-[#2f6b8a]',
            tickOffText: 'text-xs font-bold tabular-nums text-[#6b5040]',
            confirm:
              'mt-3 w-full rounded-full bg-gradient-to-r from-[#f8b27a] to-[#ee8f6b] py-3 text-base font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] transition active:scale-95 disabled:opacity-40',
          }
        : {
            box: 'mt-3 rounded-2xl bg-[#0d0a1a]/80 p-3 ring-1 ring-white/10 outline-none focus:ring-emerald-300/40',
            pad: 'h-12 w-12 shrink-0 rounded-full bg-white/10 text-xl font-black text-white/80 transition active:scale-90 disabled:opacity-30',
            window:
              'min-w-0 flex-1 rounded-xl bg-black/70 px-3 py-1.5 text-center ring-1 ring-emerald-300/30',
            caption: 'text-[9px] tracking-[0.3em] text-emerald-300/60',
            value: 'font-mono text-3xl font-black tabular-nums text-emerald-300',
            tickOn: 'h-5 bg-emerald-300',
            tickOff: 'h-2.5 bg-white/25',
            tickOnText: 'text-xs font-bold tabular-nums text-emerald-300',
            tickOffText: 'text-xs font-bold tabular-nums text-white/50',
            confirm:
              'mt-3 w-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 py-3 text-base font-black text-emerald-950 transition active:scale-95 disabled:opacity-40',
          };

  return (
    <div
      data-testid="machine-dial"
      data-variant={variant}
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') move(-1);
        if (event.key === 'ArrowRight') move(1);
        if (event.key === 'Enter') confirm();
      }}
      className={skin.box}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="dial-prev"
          aria-label="向左拨一格"
          onClick={() => move(-1)}
          disabled={locked || safePos === 0}
          className={skin.pad}
        >
          ◀
        </button>
        <div className={skin.window}>
          <p className={skin.caption}>ANSWER DIAL</p>
          <p data-testid="dial-value" className={skin.value}>
            {current.value}
          </p>
        </div>
        <button
          type="button"
          data-testid="dial-next"
          aria-label="向右拨一格"
          onClick={() => move(1)}
          disabled={locked || safePos === dial.length - 1}
          className={skin.pad}
        >
          ▶
        </button>
      </div>

      <div className="mt-3 flex items-end justify-between gap-1">
        {dial.map((entry, index) => {
          const active = index === safePos;
          return (
            <button
              key={entry.index}
              type="button"
              data-testid={'dial-tick-' + index}
              aria-label={'拨到 ' + entry.value}
              onClick={() => {
                if (locked) return;
                setPos(index);
              }}
              className="flex flex-1 flex-col items-center gap-1"
            >
              <span
                className={
                  'w-full rounded-full transition-all ' + (active ? skin.tickOn : skin.tickOff)
                }
              />
              <span className={active ? skin.tickOnText : skin.tickOffText}>{entry.value}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        data-testid="dial-confirm"
        onClick={confirm}
        disabled={locked}
        className={skin.confirm}
      >
        确认拨号 ✓
      </button>
    </div>
  );
}
