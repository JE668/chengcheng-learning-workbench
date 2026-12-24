'use client';

import { useRef } from 'react';
import { sfxClick } from '@/lib/sfx';

interface ProtractorProps {
  /** 当前读数（0..180，整数度） */
  angle: number;
  disabled?: boolean;
  onChange: (deg: number) => void;
}

const CX = 120;
const CY = 122;
const R = 104;

function clamp(deg: number): number {
  return Math.max(0, Math.min(180, Math.round(deg)));
}

/** 量角器刻度：0° 在右边，180° 在左边，逆时针读 */
function tick(deg: number, len: number) {
  const rad = (deg * Math.PI) / 180;
  return {
    x1: CX + Math.cos(rad) * R,
    y1: CY - Math.sin(rad) * R,
    x2: CX + Math.cos(rad) * (R - len),
    y2: CY - Math.sin(rad) * (R - len),
  };
}

const TICKS = Array.from({ length: 37 }, (_, i) => i * 5);
const LABELS = [0, 30, 60, 90, 120, 150, 180];

export function Protractor({ angle, disabled = false, onChange }: ProtractorProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const set = (deg: number) => {
    if (disabled) return;
    const next = clamp(deg);
    if (next !== angle) onChange(next);
  };

  const nudge = (delta: number) => {
    if (disabled) return;
    try {
      sfxClick();
    } catch {}
    onChange(clamp(angle + delta));
  };

  const fromPointer = (clientX: number, clientY: number) => {
    const box = boxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const scaleX = 240 / (rect.width || 240);
    const scaleY = 132 / (rect.height || 132);
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;
    const deg = (Math.atan2(CY - y, x - CX) * 180) / Math.PI;
    set(deg);
  };

  const rad = (angle * Math.PI) / 180;
  const tipX = CX + Math.cos(rad) * (R - 6);
  const tipY = CY - Math.sin(rad) * (R - 6);

  return (
    <div
      data-testid="protractor"
      data-angle={angle}
      className="mt-3 rounded-2xl bg-[#eaf4fb] p-3 ring-1 ring-[#bfdcf0]"
    >
      <div
        ref={boxRef}
        className="relative mx-auto w-[240px] touch-none select-none"
        onPointerDown={(event) => {
          if (disabled) return;
          draggingRef.current = true;
          (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
          fromPointer(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (!draggingRef.current || disabled) return;
          fromPointer(event.clientX, event.clientY);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        <svg viewBox="0 0 240 132" className="h-[132px] w-[240px]" role="img" aria-label="量角器">
          <path
            d={
              'M' +
              (CX - R) +
              ' ' +
              CY +
              ' A ' +
              R +
              ' ' +
              R +
              ' 0 0 1 ' +
              (CX + R) +
              ' ' +
              CY +
              ' Z'
            }
            fill="#e0f2fe"
            stroke="#0ea5e9"
            strokeWidth="2"
          />
          <path
            d={
              'M' +
              CX +
              ' ' +
              CY +
              ' L' +
              (CX + Math.cos(rad) * R) +
              ' ' +
              (CY - Math.sin(rad) * R) +
              ' A ' +
              R +
              ' ' +
              R +
              ' 0 0 0 ' +
              (CX + R) +
              ' ' +
              CY +
              ' Z'
            }
            fill="#fde68a"
            opacity="0.55"
          />
          {TICKS.map((deg) => {
            const isMajor = deg % 30 === 0;
            const isMid = deg % 10 === 0;
            const t = tick(deg, isMajor ? 14 : isMid ? 10 : 6);
            return (
              <line
                key={deg}
                data-testid={'protractor-tick-' + deg}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={isMajor ? '#0369a1' : '#7dd3fc'}
                strokeWidth={isMajor ? 1.6 : 1}
              />
            );
          })}
          {LABELS.map((deg) => {
            const r2 = (deg * Math.PI) / 180;
            // 0° 与 180° 贴着底边，往上挪一点，别压在基准线上
            const edge = deg === 0 || deg === 180;
            const lx = CX + Math.cos(r2) * (R - (edge ? 30 : 26));
            const ly = edge ? CY - 12 : CY - Math.sin(r2) * (R - 26) + 4;
            return (
              <text
                key={deg}
                x={lx}
                y={ly}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#0c4a6e"
              >
                {deg}
              </text>
            );
          })}
          <line x1={CX - R} y1={CY} x2={CX + R} y2={CY} stroke="#0c4a6e" strokeWidth="2" />
          <line
            data-testid="protractor-needle"
            x1={CX}
            y1={CY}
            x2={tipX}
            y2={tipY}
            stroke="#e11d48"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx={CX} cy={CY} r="6" fill="#0c4a6e" />
          <circle cx={tipX} cy={tipY} r="4" fill="#e11d48" />
        </svg>
      </div>

      <div className="mt-2 flex items-center justify-center gap-2">
        <button
          type="button"
          data-testid="protractor-dec10"
          onClick={() => nudge(-10)}
          disabled={disabled || angle <= 0}
          className="h-10 w-12 rounded-xl bg-white text-base font-black text-[#22516e] shadow ring-1 ring-[#bfdcf0] active:scale-95 disabled:opacity-40"
        >
          −10
        </button>
        <button
          type="button"
          data-testid="protractor-dec"
          onClick={() => nudge(-1)}
          disabled={disabled || angle <= 0}
          aria-label="退一度"
          className="h-10 w-12 rounded-xl bg-white text-base font-black text-[#22516e] shadow ring-1 ring-[#bfdcf0] active:scale-95 disabled:opacity-40"
        >
          −1
        </button>
        <span
          data-testid="protractor-readout"
          data-angle={angle}
          className="min-w-24 rounded-xl bg-white px-3 py-1.5 text-2xl font-black text-[#1b4157] shadow-inner ring-1 ring-[#bfdcf0]"
        >
          {angle}°
        </span>
        <button
          type="button"
          data-testid="protractor-inc"
          onClick={() => nudge(1)}
          disabled={disabled || angle >= 180}
          aria-label="进一度"
          className="h-10 w-12 rounded-xl bg-white text-base font-black text-[#22516e] shadow ring-1 ring-[#bfdcf0] active:scale-95 disabled:opacity-40"
        >
          +1
        </button>
        <button
          type="button"
          data-testid="protractor-inc10"
          onClick={() => nudge(10)}
          disabled={disabled || angle >= 180}
          className="h-10 w-12 rounded-xl bg-white text-base font-black text-[#22516e] shadow ring-1 ring-[#bfdcf0] active:scale-95 disabled:opacity-40"
        >
          +10
        </button>
      </div>
      <p className="mt-1.5 text-center text-xs font-bold text-[#2f6b8a]">
        在量角器上拖动红色指针，或按 ± 微调
      </p>
    </div>
  );
}
