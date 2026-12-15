'use client';

import { useEffect, type RefObject } from 'react';

/**
 * 弹层焦点管理（ClayOverlay 的统一行为）。
 *
 * 之前 ClayOverlay 只做三件事：Esc 关闭、点背景关闭、统一层级与遮罩配色；
 * 真正打开一个弹层后还有三件 ECMAScript/浏览器常识没人管：
 *   1. 焦点陷阱：按 Tab 会跑到背后的页面（读屏用户根本不知道弹层在哪）；
 *   2. 背景滚动锁：弹层开着时底层页面还能跟着滚；
 *   3. 焦点归还：关闭后焦点掉到 body，键盘用户得从头 Tab 回来。
 *
 * 这里用引用计数锁 body 滚动：弹层叠弹层时最外层关掉才恢复。
 * 只给真正的对话框用（ClayOverlay 的 modal prop 控制）；
 * 星星雨 / 庆祝演出 / 导航抽屉这类视觉遮罩传 modal={false}。
 */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

let scrollLockCount = 0;
let savedBodyOverflow = '';
let savedBodyPaddingRight = '';

export function resetDialogFocusForTests(): void {
  scrollLockCount = 0;
  savedBodyOverflow = '';
  savedBodyPaddingRight = '';
}

function lockBodyScroll(): () => void {
  if (typeof document === 'undefined') return () => {};
  const body = document.body;
  if (scrollLockCount === 0) {
    savedBodyOverflow = body.style.overflow;
    savedBodyPaddingRight = body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    body.style.overflow = 'hidden';
    // 防止滚动条消失导致页面横向跳一下（桌面端才可能 > 0）
    if (scrollbar > 0) body.style.paddingRight = scrollbar + 'px';
  }
  scrollLockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    scrollLockCount = Math.max(0, scrollLockCount - 1);
    if (scrollLockCount === 0) {
      body.style.overflow = savedBodyOverflow;
      body.style.paddingRight = savedBodyPaddingRight;
    }
  };
}

export function useDialogFocus(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const node = ref.current;
    if (!node) return;
    const doc = node.ownerDocument;
    const opener = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;

    const releaseScroll = lockBodyScroll();

    const getFocusable = () =>
      Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.hasAttribute('inert') && el.getAttribute('aria-hidden') !== 'true'
      );

    // 初次打开：已经有子元素通过 autoFocus 拿到焦点就不抢；否则进第一个可聚焦元素，
    // 没有可聚焦元素就落在弹层容器本身（ClayOverlay 自带 tabIndex=-1）。
    if (!node.contains(doc.activeElement)) {
      const first = getFocusable()[0];
      (first ?? node).focus({ preventScroll: true });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = getFocusable();
      if (items.length === 0) {
        e.preventDefault();
        node.focus({ preventScroll: true });
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = doc.activeElement;
      const inside = current instanceof Node && node.contains(current);
      if (e.shiftKey) {
        if (!inside || current === first || current === node) {
          e.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else if (!inside || current === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    doc.addEventListener('keydown', onKeyDown, true);

    return () => {
      doc.removeEventListener('keydown', onKeyDown, true);
      releaseScroll();
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [ref, active]);
}
