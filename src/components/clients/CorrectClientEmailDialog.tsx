'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/sonner';
import { HttpError, getApiErrorMessage, getApiErrorEnglish } from '@/common/network/http-client';
import { useUpdateClientEmail } from '@/hooks/mutations/use-clients';
import type { Client } from '@/lib/api-client';

import { useT } from '@/i18n/I18nProvider';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONCURRENT_EDIT_MESSAGE = 'updated by someone else';

interface CorrectClientEmailDialogProps {
  client: Client;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Reload the client after a concurrent edit (409). */
  onStale: () => void;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

const CorrectClientEmailDialog = ({
  client,
  open,
  onOpenChange,
  onStale,
}: CorrectClientEmailDialogProps) => {
  const [step, setStep] = useState<'edit' | 'confirm'>('edit');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [duplicateEmail, setDuplicateEmail] = useState('');
  const mutation = useUpdateClientEmail();
  const t = useT();
  const name = firstName(client.name);
  const nextEmail = email.trim();

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_PATTERN.test(nextEmail)) {
      setError(t('correctEmail.invalid'));
      return;
    }
    if (nextEmail.toLowerCase() === client.email.toLowerCase()) {
      setError(t('correctEmail.same'));
      return;
    }
    setStep('confirm');
  };

  const handleConfirm = () => {
    mutation.mutate(
      { id: client._id, email: nextEmail },
      {
        onSuccess: ({ portalAccess }) => {
          toast.success(t('correctEmail.updated'), {
            description:
              portalAccess === 'existing_account'
                ? t('correctEmail.existingAccount', { name, email: nextEmail })
                : t('correctEmail.loginSent', { email: nextEmail }),
          });
          onOpenChange(false);
        },
        onError: (err) => {
          const status = err instanceof HttpError ? err.status : null;
          const message = getApiErrorMessage(err);
          setStep('edit');

          if (status === 409 && getApiErrorEnglish(err).includes(CONCURRENT_EDIT_MESSAGE)) {
            onStale();
            setError(t('correctEmail.latestLoaded', { message }));
            return;
          }
          if (status === 409) {
            setDuplicateEmail(nextEmail);
            setError(t('correctEmail.duplicate'));
            return;
          }
          if (status === 400) {
            setError(message);
            return;
          }
          toast.error(message);
          if (status === 403 || status === 404) onOpenChange(false);
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>
            {step === 'edit' ? t('correctEmail.title') : t('correctEmail.confirmTitle')}
          </DialogTitle>
          <DialogDescription>
            {step === 'edit'
              ? t('correctEmail.description', { name })
              : t('correctEmail.checkFirst')}
          </DialogDescription>
        </DialogHeader>

        {step === 'edit' ? (
          <form onSubmit={handleReview} className='space-y-4'>
            <div className='space-y-1.5'>
              <p className='text-xs font-medium text-muted-foreground'>{t('correctEmail.current')}</p>
              <p className='break-all text-sm'>{client.email}</p>
            </div>
            <div className='space-y-2'>
              <Label htmlFor='client-new-email'>{t('correctEmail.correct')}</Label>
              <Input
                id='client-new-email'
                type='email'
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError('');
                  setDuplicateEmail('');
                }}
                placeholder='name@example.com'
                className={error ? 'border-destructive' : ''}
                autoFocus
              />
              {error && <p className='text-xs text-destructive'>{error}</p>}
              {duplicateEmail && (
                <p className='text-xs text-muted-foreground'>
                  {t('correctEmail.maybeListed')}{' '}
                  <Link
                    href={`/clients?search=${encodeURIComponent(duplicateEmail)}`}
                    className='font-medium text-primary hover:underline'
                  >
                    {t('correctEmail.searchFor', { email: duplicateEmail })}
                  </Link>
                </p>
              )}
            </div>
            <Button type='submit' className='w-full' disabled={!nextEmail}>
              {t('correctEmail.review')} <ArrowRight size={14} />
            </Button>
          </form>
        ) : (
          <div className='space-y-4'>
            <div className='flex gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm'>
              <AlertTriangle
                size={16}
                className='mt-0.5 shrink-0 text-amber-600 dark:text-amber-400'
              />
              <p>
                {t('correctEmail.moveWarningBefore', { name })}{' '}
                <strong className='break-all'>{nextEmail}</strong>
                {t('correctEmail.moveWarningAfter')}
              </p>
            </div>
            <div className='flex gap-2'>
              <Button
                type='button'
                variant='outline'
                onClick={() => setStep('edit')}
                disabled={mutation.isPending}
              >
                <ArrowLeft size={14} /> {t('correctEmail.back')}
              </Button>
              <Button className='flex-1' onClick={handleConfirm} disabled={mutation.isPending}>
                {mutation.isPending && <Loader2 size={14} className='animate-spin' />}
                {t('correctEmail.update')}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CorrectClientEmailDialog;
