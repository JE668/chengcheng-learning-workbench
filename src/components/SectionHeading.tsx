import type { ReactNode } from 'react';
import { cn } from '@/components/atomic/utils';

/**
 * 统一的二级区块标题：图标 + 标题 + 右侧提示/操作，全站风格一致。
 *
 * 2026-11-29：此前这个组件没有任何调用方，而且自带两个会在手机上出事的写法——
 * `flex items-center justify-between`（不换行）和 `hint hidden sm:block`（手机直接
 * 隐藏提示）。现在改成可换行、提示在手机上也显示（降一档字号），并开始实际使用，
 * 避免每个页面再手写同一段标题行。
 */
export function SectionHeading({
  icon,
  title,
  hint,
  action,
  className = '',
}: {
  icon?: string;
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn('mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1', className)}
    >
      <h2 className="section-title flex min-w-0 flex-wrap items-center gap-2">
        {icon && <span aria-hidden>{icon}</span>}
        <span className="break-words">{title}</span>
      </h2>
      {(hint || action) && (
        <div className="flex flex-wrap items-center gap-2">
          {hint && <span className="text-xs sm:text-sm text-[#6b5040]">{hint}</span>}
          {action}
        </div>
      )}
    </div>
  );
}
