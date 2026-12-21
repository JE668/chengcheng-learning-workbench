'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/components/atomic/utils';
import { useEscapeToClose } from '@/lib/use-escape-key';
import { useDialogFocus } from '@/lib/use-dialog-focus';
import { useMountEffect } from '@/lib/use-mount-effect';

/**
 * 全屏遮罩层 —— 手写弹层的单一入口。
 *
 * 背景：此前 11 处各自手写 `fixed inset-0 flex items-center justify-center bg-black/40 ...`：
 * z 值散成 z-50 / z-[60] / z-[70] / z-[100] / z-[9999]，遮罩浓度 40% / 50% / 92%，
 * 有的带 backdrop-blur 有的不带，判断「谁盖住谁」只能靠逐个 grep。
 * 这里把「层级 + 遮罩风格 + 居中 + 内边距」收成三个 prop。
 *
 * 用法：
 *   <ClayOverlay tone="dim" level={50} padding="p-4">…</ClayOverlay>
 *   <ClayOverlay tone="blur" level={60} className="px-6">…</ClayOverlay>
 *   <ClayOverlay tone="night" level={70} padding="p-6">睡前模式</ClayOverlay>
 *
 * 遮罩层默认可点击关闭（传 onClose 时才生效）；不传 onClose 时点击无反应，
 * 由内部按钮决定出口，避免误触把孩子的答题进度关掉。
 */

/** 遮罩风格：dim 常规变暗 / blur 变暗+毛玻璃 / dense 更深 / night 星空 / day 暖白 / clear 完全透明 */
export type ClayOverlayTone = 'dim' | 'blur' | 'dense' | 'night' | 'day' | 'clear';

const TONE: Record<ClayOverlayTone, string> = {
  dim: 'bg-black/40',
  blur: 'bg-black/40 backdrop-blur-xs',
  dense: 'bg-black/50',
  night: 'bg-gradient-to-b from-[#1a1a2e]/92 to-[#2d2d44]/96',
  day: 'bg-gradient-to-b from-[#fff5f0]/97 to-[#ffe8dc]/97',
  clear: '',
};

/** 层级（z-index）。常用档位固定成联合类型，避免再出现 z-[9999] 这种无上限攀比。 */
export type ClayOverlayLevel = 50 | 60 | 70 | 100 | 9999;

export interface ClayOverlayProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: ClayOverlayTone;
  level?: ClayOverlayLevel;
  /** 遮罩层自身的内边距（弹层内容通常需要留边） */
  padding?: string;
  /** 点击遮罩关闭；不传则点击遮罩无反应 */
  onClose?: () => void;
  /** 点击遮罩是否关闭（默认 true，配合 onClose 使用） */
  closeOnBackdrop?: boolean;
  /**
   * 是否按「模态对话框」管理焦点与背景滚动（默认 true）。
   * 纯演出/提示遮罩（星星雨、庆祝演出）或 role="presentation" 的调用方自动跳过。
   */
  modal?: boolean;
}

export function ClayOverlay({
  tone = 'dim',
  level = 50,
  padding = '',
  onClose,
  closeOnBackdrop = true,
  modal = true,
  className,
  children,
  onClick,
  ...props
}: ClayOverlayProps) {
  // 挂到 document.body 再渲染（portal）：
  // 弹层是 position:fixed 的，但只要有任意祖先带 transform / filter / backdrop-filter /
  // perspective / contain（哪怕只是动画里残留的 identity 矩阵），fixed 就改为相对那个祖先
  // 定位，页面一长弹层就偏到屏幕外；祖先的 z-index 还会把弹层困在低层级里（护眼设置曾被
  // 底部导航盖住）。挪到 body 根下后，这两类问题与任何页面布局无关。
  // 首帧（含 SSR）不渲染：document 尚不存在，且能保证 hydration 两端输出一致。
  const [mounted, setMounted] = React.useState(false);
  // 用仓库统一的 useMountEffect，把 set-state-in-effect 的判定收敛在 use-mount-effect.ts。
  useMountEffect(() => setMounted(true));

  // Esc 关闭：孩子端弹层常常只有一个很小的关闭按钮，小手点不到；
  // 统一在这里挂 Esc，所有用 ClayOverlay 的弹层自动获得键盘出口。
  useEscapeToClose(() => onClose?.(), Boolean(onClose));

  const dialogRef = React.useRef<HTMLDivElement>(null);
  // role="presentation" 的调用方（导航抽屉遮罩）是纯视觉层，不能抢焦点。
  const trapFocus = modal && props.role !== 'presentation';
  // mounted 之后 dialog 节点才进 DOM；active 跟着翻成 true，效果重跑才能拿到 ref 并上焦点锁。
  useDialogFocus(dialogRef, trapFocus && mounted);

  const handleClick = onClose
    ? (e: React.MouseEvent<HTMLDivElement>) => {
        onClick?.(e);
        // 只在点击遮罩本体（非内容冒泡）时关闭
        if (closeOnBackdrop && e.target === e.currentTarget) onClose();
      }
    : onClick;

  if (!mounted) return null;

  return createPortal(
    <div
      ref={dialogRef}
      // 默认 dialog 语义；纯视觉遮罩的调用方通过 props 覆盖成
      // role="presentation" + aria-hidden="true"（Nav / StarBurst 等）
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className={cn(
        'fixed inset-0 flex items-center justify-center',
        level === 9999
          ? 'z-[9999]'
          : level === 100
            ? 'z-[100]'
            : level === 70
              ? 'z-[70]'
              : level === 60
                ? 'z-[60]'
                : 'z-50',
        TONE[tone],
        padding,
        className
      )}
      onClick={handleClick}
      {...props}
    >
      {children}
    </div>,
    document.body
  );
}
