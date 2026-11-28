'use client';

import { useEffect } from 'react';

/**
 * Esc 关闭弹层（第六轮评审 P3）。
 *
 * 审计结果：全仓 10 个 `fixed inset-0` 弹层里，role="dialog" 0 个、aria-modal 0 个、
 * Esc 处理 0 处。对孩子来说，这意味着「关不掉」——尤其笔顺动画、晚安故事、眼睛休息
 * 这几个全屏遮罩，只能去点那个小小的「关闭」按钮。
 *
 * 用法：
 *   useEscapeToClose(onClose);          // 常驻挂载的弹层传 active
 *   useEscapeToClose(onClose, open);    // 条件渲染的弹层也传 active，保险
 */
export function useEscapeToClose(onClose: () => void, active = true) {
  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // 弹层叠弹层时只关最上面那层：谁最后挂上谁先收到
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, active]);
}
