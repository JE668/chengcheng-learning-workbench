'use client';

import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/components/atomic/utils';

/**
 * Claymorphism 卡片 —— 统一黏土拟态外观的单一入口。
 *
 * 设计规格（globals.css .clay-card / .clay-*）：
 * - 圆角 1.75rem (28px) → rounded-4xl
 * - 无 border，三重阴影表达充气感
 * - 主题色由 --clay-h / --clay-d 控制，类名 clay-pink | clay-violet | clay-gold | clay-cyan | clay-blue | clay-dark
 * - 支持渐变主题：gradient-pink-violet, gradient-gold-yellow, gradient-violet-purple, gradient-mint-emerald, gradient-pink-rose, gradient-blue-sky
 * - 按压态同步收紧阴影 + scale(0.97)
 *
 * 用法：
 *   <ClayCard theme="violet" className="p-8">内容</ClayCard>
 *   <ClayCard theme="gold" hoverable>可悬浮的卡片</ClayCard>
 *   <ClayCard theme="gradient-gold-yellow" className="p-8">渐变卡片</ClayCard>
 *   <ClayCard theme="gradient-pink-violet" href="/path">链接卡片</ClayCard>
 *
 * 内边距：默认 p-5，避免调用方忘写 padding 时文字/图标贴到圆角边上。
 * 需要全出血（头图、内部分区自带 padding）时显式传 p-0，twMerge 会让它覆盖默认值。
 */
interface ClayCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** 主题色：对应 globals.css 的 .clay-* 类，或渐变主题 */
  theme?:
    | 'pink'
    | 'violet'
    | 'gold'
    | 'cyan'
    | 'blue'
    | 'dark'
    // —— 兼容别名（历史代码在用，映射到已有 clay-* 类）——
    | 'purple'
    | 'secondary'
    | 'yellow'
    | 'mint'
    | 'gradient-pink-violet'
    | 'gradient-gold-yellow'
    | 'gradient-violet-purple'
    | 'gradient-mint-emerald'
    | 'gradient-pink-rose'
    | 'gradient-blue-sky'
    | 'gradient-purple-violet'
    | 'gradient-rose-amber';
  /** 是否启用悬浮/按压交互（默认 false，纯展示卡片） */
  hoverable?: boolean;
  /** 额外 className，会合并到基础 clay-card 之后 */
  className?: string;
  /** 作为其他元素渲染（如 <Link>、<section>、<article>） */
  as?: React.ElementType;
  /**
   * 链接地址。服务端组件传给客户端组件时只能传可序列化数据，不能传
   * `as={Link}` 这样的组件函数；传 href 后由本组件统一渲染 Next Link。
   */
  href?: string;
  /**
   * 是否铺主题底色（surface）。
   *
   * `.clay-*` 只给三层阴影上色，**不改背景** —— 背景始终是全局 .clay-card 的奶油色。
   * 于是 theme="pink" 与 theme="blue" 的卡片看上去一模一样，只有阴影色差；
   * 想让孩子一眼区分「语文/数学/英语」就必须显式上底色。
   *
   * - true：按 theme 取对应的浅底色（pink→bg-pink-50/80 …）
   * - 传主题名：指定底色（与阴影主题解耦，例如 theme="violet" surface="gold"）
   */
  surface?: boolean | ClayCardTheme;
}

export type ClayCardTheme = NonNullable<ClayCardProps['theme']>;

type ClayTheme = ClayCardTheme;

/**
 * 未知 theme 的兜底。
 *
 * 这里曾经有一个 `[key: string]: any` —— 出于「让 as={Link} 时能传 href」的好意，
 * 代价是**整个 props 的类型检查全部失效**：`theme: 'rose'`（THEME_MAP 里没有）、
 * `theme: 'yellow'`（当时也没有）都能编译通过，运行时查表得到 undefined，
 * 卡片退化成无主题色的白卡 —— 构建期沉默，运行时掉色。
 * 已实测付出的代价：(parent)/dashboard 的 4 张统计卡第 1 张没有颜色，因为那一处
 * 数组少写了 `as const`，字面量被宽化成 string。
 *
 * 现在 href 单独声明、类型检查恢复；同时保留运行时兜底 + 开发期告警，
 * 让「从 any 溜进来的未知值」也至少看得见颜色、且能被 console 揪出来。
 */
/**
 * surface 底色表：只放**浅色**底（50 档 + 少量透明度），保证深色标题与正文对比仍然够。
 * 渐变主题没有对应浅底，回落到 violet 的浅底而不是留白。
 */
const SURFACE_MAP: Partial<Record<ClayTheme, string>> = {
  pink: 'bg-pink-50/80',
  violet: 'bg-violet-50/80',
  gold: 'bg-amber-50/80',
  cyan: 'bg-cyan-50/80',
  blue: 'bg-sky-50/80',
  dark: 'bg-slate-100/80',
  purple: 'bg-violet-50/80',
  secondary: 'bg-violet-50/80',
  yellow: 'bg-amber-50/80',
  mint: 'bg-cyan-50/80',
};

const FALLBACK_THEME: ClayTheme = 'violet';

function resolveTheme(theme: string | undefined): string | undefined {
  if (!theme) return undefined;
  const hit = (THEME_MAP as Record<string, string | undefined>)[theme];
  if (hit) return hit;
  if (process.env.NODE_ENV !== 'production') {
    console.warn(
      '[ClayCard] 未知 theme：' +
        theme +
        '，已回退到 ' +
        FALLBACK_THEME +
        '。可选：' +
        Object.keys(THEME_MAP).join(' | ')
    );
  }
  return THEME_MAP[FALLBACK_THEME];
}

const THEME_MAP: Record<ClayTheme, string> = {
  pink: 'clay-pink',
  violet: 'clay-violet',
  gold: 'clay-gold',
  cyan: 'clay-cyan',
  blue: 'clay-blue',
  dark: 'clay-dark',
  // 兼容别名：历史调用方在用这些名字，映射到最接近的既有主题。
  // 不改成调用方的好处是 33 处用法零改动，且以后想换真身只动这里。
  purple: 'clay-violet', // 28 处：紫色系，等同 violet
  secondary: 'clay-violet', // 2 处：中性次要卡片
  yellow: 'clay-gold', // 2 处：黄色系，等同 gold
  mint: 'clay-cyan', // 1 处：薄荷青，就近映射 cyan
  'gradient-pink-violet': 'clay-gradient-pink-violet',
  'gradient-gold-yellow': 'clay-gradient-gold-yellow',
  'gradient-violet-purple': 'clay-gradient-violet-purple',
  'gradient-mint-emerald': 'clay-gradient-mint-emerald',
  'gradient-pink-rose': 'clay-gradient-pink-rose',
  'gradient-blue-sky': 'clay-gradient-blue-sky',
  'gradient-purple-violet': 'clay-gradient-purple-violet',
  'gradient-rose-amber': 'clay-gradient-rose-amber',
};

const ClayCard = React.forwardRef<HTMLDivElement, ClayCardProps>(
  (
    { theme = 'violet', hoverable = false, className, as, href, surface, children, ...props },
    ref
  ) => {
    const Component = as ?? (href ? Link : 'div');
    // surface: true → 跟随 theme；传主题名 → 指定底色；不传 → 维持奶油底
    const surfaceTheme = surface === true ? theme : surface || undefined;
    const surfaceClass = surfaceTheme
      ? (SURFACE_MAP[surfaceTheme] ?? SURFACE_MAP[FALLBACK_THEME])
      : undefined;
    const base = cn(
      'clay-card',
      resolveTheme(theme),
      // 默认内边距：卡片内容不贴边。className 里的 p-* / p-0 由 twMerge 覆盖。
      'p-5',
      surfaceClass,
      hoverable &&
        'transition-all duration-300 hover:shadow-[0_16px_32px_-8px_rgba(0,0,0,0.15)] active:scale-[0.98]',
      className
    );

    // When using polymorphic `as` prop, we need to handle ref correctly
    // For Link, we don't pass ref to avoid issues
    const isLink =
      Component === Link ||
      (typeof Component === 'object' &&
        (Component as unknown as { displayName?: string }).displayName === 'Link');

    return (
      <Component ref={isLink ? undefined : ref} className={base} href={href} {...props}>
        {children}
      </Component>
    );
  }
);

ClayCard.displayName = 'ClayCard';

export { ClayCard, type ClayCardProps };
