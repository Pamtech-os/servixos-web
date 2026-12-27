'use client';

import type { ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';
import { useMoney } from '@/hooks/use-money';
import { cn } from '@/lib/utils';

/** Any icon that takes Lucide's size/className: a Lucide icon or `CurrencyIcon`. */
export type IconComponent = ComponentType<Pick<LucideProps, 'size' | 'className'>>;

/** Drop-in for a Lucide money icon that shows the business's own currency symbol (₦, €, $…). */
export function CurrencyIcon({ size = 24, className }: Pick<LucideProps, 'size' | 'className'>) {
  const { symbol } = useMoney();

  return (
    <span
      aria-hidden='true'
      className={cn('inline-flex items-center justify-center font-bold leading-none', className)}
      style={{ width: size, height: size, fontSize: size }}
    >
      {symbol}
    </span>
  );
}
