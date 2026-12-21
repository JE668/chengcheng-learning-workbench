import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, fireEvent, cleanup, screen } from '@testing-library/react';
import { ClayOverlay } from './ClayOverlay';
import { resetDialogFocusForTests } from '@/lib/use-dialog-focus';

function Harness({ modal = true }: { modal?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button onClick={() => setOpen(true)}>打开弹层</button>
      <button>后面的按钮</button>
      {open && (
        <ClayOverlay tone="dim" modal={modal} onClose={() => setOpen(false)} aria-label="测试弹层">
          <div>
            <button onClick={() => setOpen(false)}>关闭</button>
            <button>中间按钮</button>
          </div>
        </ClayOverlay>
      )}
    </div>
  );
}

afterEach(() => {
  cleanup();
  resetDialogFocusForTests();
  document.body.style.overflow = '';
  document.body.style.paddingRight = '';
});

describe('ClayOverlay · 对话框焦点管理', () => {
  it('打开弹层后焦点进入第一个可聚焦元素，背景滚动被锁', () => {
    render(<Harness />);
    const opener = screen.getByText('打开弹层');
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByText('关闭')).toBe(document.activeElement);
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('Tab 在最后一个按钮时回到第一个，Shift+Tab 在第一个时到最后一个', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('打开弹层'));
    const first = screen.getByText('关闭');
    const last = screen.getByText('中间按钮');
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
  });

  it('焦点跑到弹层外时按 Tab 会被拉回弹层', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('打开弹层'));
    const outside = screen.getByText('后面的按钮');
    outside.focus();
    expect(document.activeElement).toBe(outside);
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByText('关闭'));
  });

  it('关闭后恢复背景滚动并把焦点还给打开它的按钮', () => {
    render(<Harness />);
    const opener = screen.getByText('打开弹层');
    opener.focus();
    fireEvent.click(opener);
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByText('关闭'));
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(opener);
  });

  it('非模态遮罩（modal=false）不抢焦点、不锁滚动', () => {
    render(<Harness modal={false} />);
    const opener = screen.getByText('打开弹层');
    opener.focus();
    fireEvent.click(opener);
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).toBe('');
  });

  it('两层弹层只锁一次滚动，里层关掉后外层仍锁着', () => {
    function Nested() {
      const [outer, setOuter] = useState(false);
      const [inner, setInner] = useState(false);
      return (
        <div>
          <button onClick={() => setOuter(true)}>开外层</button>
          {outer && (
            <ClayOverlay onClose={() => setOuter(false)} aria-label="外层">
              <button onClick={() => setInner(true)}>开里层</button>
              {inner && (
                <ClayOverlay onClose={() => setInner(false)} aria-label="里层">
                  <button onClick={() => setInner(false)}>关里层</button>
                </ClayOverlay>
              )}
            </ClayOverlay>
          )}
        </div>
      );
    }
    render(<Nested />);
    fireEvent.click(screen.getByText('开外层'));
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByText('开里层'));
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByText('关里层'));
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByText('开里层'));
    fireEvent.keyDown(window, { key: 'Escape' });
    // 里层关了，外层仍在 → 滚动仍锁
    expect(document.body.style.overflow).toBe('hidden');
  });
});

describe('ClayOverlay · 挂到 document.body（不受祖先 transform / 层叠上下文影响）', () => {
  it('父节点直接是 document.body，不再是带 transform 的宿主容器的后代', () => {
    const { container } = render(
      <div
        data-testid="host"
        style={{
          transform: 'translateY(0) scale(1)',
          filter: 'blur(0px)',
          position: 'relative',
          zIndex: 40,
        }}
      >
        <ClayOverlay onClose={() => {}} aria-label="嵌在动画容器里的弹层">
          <div>
            <button>确定</button>
          </div>
        </ClayOverlay>
      </div>
    );
    const dialog = screen.getByRole('dialog', { name: '嵌在动画容器里的弹层' });
    expect(dialog.parentElement).toBe(document.body);
    expect(container.contains(dialog)).toBe(false);
    expect(container.querySelector('[data-testid="host"]')).not.toBeNull();
  });
});
