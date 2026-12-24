import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/components/atomic/utils';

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
  /** 是否画一圈手缝虚线，默认 true */
  stitched?: boolean;
  /** 是否用更密的绒毛颗粒（头像底板、大标题卡） */
  grainy?: boolean;
  /** 传了就是链接卡；服务端组件只能传字符串，不能传组件函数 */
  href?: string;
}

export function FeltCard({
  tone = 'cream',
  stitched = true,
  grainy = false,
  href,
  className,
  children,
  ...rest
}: FeltCardProps) {
  const cls = cn(
    'felt-card',
    FELT_TONE_CLASS[tone],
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
