'use client';

import { useSyncExternalStore } from 'react';
import { useTheme } from 'next-themes';
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useT } from '@/i18n/I18nProvider';
import { cn } from '@/lib/utils';

type ThemeMode = 'light' | 'dark' | 'system';

const MODES: { value: ThemeMode; icon: LucideIcon; labelKey: `theme.${ThemeMode}` }[] = [
  { value: 'light', icon: Sun, labelKey: 'theme.light' },
  { value: 'dark', icon: Moon, labelKey: 'theme.dark' },
  { value: 'system', icon: Monitor, labelKey: 'theme.system' },
];

const noopSubscribe = () => () => {};

interface ThemeToggleProps {
  /** `floating` pins an icon-only switch to the top corner (auth screens); `inline` fills its container with labels (sidebar). */
  variant?: 'floating' | 'inline';
  className?: string;
}

const ThemeToggle = ({ variant = 'floating', className }: ThemeToggleProps) => {
  const t = useT();
  const { theme, setTheme } = useTheme();
  // The stored choice is only known on the client; hold off on highlighting until then to avoid a hydration mismatch.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const active = mounted ? (theme ?? 'system') : null;
  const isInline = variant === 'inline';

  return (
    <div
      role='radiogroup'
      aria-label={t('theme.label')}
      className={cn(
        'flex items-center gap-0.5 rounded-full border border-border p-0.5',
        isInline
          ? 'w-full rounded-lg bg-muted/50'
          : 'absolute end-4 top-4 z-20 bg-card/80 shadow-md backdrop-blur-sm',
        className,
      )}
    >
      {MODES.map(({ value, icon: Icon, labelKey }) => {
        const selected = active === value;
        const label = t(labelKey);
        return (
          <button
            key={value}
            type='button'
            role='radio'
            aria-checked={selected}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              'flex items-center justify-center gap-1.5 text-xs font-medium transition-colors',
              isInline ? 'flex-1 rounded-md px-2 py-1.5' : 'rounded-full p-2',
              selected
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon size={isInline ? 14 : 16} />
            {isInline && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
};

export default ThemeToggle;
