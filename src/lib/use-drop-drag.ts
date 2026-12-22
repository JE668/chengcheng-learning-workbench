'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

/** 拖动中的幽灵卡片：x/y 是视口坐标（用 position: fixed 渲染） */
export interface DropGhost {
  id: number;
  text: string;
  x: number;
  y: number;
}

export interface DropDragOptions {
  /** 命中判定用的选择器，默认 '[data-drop]' */
  selector?: string;
  /** 松手时调用：payload 是卡片标识，el 是命中的投放区（带 data-drop 的那个元素） */
  onDrop: (payload: string, el: Element) => void;
  /** 位移超过多少像素才算「拖」（默认 8），低于它按点选处理 */
  threshold?: number;
}

export interface DropDrag {
  ghost: DropGhost | null;
  begin: (payload: string, text: string, e: ReactPointerEvent<HTMLElement>) => void;
  /** 刚结束一次拖拽时返回 true（用来压掉随后那次 click），并复位 */
  consumeClick: () => boolean;
}

/**
 * 拖拽松手后，紧随其后的那次 click 多久之内算「拖拽的尾巴」（毫秒）。
 * 超过这个窗口的点击一律按真实点选处理。
 */
export const DROP_CLICK_GUARD_MS = 350;

/**
 * 触屏拖拽的通用实现：按住卡片 → 位移超过阈值后跟手（幽灵卡）→ 松手按坐标找投放区。
 *
 * 四条设计约束：
 * 1. 位移没超过阈值时**什么都不做**，交给 onClick，这样点选（含键盘 Enter/Space）永远是降级路径；
 * 2. pointerup / pointercancel 挂在 window 上，手指移出卡片范围也不会丢事件；
 * 3. 命中用 elementFromPoint().closest(selector)，幽灵卡必须 pointer-events-none，否则会挡住自己；
 * 4. 「压掉拖拽尾巴 click」的标记带过期时间：拖拽结束时浏览器常常不补发 click
 *    （触摸拖拽、或 pointerup 落在别的元素上时 click 会落到公共祖先，没人调用 consumeClick），
 *    没有过期时间的话它会一直留到下一次真实点选，把那张卡片吞掉。任意一次新的 pointerdown
 *    （哪怕按在没接 begin 的台阶/筐上，capture 阶段就能听到）也会立刻作废旧标记。
 */
export function useDropDrag({
  selector = '[data-drop]',
  onDrop,
  threshold = 8,
}: DropDragOptions): DropDrag {
  const [ghost, setGhost] = useState<DropGhost | null>(null);
  const suppressRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 压制窗口期间挂在 window(capture) 上的 pointerdown 监听：新手势一出现就作废旧标记 */
  const armClearRef = useRef<(() => void) | null>(null);
  /** 当前这次拖拽挂在 window 上的三个监听；组件在拖到一半卸载时用它收尾 */
  const detachRef = useRef<(() => void) | null>(null);
  const seqRef = useRef(0);

  const clearSuppress = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (armClearRef.current) {
      window.removeEventListener('pointerdown', armClearRef.current, true);
      armClearRef.current = null;
    }
    suppressRef.current = false;
  }, []);

  useEffect(
    () => () => {
      detachRef.current?.();
      detachRef.current = null;
      clearSuppress();
    },
    [clearSuppress]
  );

  const begin = useCallback(
    (payload: string, text: string, e: ReactPointerEvent<HTMLElement>) => {
      // 鼠标只认左键；触摸/笔没有 button 概念
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      // 新的按下就是一次全新的交互：上一次拖拽遗留的压制窗口立刻作废
      clearSuppress();
      const startX = e.clientX;
      const startY = e.clientY;
      let moved = false;
      seqRef.current += 1;
      const id = seqRef.current;

      /** 先按命中元素找投放区，再按矩形兜底（jsdom、幽灵卡遮挡时前者会落空） */
      const findDrop = (x: number, y: number): Element | null => {
        const hit =
          typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
        const direct = hit ? (hit.closest(selector) as Element | null) : null;
        if (direct) return direct;
        for (const candidate of Array.from(document.querySelectorAll(selector))) {
          const r = candidate.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return candidate;
        }
        return null;
      };

      const move = (ev: PointerEvent) => {
        if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < threshold) return;
        moved = true;
        setGhost({ id, text, x: ev.clientX, y: ev.clientY });
      };

      function detach() {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        if (detachRef.current === detach) detachRef.current = null;
      }

      function finish(ev: PointerEvent | null) {
        detach();
        setGhost(null);
        if (!moved) return;
        // 进入压制窗口：吞掉拖拽尾巴上的那一次 click；窗口过去自动放开，不会留成陈旧标记
        clearSuppress();
        suppressRef.current = true;
        const onAnyPointerDown = () => clearSuppress();
        armClearRef.current = onAnyPointerDown;
        window.addEventListener('pointerdown', onAnyPointerDown, true);
        timerRef.current = setTimeout(() => {
          clearSuppress();
        }, DROP_CLICK_GUARD_MS);
        if (!ev) return;
        const el = findDrop(ev.clientX, ev.clientY);
        if (el) onDrop(payload, el);
      }
      function up(ev: PointerEvent) {
        finish(ev);
      }
      function cancel() {
        finish(null);
      }

      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      detachRef.current = detach;
    },
    [onDrop, selector, threshold, clearSuppress]
  );

  const consumeClick = useCallback(() => {
    if (!suppressRef.current) return false;
    clearSuppress();
    return true;
  }, [clearSuppress]);

  return { ghost, begin, consumeClick };
}
