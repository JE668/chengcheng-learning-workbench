'use client';

import { useEffect, useRef } from 'react';

/**
 * Esc 关闭弹层（第六轮评审 P3）。
 *
 * 审计结果：全仓 10 个 `fixed inset-0` 弹层里，role="dialog" 0 个、aria-modal 0 个、
 * Esc 处理 0 处。对孩子来说，这意味着「关不掉」——尤其笔顺动画、晚安故事、眼睛休息
 * 这几个全屏遮罩，只能去点那个小小的「关闭」按钮。
 *
 * 弹层叠弹层（弹层里再开确认框）时只关最上面那层：所有活跃的处理函数压进一个栈，
 * 只有栈顶响应 Escape。onClose 放进 ref，回调每次渲染换新身份也不会改变栈顺序。
 *
 * 用法：
 *   useEscapeToClose(onClose);          // 常驻挂载的弹层传 active
 *   useEscapeToClose(onClose, open);    // 条件渲染的弹层也传 active，保险
 */
const escapeStack: Array<{ onClose: () => void }> = [];

export function useEscapeToClose(onClose: () => void, active = true) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const entry = { onClose: () => onCloseRef.current() };
    escapeStack.push(entry);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // 弹层叠弹层时只关最上面那层：谁最后挂上谁先收到
      if (escapeStack[escapeStack.length - 1] !== entry) return;
      e.stopPropagation();
      e.preventDefault();
      entry.onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const i = escapeStack.indexOf(entry);
      if (i >= 0) escapeStack.splice(i, 1);
    };
  }, [active]);
}
