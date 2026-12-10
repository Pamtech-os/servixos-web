'use client';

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
      toast.error('Could not copy. Select the codes and copy them manually.');
    }
  };

  const handleDownload = () => {
    const content = `Servix OS recovery codes\nEach code works once.\n\n${text}\n`;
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
          If you ever lose your phone, use one of these codes instead of the 6-digit code. Each
          code works once.{' '}
          <span className='font-medium text-foreground'>
            This is the only time you&apos;ll see them.
          </span>
        </p>
        <p className='text-xs'>
          To use one: on the sign-in code screen, tap <strong>Use a recovery code</strong> and type
          it in. Download or copy them now and keep them in a password manager or another safe
          place, not on the same phone as your authenticator app.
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
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button type='button' variant='outline' className='flex-1' onClick={handleDownload}>
          <Download size={14} /> Download
        </Button>
      </div>

      <div className='flex items-center gap-2'>
        <Checkbox
          id={checkboxId}
          checked={saved}
          onCheckedChange={(v) => setSaved(v === true)}
        />
        <Label htmlFor={checkboxId} className='cursor-pointer text-sm font-normal'>
          I&apos;ve saved these codes
        </Label>
      </div>

      <Button type='button' className='w-full' disabled={!saved} onClick={onDone}>
        Done
      </Button>
    </div>
  );
};

export default RecoveryCodesPanel;
