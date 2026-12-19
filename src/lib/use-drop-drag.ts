'use client';

import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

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
 * 触屏拖拽的通用实现：按住卡片 → 位移超过阈值后跟手（幽灵卡）→ 松手按坐标找投放区。
 *
 * 三条设计约束：
 * 1. 位移没超过阈值时**什么都不做**，交给 onClick，这样点选（含键盘 Enter/Space）永远是降级路径；
 * 2. pointerup / pointercancel 挂在 window 上，手指移出卡片范围也不会丢事件；
 * 3. 命中用 elementFromPoint().closest(selector)，幽灵卡必须 pointer-events-none，否则会挡住自己。
 */
export function useDropDrag({
  selector = '[data-drop]',
  onDrop,
  threshold = 8,
}: DropDragOptions): DropDrag {
  const [ghost, setGhost] = useState<DropGhost | null>(null);
  const draggedRef = useRef(false);
  const seqRef = useRef(0);

  const begin = useCallback(
    (payload: string, text: string, e: ReactPointerEvent<HTMLElement>) => {
      // 鼠标只认左键；触摸/笔没有 button 概念
      if (e.pointerType === 'mouse' && e.button !== 0) return;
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

      const finish = (ev: PointerEvent | null) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        setGhost(null);
        if (!moved) return;
        draggedRef.current = true;
        if (!ev) return;
        const el = findDrop(ev.clientX, ev.clientY);
        if (el) onDrop(payload, el);
      };
      const up = (ev: PointerEvent) => finish(ev);
      const cancel = () => finish(null);

      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
    },
    [onDrop, selector, threshold]
  );

  const consumeClick = useCallback(() => {
    if (!draggedRef.current) return false;
    draggedRef.current = false;
    return true;
  }, []);

  return { ghost, begin, consumeClick };
}
