import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/components/atomic/utils';
import type { ClayCardTheme } from './ClayCard';

/**
 * 毛毡卡片 —— 黏土毛毡主题在 2D 页面上的单一入口。
 *
 * 与 ClayCard 的分工：
 * - ClayCard 用三重阴影表现「充气软糖」，适合按钮、弹窗这类要「弹一下」的表面；
 * - FeltCard 用布料底色 + 手缝虚线 + 绒毛颗粒表现「手工缝上去的一块布」，
 *   适合关卡卡、徽章墙、任务卡这类要被「收藏」的东西。
 *
 * 用法：
 *   <FeltCard tone="mint" className="p-4">语文</FeltCard>
 *   <FeltCard tone="peach" href="/games/make-ten">继续闯关</FeltCard>
 *   <FeltCard tone="cream" stitched={false}>不要缝线</FeltCard>
 */

export type FeltTone = 'cream' | 'mint' | 'peach' | 'rose' | 'lilac' | 'sky' | 'sand';

/** 旧 ClayCard 主题到毛毡布料色的唯一映射（迁移期兼容 theme= 写法）。 */
export const LEGACY_THEME_TO_TONE: Record<ClayCardTheme, FeltTone> = {
  pink: 'rose',
  violet: 'lilac',
  gold: 'sand',
  cyan: 'sky',
  blue: 'sky',
  dark: 'sand',
  purple: 'lilac',
  secondary: 'lilac',
  yellow: 'sand',
  mint: 'mint',
  'gradient-pink-violet': 'rose',
  'gradient-gold-yellow': 'peach',
  'gradient-violet-purple': 'lilac',
  'gradient-mint-emerald': 'mint',
  'gradient-pink-rose': 'rose',
  'gradient-blue-sky': 'sky',
  'gradient-purple-violet': 'lilac',
  'gradient-rose-amber': 'peach',
};

/** 色名到 CSS 类的唯一映射：写死字面量，类名护栏测试才扫得到。 */
export const FELT_TONE_CLASS: Record<FeltTone, string> = {
  cream: 'felt-cream',
  mint: 'felt-mint',
  peach: 'felt-peach',
  rose: 'felt-rose',
  lilac: 'felt-lilac',
  sky: 'felt-sky',
  sand: 'felt-sand',
};

export interface FeltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** 布料色，默认奶油（页面底色同款，最不抢眼） */
  tone?: FeltTone;
  /** 迁移期兼容：旧 ClayCard 的 theme 写法，自动映射到布料色；tone 优先。 */
  theme?: ClayCardTheme;
  /** 悬浮时轻轻抬起（旧 ClayCard 的 hoverable）。 */
  hoverable?: boolean;
  /** 是否画一圈手缝虚线，默认 true */
  stitched?: boolean;
  /** 是否用更密的绒毛颗粒（头像底板、大标题卡） */
  grainy?: boolean;
  /** 传了就是链接卡；服务端组件只能传字符串，不能传组件函数 */
  href?: string;
}

export function FeltCard({
  tone,
  theme,
  hoverable = false,
  stitched = true,
  grainy = false,
  href,
  className,
  children,
  ...rest
}: FeltCardProps) {
  const resolvedTone: FeltTone = tone ?? (theme ? LEGACY_THEME_TO_TONE[theme] : 'cream');
  const cls = cn(
    'felt-card',
    FELT_TONE_CLASS[resolvedTone],
    hoverable &&
      'transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_20px_-12px_rgba(150,96,66,0.5)]',
    stitched && 'felt-stitched',
    grainy && 'felt-grain',
    'p-5',
    className
  );

  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }

  return (
    <div className={cls} {...rest}>
      {children}
    </div>
  );
}
