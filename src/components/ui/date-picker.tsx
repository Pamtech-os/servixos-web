'use client';

import { useState, type ReactNode } from 'react';
import { format, isValid, parse, startOfDay } from 'date-fns';
import { CalendarDays } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

// ─── yyyy-MM-dd helpers ───────────────────────────────────────────────────────

export const DATE_VALUE_FORMAT = 'yyyy-MM-dd';

/**
 * Parses yyyy-MM-dd as a local date: new Date('2026-11-29') is UTC midnight, which is a day
 * early west of Greenwich.
 */
export function parseDateValue(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const date = parse(value, DATE_VALUE_FORMAT, new Date());
  return isValid(date) ? date : undefined;
}

export function formatDateValue(date: Date): string {
  return format(date, DATE_VALUE_FORMAT);
}

// ─── Styles ───────────────────────────────────────────────────────────────────

/**
 * `app` follows the dashboard theme. `site` is the public website's fixed light palette with the
 * business's brand colour, since the site is always light whatever the visitor's theme.
 */
export type DatePickerTheme = 'app' | 'site';
export type DatePickerSize = 'sm' | 'default' | 'lg';

const TRIGGER_SIZE: Record<DatePickerSize, string> = {
  sm: 'h-8 px-3 text-xs',
  default: 'h-10 px-3.5 text-sm',
  lg: 'px-4 py-3 text-sm',
};

interface TriggerTheme {
  base: string;
  value: string;
  placeholder: string;
  icon: string;
}

const TRIGGER_THEME: Record<DatePickerTheme, TriggerTheme> = {
  app: {
    base: 'border-input bg-background focus-visible:ring-ring',
    value: 'text-foreground',
    placeholder: 'text-muted-foreground',
    icon: 'text-muted-foreground',
  },
  site: {
    base: 'border-gray-200 bg-white',
    value: 'text-gray-900',
    placeholder: 'text-gray-400',
    icon: 'text-gray-400',
  },
};

const NAV_BUTTON = 'absolute flex h-7 w-7 items-center justify-center rounded-lg border';

const CALENDAR_CLASSES: Record<DatePickerTheme, Record<string, string>> = {
  app: {
    weekday: 'text-muted-foreground rounded-md w-9 font-normal text-[0.8rem]',
    day_button:
      'h-9 w-9 rounded-xl p-0 text-sm font-normal text-foreground transition-colors hover:bg-muted disabled:pointer-events-none',
    selected:
      '[&>button]:!bg-primary [&>button]:!text-primary-foreground [&>button]:hover:!bg-primary',
    today: '[&>button]:bg-muted [&>button]:font-semibold',
    outside: 'opacity-40',
    disabled: 'opacity-30',
    button_previous: cn(NAV_BUTTON, 'left-1 border-border text-muted-foreground hover:bg-muted'),
    button_next: cn(NAV_BUTTON, 'right-1 border-border text-muted-foreground hover:bg-muted'),
  },
  site: {
    weekday: 'text-gray-500 rounded-md w-9 font-normal text-[0.8rem]',
    day_button:
      'h-9 w-9 rounded-xl p-0 text-sm font-normal text-gray-900 transition-colors hover:bg-gray-100 disabled:pointer-events-none',
    selected:
      '[&>button]:!bg-[var(--site-brand)] [&>button]:!text-white [&>button]:hover:!bg-[var(--site-brand)]',
    today: '[&>button]:bg-gray-100 [&>button]:font-semibold',
    outside: 'opacity-40',
    disabled: 'opacity-30',
    button_previous: cn(NAV_BUTTON, 'left-1 border-gray-200 text-gray-600 hover:bg-gray-100'),
    button_next: cn(NAV_BUTTON, 'right-1 border-gray-200 text-gray-600 hover:bg-gray-100'),
  },
};

// ─── DatePicker ───────────────────────────────────────────────────────────────

export interface DatePickerProps {
  value: Date | undefined;
  onChange: (date: Date | undefined) => void;
  id?: string;
  placeholder?: string;
  /** Earliest / latest selectable day. */
  min?: Date;
  max?: Date;
  disabled?: boolean;
  /** date-fns pattern for the trigger label. */
  displayFormat?: string;
  size?: DatePickerSize;
  theme?: DatePickerTheme;
  /** Required with `theme="site"`: the business's primary colour. */
  brandColor?: string;
  /** Shows a "Clear" action for optional dates. */
  clearable?: boolean;
  invalid?: boolean;
  align?: 'start' | 'center' | 'end';
  className?: string;
  /** Replaces the default trigger; must be a single element that forwards its ref (e.g. Button). */
  children?: ReactNode;
}

/** The calendar picker used on the website booking page, shared across the app for uniformity. */
export function DatePicker({
  value,
  onChange,
  id,
  placeholder = 'Pick a date',
  min,
  max,
  disabled,
  displayFormat = 'EEEE, MMMM d, yyyy',
  size = 'default',
  theme = 'app',
  brandColor,
  clearable = false,
  invalid = false,
  align = 'start',
  className,
  children,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = value && isValid(value) ? value : undefined;
  const earliest = min ? startOfDay(min) : undefined;
  const latest = max ? startOfDay(max) : undefined;
  const themeStyles = TRIGGER_THEME[theme];

  const disabledDays = [
    ...(earliest ? [{ before: earliest }] : []),
    ...(latest ? [{ after: latest }] : []),
  ];

  const select = (date: Date | undefined) => {
    onChange(date);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        {children ?? (
          <button
            id={id}
            type='button'
            disabled={disabled}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-xl border text-left outline-none transition-colors focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
              TRIGGER_SIZE[size],
              themeStyles.base,
              invalid && 'border-destructive',
              className
            )}
            style={
              theme === 'site' && brandColor
                ? ({ '--tw-ring-color': brandColor } as React.CSSProperties)
                : undefined
            }
          >
            <span
              className={cn('truncate', selected ? themeStyles.value : themeStyles.placeholder)}
            >
              {selected ? format(selected, displayFormat) : placeholder}
            </span>
            <CalendarDays
              size={size === 'sm' ? 14 : 16}
              className={cn('shrink-0', themeStyles.icon)}
            />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className={cn(
          'w-auto p-0',
          theme === 'site' && 'border-gray-200 bg-white text-gray-900'
        )}
        style={
          theme === 'site' && brandColor
            ? ({ '--site-brand': brandColor } as React.CSSProperties)
            : undefined
        }
      >
        <Calendar
          mode='single'
          selected={selected}
          defaultMonth={selected ?? earliest ?? new Date()}
          startMonth={earliest}
          endMonth={latest}
          disabled={disabledDays}
          onSelect={(date) => {
            // Clicking the selected day again would deselect it; keep the value instead.
            if (date) select(date);
          }}
          classNames={CALENDAR_CLASSES[theme]}
          autoFocus
        />
        {clearable && selected && (
          <div
            className={cn(
              'border-t px-3 py-2 text-right',
              theme === 'site' ? 'border-gray-200' : 'border-border'
            )}
          >
            <button
              type='button'
              onClick={() => select(undefined)}
              className={cn(
                'text-xs font-medium hover:underline',
                theme === 'site' ? 'text-gray-500' : 'text-muted-foreground'
              )}
            >
              Clear date
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

// ─── DateValuePicker (yyyy-MM-dd strings) ─────────────────────────────────────

export interface DateValuePickerProps
  extends Omit<DatePickerProps, 'value' | 'onChange' | 'min' | 'max'> {
  /** yyyy-MM-dd, or '' when empty. */
  value: string;
  onChange: (value: string) => void;
  /** Earliest / latest selectable day as yyyy-MM-dd. */
  min?: string;
  max?: string;
}

/** DatePicker for forms that keep the date as a yyyy-MM-dd string. */
export function DateValuePicker({ value, onChange, min, max, ...props }: DateValuePickerProps) {
  return (
    <DatePicker
      {...props}
      value={parseDateValue(value)}
      onChange={(date) => onChange(date ? formatDateValue(date) : '')}
      min={parseDateValue(min)}
      max={parseDateValue(max)}
    />
  );
}
