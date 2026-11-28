'use client';

import { useUIStore } from '@/lib/stores';

/**
 * 全局 toast 出口（第六轮评审 P2-2）。
 *
 * 修复的问题：`useUIStore.showToast` 有 3 处调用（PwaRegister：离线 / 恢复在线 /
 * 离线数据同步完成），写入 `toasts` 数组后**全仓没有任何组件订阅它** ——
 * 于是这三句提示写了两年，一个像素都没显示过。构建期不报错、运行时不报错，
 * 只是永远不发生。这类"沉默失效"是设计系统里最难自查的一类。
 *
 * 现在这里是它的唯一渲染点：挂在根 layout，底部居中，最多同时显示 3 条，
 * 3 秒后由 store 自动移除；点一下可立即关闭。
 */
const TYPE_STYLES: Record<string, string> = {
  success: 'bg-emerald-500 text-white',
  error: 'bg-rose-500 text-white',
  info: 'bg-slate-700 text-white',
};

export default function ToastViewport() {
  const toasts = useUIStore((s) => s.toasts);
  const dismissToast = useUIStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      // role=status + aria-live=polite：屏幕阅读器会念出提示，但不打断正在读的内容。
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-6 z-[70] flex flex-col items-center gap-2 px-4 pointer-events-none"
    >
      {toasts.slice(-3).map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => dismissToast(t.id)}
          className={`pointer-events-auto max-w-[92vw] rounded-full px-4 py-2 text-sm font-semibold shadow-lg transition-transform active:scale-[0.98] ${TYPE_STYLES[t.type] ?? TYPE_STYLES.info}`}
        >
          {t.message}
        </button>
      ))}
    </div>
  );
}
