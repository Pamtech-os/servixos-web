'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/I18nProvider';
import type { WebsiteBookingServiceOption } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const nameKey = (name: string) => name.trim().toLowerCase();

/** Why the list cannot be saved yet, or null. */
export function serviceOptionsProblem(
  options: WebsiteBookingServiceOption[]
): 'empty' | 'duplicate' | 'noneEnabled' | null {
  if (options.some((option) => !option.name.trim())) return 'empty';
  // Hash set of normalised names: O(n) duplicate check.
  const seen = new Set<string>();
  for (const option of options) {
    const key = nameKey(option.name);
    if (seen.has(key)) return 'duplicate';
    seen.add(key);
  }
  if (!options.some((option) => option.enabled)) return 'noneEnabled';
  return null;
}

interface Props {
  options: WebsiteBookingServiceOption[];
  onChange: (options: WebsiteBookingServiceOption[]) => void;
}

/** The services visitors can pick on the booking form: add, rename, switch off or remove each. */
export default function BookingServiceOptionsEditor({ options, onChange }: Props) {
  const t = useT();
  const [draft, setDraft] = useState('');
  const draftTaken = options.some((option) => nameKey(option.name) === nameKey(draft));
  const canAdd = !!draft.trim() && !draftTaken;
  const problem = serviceOptionsProblem(options);
  const enabledCount = options.filter((option) => option.enabled).length;

  const update = (index: number, patch: Partial<WebsiteBookingServiceOption>) =>
    onChange(options.map((option, i) => (i === index ? { ...option, ...patch } : option)));

  const add = () => {
    if (!canAdd) return;
    onChange([...options, { name: draft.trim(), enabled: true }]);
    setDraft('');
  };

  return (
    <div className='space-y-2'>
      <div className='flex items-center justify-between'>
        <Label className='text-[10px] text-muted-foreground'>{t('website.serviceOptions')}</Label>
        <span className='text-[10px] text-muted-foreground'>
          {t('website.serviceOptionsCount', { enabled: enabledCount, total: options.length })}
        </span>
      </div>
      <p className='text-[11px] text-muted-foreground'>{t('website.serviceOptionsHint')}</p>

      {options.length === 0 ? (
        <p className='rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground'>
          {t('website.serviceOptionsEmpty')}
        </p>
      ) : (
        <ul className='space-y-1.5'>
          {options.map((option, index) => (
            // Index keys: rows have no id and a rename must keep focus in its input.
            <li key={index} className='flex items-center gap-2'>
              <Switch
                checked={option.enabled}
                onCheckedChange={(enabled) => update(index, { enabled })}
                aria-label={
                  option.enabled
                    ? t('website.serviceOptionDisable')
                    : t('website.serviceOptionEnable')
                }
                className='scale-75'
              />
              <Input
                value={option.name}
                onChange={(e) => update(index, { name: e.target.value })}
                aria-label={t('website.serviceOptionName')}
                className={cn(
                  'h-7 flex-1 text-xs',
                  !option.enabled && 'text-muted-foreground line-through'
                )}
              />
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive'
                onClick={() => onChange(options.filter((_, i) => i !== index))}
                aria-label={t('website.serviceOptionRemove', { name: option.name })}
              >
                <Trash2 size={13} />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className='flex items-center gap-2'>
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            add();
          }}
          placeholder={t('website.serviceOptionAddPlaceholder')}
          className='h-7 flex-1 text-xs'
        />
        <Button
          type='button'
          size='sm'
          variant='outline'
          className='h-7 gap-1 text-xs'
          onClick={add}
          disabled={!canAdd}
        >
          <Plus size={12} /> {t('website.serviceOptionAdd')}
        </Button>
      </div>
      {draftTaken && draft.trim() && (
        <p className='text-[11px] text-destructive'>{t('website.serviceOptionDuplicate')}</p>
      )}
      {problem && (
        <p className='text-[11px] text-destructive'>
          {problem === 'empty'
            ? t('website.serviceOptionNameRequired')
            : problem === 'duplicate'
              ? t('website.serviceOptionDuplicate')
              : t('website.serviceOptionNoneEnabled')}
        </p>
      )}
    </div>
  );
}
