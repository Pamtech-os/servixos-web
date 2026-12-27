'use client';

import { useCallback, useMemo } from 'react';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { DEFAULT_CURRENCY, formatMoney, getCurrencySymbol, type MoneyFormatOptions } from '@/lib/money';

/** Formats amounts in the current business's own currency (from `/me`). */
export function useMoney() {
  const { profile } = useSubscription();
  const currency = profile?.currency ?? DEFAULT_CURRENCY;

  const format = useCallback(
    (amount: number, options?: MoneyFormatOptions) => formatMoney(amount, currency, options),
    [currency]
  );

  const symbol = useMemo(() => getCurrencySymbol(currency), [currency]);

  return { currency, symbol, format };
}
