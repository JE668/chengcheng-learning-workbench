'use client';

import * as React from 'react';
import Link from 'next/link';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import {
  cn,
  focusRing,
  disabledStyles,
  transitionBase,
  activeScale,
} from '@/components/atomic/utils';

/**
 * 毛毡按钮 —— 旧 ClayButton 的毛毡替身。
 *
 * props 与 ClayButton 对齐（variant/size/fullWidth/loading/leftIcon/rightIcon/asChild/as/href），
 * 因此页面迁移只需换标签与 import。配色全部落到暖棕 / 杏 / 薄荷 / 丁香 / 沙色，
 * 按压时阴影收紧而不是整颗按钮缩小，保持「按进毛毡里」的手感。
 */
export const feltButtonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 rounded-2xl font-bold',
    transitionBase,
    focusRing,
    disabledStyles,
    activeScale,
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] text-[#4a2c1c] shadow-[0_4px_0_#c97c48] hover:brightness-[1.03]',
        brand:
          'bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] text-[#4a2c1c] shadow-[0_4px_0_#c97c48] hover:brightness-[1.03]',
        gold: 'bg-gradient-to-b from-[#ffd79a] to-[#f6b96b] text-[#5b3a12] shadow-[0_4px_0_#d99a4e] hover:brightness-[1.03]',
        violet:
          'bg-gradient-to-b from-[#d9c8ee] to-[#c3abe0] text-[#4c3a63] shadow-[0_4px_0_#a98cc9] hover:brightness-[1.03]',
        mint: 'bg-gradient-to-b from-[#a8dcc1] to-[#84c9a9] text-[#22503c] shadow-[0_4px_0_#6fae90] hover:brightness-[1.03]',
        outline:
          'border-2 border-[#ecd6c1] bg-white text-[#5b4032] shadow-[0_3px_0_#ecd6c1] hover:bg-[#fdf3e7]',
        ghost: 'bg-transparent text-[#6b5040] hover:bg-[#fdf3e7]',
        destructive:
          'bg-gradient-to-b from-[#f3a09a] to-[#e2796f] text-[#4a1f1c] shadow-[0_4px_0_#bd5a51] hover:brightness-[1.03]',
        secondary: 'bg-[#f5e7d8] text-[#5b4032] shadow-[0_3px_0_#e2c9ae] hover:bg-[#f8ecdf]',
      },
      size: {
        xs: ['h-7 px-2.5 text-xs'],
        sm: ['h-8 px-3 text-sm'],
        md: ['h-10 px-4 text-base'],
        lg: ['h-11 px-6 text-lg'],
        xl: ['h-12 px-8 text-xl'],
        icon: ['h-10 w-10 p-0', 'min-h-[44px] min-w-[44px]'],
      },
      fullWidth: { true: 'w-full', false: '' },
      loading: { true: 'relative cursor-wait', false: '' },
    },
    defaultVariants: { variant: 'brand', size: 'md', fullWidth: false, loading: false },
  }
);

const FELT_BUTTON_VARIANTS = [
  'primary',
  'brand',
  'gold',
  'violet',
  'mint',
  'outline',
  'ghost',
  'destructive',
  'secondary',
] as const;

export type FeltButtonVariant = (typeof FELT_BUTTON_VARIANTS)[number];

function resolveVariant(variant: string | null | undefined): FeltButtonVariant | undefined {
  if (variant == null) return undefined;
  if ((FELT_BUTTON_VARIANTS as readonly string[]).includes(variant)) {
    return variant as FeltButtonVariant;
  }
  if (process.env.NODE_ENV !== 'production') {
    console.warn('[FeltButton] 未知 variant：' + variant + '，已回退到 brand。');
  }
  return 'brand';
}

interface FeltButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof feltButtonVariants> {
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  asChild?: boolean;
  as?: React.ElementType;
  href?: string;
  target?: React.HTMLAttributeAnchorTarget;
  rel?: string;
}

const FeltButton = React.forwardRef<HTMLButtonElement, FeltButtonProps>(
  (
    {
      className,
      variant,
      size,
      fullWidth,
      loading,
      leftIcon,
      rightIcon,
      asChild = false,
      disabled,
      children,
      as,
      href,
      ...props
    },
    ref
  ) => {
    const isLoading = loading || disabled;
    const Comp = asChild ? Slot : (as ?? (href ? Link : 'button'));
    const isLink =
      Comp === Link ||
      as === Link ||
      (typeof as === 'object' &&
        (as as unknown as { displayName?: string }).displayName === 'Link');

    return (
      <Comp
        ref={isLink ? undefined : ref}
        className={cn(
          feltButtonVariants({ variant: resolveVariant(variant), size, fullWidth, loading }),
          className
        )}
        href={href}
        disabled={isLink ? undefined : isLoading || disabled}
        aria-busy={isLoading}
        aria-disabled={isLoading || disabled}
        {...props}
      >
        {isLoading ? (
          <>
            <svg
              className="mr-2 h-4 w-4 animate-spin"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            {children}
          </>
        ) : (
          <>
            {leftIcon && (
              <span className="flex-shrink-0" aria-hidden="true">
                {leftIcon}
              </span>
            )}
            {children}
            {rightIcon && (
              <span className="flex-shrink-0" aria-hidden="true">
                {rightIcon}
              </span>
            )}
          </>
        )}
      </Comp>
    );
  }
);

FeltButton.displayName = 'FeltButton';

export { FeltButton };
export type { FeltButtonProps };
