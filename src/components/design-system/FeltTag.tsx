import * as React from 'react';
import { cn } from '@/components/atomic/utils';
import { FELT_TONE_CLASS, type FeltTone } from './FeltCard';

/** 毛毡小标签：学科角标、难度角标、「新」角标。 */

export interface FeltTagProps {
  tone?: FeltTone;
  stitched?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FeltTag({ tone = 'cream', stitched = true, children, className }: FeltTagProps) {
  return (
    <span className={cn('felt-tag', FELT_TONE_CLASS[tone], stitched && 'felt-stitched', className)}>
      {children}
    </span>
  );
}
