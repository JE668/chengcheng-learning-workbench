import type { ReactNode } from 'react';
import { cn } from '@/components/atomic/utils';

/**
 * 页面一级标题：标题 + 右侧操作/统计。
 *
 * 为什么要有这个组件：全站 43 个页面此前各写各的
 * `<div class="flex items-center justify-between"><h1 class="page-title">…`。
 * 这些写法在 390px 手机上会把标题和右侧统计挤成一行，直到溢出（2026-11-29
 * 在城堡/商城/萌可小屋都复现过）。统一收口后：
 *   - 默认 flex-wrap：右侧内容放不下就换行，不再挤压标题；
 *   - 标题 break-words：长名字不会顶出卡片；
 *   - actions 自己决定横排/竖排，页面不再关心断点。
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  className = '',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h1 className="page-title min-w-0 break-words">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {subtitle && <p className="text-[#6b5040] mt-1">{subtitle}</p>}
    </div>
  );
}
