'use client';

import { useEffect, useState } from 'react';
import { Loader2, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/sonner';
import SignatureField from '@/components/contracts/SignatureField';
import { getApiErrorMessage } from '@/common/network/http-client';
import { useSignContractAsBusiness } from '@/hooks/mutations/use-contracts';
import { useMe } from '@/hooks/queries/use-me';
import { todayIsoDate } from '@/lib/signature-image';
import { useT } from '@/i18n/I18nProvider';

interface SignContractDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contractId: string;
  /** Called once the signature is saved. */
  onSigned: () => void;
  confirmLabel?: string;
}

/** The business signs a draft contract (signature, full name, date) before it is sent. */
export default function SignContractDialog({
  open,
  onOpenChange,
  contractId,
  onSigned,
  confirmLabel,
}: SignContractDialogProps) {
  const t = useT();
  const { data: me } = useMe();
  const sign = useSignContractAsBusiness();
  const [signature, setSignature] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [date, setDate] = useState(todayIsoDate);

  useEffect(() => {
    if (!open) return;
    setSignature(null);
    setDate(todayIsoDate());
    setFullName(me ? `${me.firstName ?? ''} ${me.lastName ?? ''}`.trim() : '');
  }, [open, me]);

  const ready = !!signature && fullName.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date);

  const submit = () => {
    if (!signature || !ready) return;
    sign.mutate(
      { id: contractId, input: { signatureData: signature, fullName: fullName.trim(), date } },
      {
        onSuccess: () => {
          onOpenChange(false);
          onSigned();
        },
        onError: (err) =>
          toast.error(t('signature.saveFailed'), { description: getApiErrorMessage(err) }),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !sign.isPending && onOpenChange(next)}>
      <DialogContent className='max-w-lg'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <PenLine size={18} className='text-primary' /> {t('signature.businessTitle')}
          </DialogTitle>
          <DialogDescription>{t('signature.businessHint')}</DialogDescription>
        </DialogHeader>

        <div className='space-y-4 py-1'>
          <div className='space-y-1.5'>
            <Label>{t('signature.label')}</Label>
            <SignatureField value={signature} onChange={setSignature} disabled={sign.isPending} />
          </div>
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor='sign-full-name'>{t('signature.fullName')}</Label>
              <Input
                id='sign-full-name'
                value={fullName}
                maxLength={120}
                onChange={(e) => setFullName(e.target.value)}
                disabled={sign.isPending}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='sign-date'>{t('signature.date')}</Label>
              <Input
                id='sign-date'
                type='date'
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={sign.isPending}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)} disabled={sign.isPending}>
            {t('contractReview.close')}
          </Button>
          <Button onClick={submit} className='gap-2' disabled={!ready || sign.isPending}>
            {sign.isPending && <Loader2 size={14} className='animate-spin' />}
            {confirmLabel ?? t('signature.signAndSend')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
