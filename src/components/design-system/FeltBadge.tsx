import * as React from 'react';
import { cn } from '@/components/atomic/utils';
import { FELT_TONE_CLASS, type FeltTone } from './FeltCard';

/**
 * 毛毡徽章 —— 成就墙、学科统计、关卡结算里的「贴布徽章」。
 *
 * 未点亮（earned=false）时去色但仍保留形状：孩子能看见「这里有个位置」,
 * 比整块灰掉更容易形成收集欲。
 */

export interface FeltBadgeProps {
  tone?: FeltTone;
  size?: 'sm' | 'md' | 'lg';
  /** 是否已获得，默认 true */
  earned?: boolean;
  /** 左侧图标（emoji 或 SVG），会标 aria-hidden */
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function FeltBadge({
  tone = 'cream',
  size = 'md',
  earned = true,
  icon,
  children,
  className,
}: FeltBadgeProps) {
  return (
    <span
      data-earned={earned ? 'true' : 'false'}
      className={cn(
        'felt-badge',
        FELT_TONE_CLASS[tone],
        'felt-badge-' + size,
        'felt-stitched',
        !earned && 'felt-badge-locked',
        className
      )}
    >
      {icon ? (
        <span aria-hidden className="text-base leading-none">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
    </span>
  );
}
