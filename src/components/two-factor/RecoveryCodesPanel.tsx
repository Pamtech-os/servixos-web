'use client';

import { rich } from '@/i18n/rich';
import { useT } from '@/i18n/I18nProvider';
import { useId, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/sonner';

interface RecoveryCodesPanelProps {
  codes: string[];
  onDone: () => void;
}

const RecoveryCodesPanel = ({ codes, onDone }: RecoveryCodesPanelProps) => {
  const t = useT();
  const checkboxId = useId();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const text = codes.join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('twoFactor.copyFailed'));
    }
  };

  const handleDownload = () => {
    const content = `${t('twoFactor.fileHeading')}\n${t('twoFactor.eachOnce')}\n\n${text}\n`;
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'servixos-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className='space-y-4'>
      <div className='space-y-2 text-sm text-muted-foreground'>
        <p>
          {t('twoFactor.codesIntro')}{' '}
          <span className='font-medium text-foreground'>{t('twoFactor.onlyTime')}</span>
        </p>
        <p className='text-xs'>
          {rich(t('twoFactor.howToUse'), { use: <strong>{t('twoFactor.useRecovery')}</strong> })}
        </p>
      </div>

      <ul className='grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-4 font-mono text-sm'>
        {codes.map((code) => (
          <li key={code} className='text-center tracking-wider'>
            {code}
          </li>
        ))}
      </ul>

      <div className='flex gap-2'>
        <Button type='button' variant='outline' className='flex-1' onClick={() => void handleCopy()}>
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t('twoFactor.copied') : t('twoFactor.copy')}
        </Button>
        <Button type='button' variant='outline' className='flex-1' onClick={handleDownload}>
          <Download size={14} /> {t('twoFactor.download')}
        </Button>
      </div>

      <div className='flex items-center gap-2'>
        <Checkbox
          id={checkboxId}
          checked={saved}
          onCheckedChange={(v) => setSaved(v === true)}
        />
        <Label htmlFor={checkboxId} className='cursor-pointer text-sm font-normal'>
          {t('twoFactor.savedCodes')}
        </Label>
      </div>

      <Button type='button' className='w-full' disabled={!saved} onClick={onDone}>
        {t('twoFactor.done')}
      </Button>
    </div>
  );
};

export default RecoveryCodesPanel;
