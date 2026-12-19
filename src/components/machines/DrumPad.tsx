'use client';

/**
 * 🥁 萌可鼓：四只颜色和音高都不同的鼓。
 *
 * 记忆类玩法用它代替数字键盘 —— 孩子听的是鼓点、敲的也是鼓，
 * 不用在「声音」和「数字」之间来回翻译。
 */
import { playDrum } from '@/lib/drum';

export interface DrumPadProps {
  /** 鼓的数量，默认 4（与 rules 的 PAD_COUNT 对齐） */
  pads?: number;
  disabled?: boolean;
  /** 回放鼓点时被敲亮的鼓下标 */
  lit?: number | null;
  onHit: (pad: number) => void;
}

const FACES = ['🐰', '🐻', '🐼', '🦊'];
const NAMES = ['嘟嘟', '咚咚', '咣咣', '叮叮'];
const SKINS: Array<[string, string]> = [
  ['#fda4af', '#e11d48'],
  ['#fdba74', '#c2410c'],
  ['#86efac', '#15803d'],
  ['#93c5fd', '#1d4ed8'],
];

const PAD_BASE =
  'group flex flex-col items-center gap-1 rounded-2xl p-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60';
const DRUM_BASE =
  'relative flex aspect-square w-full items-center justify-center rounded-full text-3xl shadow-[0_4px_0_rgba(0,0,0,0.28)] transition-transform group-active:scale-95 group-hover:-translate-y-0.5';
const LIT_RING =
  ' absolute inset-0 rounded-full ring-4 ring-amber-300 animate-[celebratePop_0.4s_ease-out_both]';

export function DrumPad({ pads = 4, disabled = false, lit = null, onHit }: DrumPadProps) {
  const count = Math.max(1, Math.min(FACES.length, Math.floor(pads) || 4));
  return (
    <div data-testid="drum-pad" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {Array.from({ length: count }, (_, i) => {
        const skin = SKINS[i];
        const on = lit === i;
        return (
          <button
            key={i}
            type="button"
            data-testid={'drum-pad-' + i}
            data-lit={on ? '1' : '0'}
            aria-label={'第 ' + (i + 1) + ' 只鼓 ' + NAMES[i]}
            disabled={disabled}
            onClick={() => {
              playDrum(i);
              onHit(i);
            }}
            className={PAD_BASE}
          >
            <span
              aria-hidden
              style={{
                backgroundImage:
                  'radial-gradient(circle at 50% 34%, #ffffff 0%, ' +
                  skin[0] +
                  ' 36%, ' +
                  skin[1] +
                  ' 100%)',
              }}
              className={DRUM_BASE}
            >
              <span className="drop-shadow">{FACES[i]}</span>
              {on ? <span className={LIT_RING} /> : null}
            </span>
            <span className="text-[11px] font-black text-violet-900">{NAMES[i]}</span>
          </button>
        );
      })}
    </div>
  );
}
