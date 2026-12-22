import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DROP_CLICK_GUARD_MS, useDropDrag, type DropDrag } from '@/lib/use-drop-drag';

type BeginFn = DropDrag['begin'];
type Ptr = Parameters<BeginFn>[2];

/** 按下事件的替身：jsdom 没有 PointerEvent，begin 只读 pointerType / button / clientX / clientY */
function ptr(x: number, y: number, extra: { pointerType?: string; button?: number } = {}): Ptr {
  return { pointerType: 'touch', button: 0, clientX: x, clientY: y, ...extra } as unknown as Ptr;
}

/** window 上的 pointermove / pointerup / pointercancel */
function win(type: 'pointermove' | 'pointerup' | 'pointercancel', x = 0, y = 0) {
  return new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
  });
}

const doc = document as unknown as { elementFromPoint?: (x: number, y: number) => Element | null };

describe('useDropDrag · 拖拽与点选的交接', () => {
  let dropEl: HTMLDivElement;
  let hadOwn: boolean;
  let original: unknown;

  beforeEach(() => {
    dropEl = document.createElement('div');
    dropEl.setAttribute('data-drop', 'slot');
    document.body.appendChild(dropEl);
    hadOwn = Object.prototype.hasOwnProperty.call(document, 'elementFromPoint');
    original = doc.elementFromPoint;
    doc.elementFromPoint = vi.fn(() => dropEl);
  });

  afterEach(() => {
    cleanup();
    dropEl.remove();
    if (hadOwn) doc.elementFromPoint = original as typeof doc.elementFromPoint;
    else delete doc.elementFromPoint;
    vi.useRealTimers();
  });

  function setup() {
    const onDrop = vi.fn();
    const hook = renderHook(() => useDropDrag({ onDrop }));
    const press = (x: number, y: number, extra: { pointerType?: string; button?: number } = {}) => {
      act(() => hook.result.current.begin('p', '台', ptr(x, y, extra)));
    };
    const move = (x: number, y: number) => {
      act(() => {
        window.dispatchEvent(win('pointermove', x, y));
      });
    };
    const release = (type: 'pointerup' | 'pointercancel' = 'pointerup', x = 0, y = 0) => {
      act(() => {
        window.dispatchEvent(win(type, x, y));
      });
    };
    return { onDrop, hook, press, move, release };
  }

  it('位移没到阈值：幽灵卡不出现，松手不算投放，也不压制点选', () => {
    const { onDrop, hook, press, move, release } = setup();
    press(10, 10);
    move(13, 13);
    expect(hook.result.current.ghost).toBeNull();
    release('pointerup', 13, 13);
    expect(onDrop).not.toHaveBeenCalled();
    expect(hook.result.current.consumeClick()).toBe(false);
  });

  it('拖过阈值：幽灵卡跟手，松手命中投放区触发 onDrop，紧随的一次 click 被吞一次', () => {
    const { onDrop, hook, press, move, release } = setup();
    press(10, 10);
    move(40, 40);
    expect(hook.result.current.ghost).toMatchObject({ text: '台', x: 40, y: 40 });
    release('pointerup', 40, 40);
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDrop.mock.calls[0][0]).toBe('p');
    expect(onDrop.mock.calls[0][1]).toBe(dropEl);
    expect(hook.result.current.ghost).toBeNull();
    expect(hook.result.current.consumeClick()).toBe(true);
    expect(hook.result.current.consumeClick()).toBe(false);
  });

  it('拖拽尾巴没有来 click：压制窗口一到就自动放开，下一次真实点选不再被吞', () => {
    vi.useFakeTimers();
    const { hook, press, move, release } = setup();
    press(10, 10);
    move(40, 40);
    release('pointerup', 40, 40);
    // 没人调用 consumeClick —— 旧实现在这里会一直挂着标记
    act(() => {
      vi.advanceTimersByTime(DROP_CLICK_GUARD_MS - 1);
    });
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(hook.result.current.consumeClick()).toBe(false);
  });

  it('上一次拖拽的尾巴还没来，新的一次按下就把旧标记作废', () => {
    const { onDrop, hook, press, move, release } = setup();
    press(10, 10);
    move(40, 40);
    release('pointerup', 40, 40);
    // 手指已经要按下一张卡：原地按下、原地抬起（纯点选）
    press(5, 5);
    release('pointerup', 5, 5);
    expect(hook.result.current.consumeClick()).toBe(false);
    expect(onDrop).toHaveBeenCalledTimes(1);
  });

  it('拖完马上按在没接 begin 的台阶/筐上：新的 pointerdown 直接作废旧标记', () => {
    vi.useFakeTimers();
    const { hook, press, move, release } = setup();
    press(10, 10);
    move(40, 40);
    release('pointerup', 40, 40);
    // 台阶按钮只接了 consumeClick、没接 begin：靠 window(capture) 的 pointerdown 兜底
    act(() => {
      document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    });
    expect(hook.result.current.consumeClick()).toBe(false);
  });

  it('压制窗口的 pointerdown 监听在点选/到期后会摘掉，不会越积越多', () => {
    vi.useFakeTimers();
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    try {
      const { press, move, release } = setup();
      const countDown = () =>
        add.mock.calls.filter((c) => c[0] === 'pointerdown').length -
        remove.mock.calls.filter((c) => c[0] === 'pointerdown').length;
      press(10, 10);
      move(40, 40);
      release('pointerup', 40, 40);
      expect(countDown()).toBe(1);
      act(() => {
        vi.advanceTimersByTime(DROP_CLICK_GUARD_MS + 1);
      });
      expect(countDown()).toBe(0);
    } finally {
      add.mockRestore();
      remove.mockRestore();
    }
  });

  it('pointercancel：幽灵卡消失、不触发 onDrop，窗口过后也不吞点选', () => {
    vi.useFakeTimers();
    const { onDrop, hook, press, move, release } = setup();
    press(10, 10);
    move(40, 40);
    expect(hook.result.current.ghost).not.toBeNull();
    release('pointercancel');
    expect(hook.result.current.ghost).toBeNull();
    expect(onDrop).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(DROP_CLICK_GUARD_MS + 1);
    });
    expect(hook.result.current.consumeClick()).toBe(false);
  });

  it('鼠标右键不进入拖拽', () => {
    const { onDrop, hook, press, move, release } = setup();
    press(10, 10, { pointerType: 'mouse', button: 2 });
    move(40, 40);
    expect(hook.result.current.ghost).toBeNull();
    release('pointerup', 40, 40);
    expect(onDrop).not.toHaveBeenCalled();
    expect(hook.result.current.consumeClick()).toBe(false);
  });

  it('elementFromPoint 落空时按投放区矩形兜底命中', () => {
    doc.elementFromPoint = vi.fn(() => null);
    dropEl.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 100,
        bottom: 100,
        width: 100,
        height: 100,
        toJSON: () => ({}),
      }) as DOMRect;
    const { onDrop, press, move, release } = setup();
    press(10, 10);
    move(50, 50);
    release('pointerup', 50, 50);
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDrop.mock.calls[0][1]).toBe(dropEl);
  });

  it('拖到一半卸载：window 上的监听被摘掉，松手不再触发 onDrop', () => {
    const { onDrop, press, move, unmount } = (() => {
      const s = setup();
      return { ...s, unmount: s.hook.unmount };
    })();
    press(10, 10);
    move(40, 40);
    unmount();
    act(() => {
      window.dispatchEvent(win('pointermove', 80, 80));
      window.dispatchEvent(win('pointerup', 80, 80));
    });
    expect(onDrop).not.toHaveBeenCalled();
  });
});
