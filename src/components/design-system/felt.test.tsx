import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FeltCard, FELT_TONE_CLASS, LEGACY_THEME_TO_TONE } from './FeltCard';
import { FeltButton } from './FeltButton';
import { FeltBadge } from './FeltBadge';
import { FeltTag } from './FeltTag';

/**
 * 毛毡组件的契约：
 * - 布料色必须落到对应的 felt-* 类（不是靠内联样式），
 * - 缝线是独立开关，关掉后不能还留着 felt-stitched，
 * - 徽章的未获得态要同时体现在 data-earned 与去色类上，
 * - href 必须是真链接（孩子端靠长按/新窗口打开，div + onClick 不认）。
 */

describe('FeltCard', () => {
  it('默认奶油布料 + 手缝边 + 内边距', () => {
    render(<FeltCard>语文</FeltCard>);
    const card = screen.getByText('语文');
    expect(card).toHaveClass('felt-card');
    expect(card).toHaveClass('felt-cream');
    expect(card).toHaveClass('felt-stitched');
    expect(card).toHaveClass('p-5');
  });

  it('换布料色只改 felt-* 类，不写内联背景', () => {
    render(<FeltCard tone="mint">数学</FeltCard>);
    const card = screen.getByText('数学');
    expect(card).toHaveClass('felt-mint');
    expect(card.getAttribute('style')).toBeNull();
  });

  it('stitched=false 后不再出现缝线类，grainy 追加颗粒密度类', () => {
    render(
      <FeltCard tone="peach" stitched={false} grainy>
        英语
      </FeltCard>
    );
    const card = screen.getByText('英语');
    expect(card).not.toHaveClass('felt-stitched');
    expect(card).toHaveClass('felt-grain');
  });

  it('href 渲染成 <a>，href 原样保留', () => {
    render(
      <FeltCard tone="sky" href="/games/make-ten">
        去闯关
      </FeltCard>
    );
    const link = screen.getByRole('link', { name: '去闯关' });
    expect(link).toHaveAttribute('href', '/games/make-ten');
    expect(link).toHaveClass('felt-sky');
  });

  it('每一种布料色都有独立类名，没有重复映射', () => {
    const classes = Object.values(FELT_TONE_CLASS);
    expect(new Set(classes).size).toBe(classes.length);
    expect(classes).toEqual([
      'felt-cream',
      'felt-mint',
      'felt-peach',
      'felt-rose',
      'felt-lilac',
      'felt-sky',
      'felt-sand',
    ]);
  });
});

describe('FeltBadge', () => {
  it('已获得：带图标与尺寸类，data-earned=true', () => {
    render(
      <FeltBadge tone="lilac" size="lg" icon="🏅">
        连续七天
      </FeltBadge>
    );
    const badge = screen.getByText('连续七天').parentElement as HTMLElement;
    expect(badge).toHaveClass('felt-badge');
    expect(badge).toHaveClass('felt-badge-lg');
    expect(badge).toHaveClass('felt-lilac');
    expect(badge).toHaveAttribute('data-earned', 'true');
    expect(badge).not.toHaveClass('felt-badge-locked');
    expect(screen.getByText('🏅')).toHaveAttribute('aria-hidden', 'true');
  });

  it('未获得：data-earned=false 且去色，但文字仍可被读屏', () => {
    render(
      <FeltBadge tone="rose" earned={false}>
        待点亮
      </FeltBadge>
    );
    const badge = screen.getByText('待点亮').parentElement as HTMLElement;
    expect(badge).toHaveAttribute('data-earned', 'false');
    expect(badge).toHaveClass('felt-badge-locked');
    expect(screen.getByText('待点亮')).toBeVisible();
  });
});

describe('FeltTag', () => {
  it('默认带缝线，可关闭', () => {
    const { rerender } = render(<FeltTag tone="sand">新</FeltTag>);
    expect(screen.getByText('新')).toHaveClass('felt-tag');
    expect(screen.getByText('新')).toHaveClass('felt-stitched');
    rerender(
      <FeltTag tone="sand" stitched={false}>
        新
      </FeltTag>
    );
    expect(screen.getByText('新')).not.toHaveClass('felt-stitched');
  });
});

describe('FeltCard 迁移兼容', () => {
  it('theme 走旧主题映射：gold→sand、cyan→sky、gradient-violet-purple→lilac', () => {
    const { rerender } = render(<FeltCard theme="gold">金</FeltCard>);
    expect(screen.getByText('金')).toHaveClass('felt-sand');
    expect(screen.getByText('金')).not.toHaveClass('felt-cream');
    rerender(<FeltCard theme="cyan">青</FeltCard>);
    expect(screen.getByText('青')).toHaveClass('felt-sky');
    rerender(<FeltCard theme="gradient-violet-purple">紫</FeltCard>);
    expect(screen.getByText('紫')).toHaveClass('felt-lilac');
  });

  it('tone 优先于 theme，且映射表覆盖全部旧主题', () => {
    render(
      <FeltCard tone="mint" theme="gold">
        优先级
      </FeltCard>
    );
    const card = screen.getByText('优先级');
    expect(card).toHaveClass('felt-mint');
    expect(card).not.toHaveClass('felt-sand');
    expect(Object.keys(LEGACY_THEME_TO_TONE).length).toBeGreaterThanOrEqual(18);
    for (const tone of Object.values(LEGACY_THEME_TO_TONE)) {
      expect(FELT_TONE_CLASS[tone]).toBeTruthy();
    }
  });

  it('hoverable 追加抬起反馈，默认不加', () => {
    const { rerender } = render(<FeltCard>静</FeltCard>);
    expect(screen.getByText('静').className).not.toContain('hover:-translate-y-0.5');
    rerender(<FeltCard hoverable>动</FeltCard>);
    expect(screen.getByText('动').className).toContain('hover:-translate-y-0.5');
  });
});

describe('FeltButton', () => {
  it('默认 brand：杏色渐变 + 暖棕字 + 硬阴影，不是紫色', () => {
    render(<FeltButton>保存</FeltButton>);
    const btn = screen.getByRole('button', { name: '保存' });
    expect(btn.className).toContain('from-[#f8b27a]');
    expect(btn.className).toContain('text-[#4a2c1c]');
    expect(btn.className).not.toContain('moko-violet');
  });

  it('outline 变体是白底暖边；href 渲染成链接', () => {
    render(
      <FeltButton variant="outline" href="/castle">
        去城堡
      </FeltButton>
    );
    const link = screen.getByRole('link', { name: '去城堡' });
    expect(link).toHaveAttribute('href', '/castle');
    expect(link.className).toContain('border-[#ecd6c1]');
  });

  it('loading 时有 aria-busy 且禁用', () => {
    render(<FeltButton loading>提交</FeltButton>);
    const btn = screen.getByRole('button');
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(btn).toBeDisabled();
  });
});
