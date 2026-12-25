'use client';

import { prandAt } from '@/lib/deco-random';
import { useState, useMemo } from 'react';
import { useEscapeToClose } from '@/lib/use-escape-key';
import { ClayOverlay } from '@/components/design-system';

interface Props {
  /** 徽章列表（name, emoji） */
  badges: { name: string; emoji: string }[];
  /** 关闭回调 */
  onClose: () => void;
}

/**
 * 🎉 新徽章获得庆祝弹窗。
 * 传入本次新获得的徽章列表，显示五彩纸屑 + 徽章展示。
 * 自动在 3 秒后可关闭，或点击任意处关闭。
 */
export function BadgeCelebrate({ badges, onClose }: Props) {
  const [visible, setVisible] = useState(false);
  const close = () => {
    setVisible(false);
    setTimeout(onClose, 300);
  };

  // Esc 关闭徽章庆祝（hook 必须在下面的 early return 之前调用）
  useEscapeToClose(close, badges.length > 0);

  // 五彩纸屑粒子：用 useMemo 算一次随机参数，避免每帧重算
  const confetti = useMemo(
    () =>
      Array.from({ length: 30 }).map((_, i) => ({
        key: i,
        left: prandAt(i, 0) * 100 + '%',
        top: '-5%',
        animationDelay: prandAt(i, 1) * 1.5 + 's',
        animationDuration: 1.5 + prandAt(i, 2) * 2 + 's',
        background: ['#f8b27a', '#ee8f6b', '#9ed1bb', '#f6c56b', '#cbb6e4', '#8fc4e8'][i % 6],
        width: 8 + prandAt(i, 3) * 8 + 'px',
        height: 8 + prandAt(i, 4) * 8 + 'px',
        borderRadius: i % 3 === 0 ? '50%' : '2px',
        transform: `rotate(${prandAt(i, 5) * 360}deg)`,
      })),
    []
  );

  if (!badges.length) return null;

  return (
    <ClayOverlay
      tone="blur"
      level={50}
      role="dialog"
      aria-modal="true"
      aria-label="获得新徽章"
      onClick={close}
    >
      {/* 五彩纸屑粒子：用 useMemo 算一次随机参数，避免每帧重算 */}
      {confetti.map((c) => (
        <div
          key={c.key}
          className="confetti"
          style={{
            left: c.left,
            top: c.top,
            animationDelay: c.animationDelay,
            animationDuration: c.animationDuration,
            background: c.background,
            width: c.width,
            height: c.height,
            borderRadius: c.borderRadius,
            transform: c.transform,
          }}
        />
      ))}

      {/* 弹窗主体 */}
      <div
        className={`relative bg-white rounded-3xl p-8 max-w-sm w-[90vw] text-center shadow-2xl transition-all duration-300 ${visible ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-5xl mb-2 celebrate-pop">🎉</div>
        <h2 className="text-2xl font-black text-[#5b4032] mb-1">太棒啦！</h2>
        <p className="text-[#6b5040] text-sm mb-5">你获得了新的成就徽章！</p>

        <div className="flex flex-wrap justify-center gap-4 mb-5">
          {badges.map((b, i) => (
            <div
              key={b.name}
              className="celebrate-pop flex flex-col items-center"
              style={{ animationDelay: 0.2 + i * 0.15 + 's' }}
            >
              <div className="w-16 h-16 rounded-full bg-[#eeb256]/20 flex items-center justify-center text-3xl border-2 border-[#eeb256]/40">
                {b.emoji}
              </div>
              <span className="text-xs font-bold text-[#5b4032] mt-1.5 max-w-[80px] text-center leading-tight">
                {b.name}
              </span>
            </div>
          ))}
        </div>

        <button
          onClick={() => {
            setVisible(false);
            setTimeout(onClose, 300);
          }}
          className="px-8 py-2.5 rounded-full bg-[#eeb256] text-amber-950 font-black text-sm shadow hover:scale-105 transition"
        >
          继续加油！
        </button>
      </div>
    </ClayOverlay>
  );
}
