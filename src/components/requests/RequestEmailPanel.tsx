'use client';

import { useT } from '@/i18n/I18nProvider';
import { useState } from 'react';
import Link from 'next/link';
import { Info, Loader2, Mail, Pencil, RotateCw, UserRoundPen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/sonner';
import { HttpError, getApiErrorMessage, getApiErrorEnglish } from '@/common/network/http-client';
import { useAccess } from '@/hooks/permissions/use-access';
import {
  useResendRequestConfirmation,
  useUpdateRequestEmail,
} from '@/hooks/mutations/use-requests';
import type { ServiceRequest } from '@/lib/api-client';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LINKED_TO_CLIENT_MESSAGE = 'linked to a client';
const ALREADY_CONFIRMED_MESSAGE = 'already confirmed';

interface RequestEmailPanelProps {
  request: ServiceRequest;
  /** Seconds left on the shared resend / fix-email cooldown for this request. */
  cooldownSeconds: number;
  onCooldownStart: () => void;
  /** Refetch the request when the server says our copy is stale. */
  onStale: () => void;
}

const RequestEmailPanel = ({
  request,
  cooldownSeconds,
  onCooldownStart,
  onStale,
}: RequestEmailPanelProps) => {
  const { canEditRequests, canEditClients } = useAccess();
  const t = useT();
  const resendMutation = useResendRequestConfirmation();
  const updateEmailMutation = useUpdateRequestEmail();
  const [isEditing, setIsEditing] = useState(false);
  const [email, setEmail] = useState(request.clientEmail);
  const [emailError, setEmailError] = useState('');

  const isPending = request.emailStatus === 'pending';
  const canFixBookingEmail = isPending && !request.clientId && canEditRequests;
  const canCorrectClientEmail = Boolean(request.clientId) && canEditClients;
  const isCoolingDown = cooldownSeconds > 0;
  const busy = resendMutation.isPending || updateEmailMutation.isPending;

  const handleResend = () => {
    resendMutation.mutate(request._id, {
      onSuccess: () => {
        onCooldownStart();
        toast.success(t('requestEmail.resent'), {
          description: t('requestEmail.resentDescription', { email: request.clientEmail }),
        });
      },
      onError: (err) => {
        const status = err instanceof HttpError ? err.status : null;
        if (status === 429) onCooldownStart();
        if (status === 400) onStale();
        toast.error(getApiErrorMessage(err));
      },
    });
  };

  const handleSaveEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const next = email.trim();
    if (!EMAIL_PATTERN.test(next)) {
      setEmailError(t('requestEmail.invalid'));
      return;
    }
    if (next.toLowerCase() === request.clientEmail.toLowerCase()) {
      setEmailError(t('requestEmail.same'));
      return;
    }

    updateEmailMutation.mutate(
      { id: request._id, clientEmail: next },
      {
        onSuccess: () => {
          onCooldownStart();
          setIsEditing(false);
          toast.success(t('requestEmail.updated'), {
            description: t('requestEmail.updatedDescription', { email: next }),
          });
        },
        onError: (err) => {
          const status = err instanceof HttpError ? err.status : null;
          const message = getApiErrorMessage(err);
          if (status === 429) {
            onCooldownStart();
            setEmailError(message);
            return;
          }
          // Linked to a client or already confirmed: our copy is stale, so refetch. The panel
          // then offers "Correct email on client" if a client is now linked.
          const isStale =
            getApiErrorEnglish(err).includes(LINKED_TO_CLIENT_MESSAGE) ||
            getApiErrorEnglish(err).includes(ALREADY_CONFIRMED_MESSAGE);
          if (status === 400 && isStale) {
            setIsEditing(false);
            onStale();
            toast.error(message);
            return;
          }
          if (status === 400) {
            setEmailError(message);
            return;
          }
          toast.error(message);
        },
      }
    );
  };

  return (
    <div className='space-y-3 rounded-lg border border-border p-3'>
      <p className='flex items-center gap-1.5 text-xs font-semibold'>
        <Mail size={14} className='text-primary' /> {t('requestEmail.clientEmail')}
      </p>

      {isEditing ? (
        <form onSubmit={handleSaveEmail} className='space-y-2'>
          <Label htmlFor='booking-email' className='text-xs'>
            {t('requestEmail.correctBookingEmail')}
          </Label>
          <Input
            id='booking-email'
            type='email'
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setEmailError('');
            }}
            className={emailError ? 'h-8 border-destructive text-sm' : 'h-8 text-sm'}
            autoFocus
            disabled={busy}
          />
          {emailError && <p className='text-xs text-destructive'>{emailError}</p>}
          <p className='text-[11px] text-muted-foreground'>
            {t('requestEmail.newLinkHint')}
          </p>
          <div className='flex gap-2'>
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='h-7 text-xs'
              onClick={() => {
                setIsEditing(false);
                setEmail(request.clientEmail);
                setEmailError('');
              }}
              disabled={busy}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type='submit'
              size='sm'
              className='h-7 text-xs'
              disabled={busy || isCoolingDown || !email.trim()}
            >
              {updateEmailMutation.isPending && <Loader2 size={12} className='animate-spin' />}
              {isCoolingDown
                ? t('requestEmail.saveAndSendCooldown', { seconds: cooldownSeconds })
                : t('requestEmail.saveAndSend')}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p className='break-all text-sm'>{request.clientEmail}</p>

          {isPending && (
            <p className='flex gap-1.5 text-[11px] text-muted-foreground'>
              <Info size={12} className='mt-px shrink-0' />
              <span>
                {t('requestEmail.notConfirmedHint')}
              </span>
            </p>
          )}

          {(isPending && canEditRequests) || canCorrectClientEmail ? (
            <div className='flex flex-wrap gap-2'>
              {isPending && canEditRequests && (
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  className='h-7 gap-1.5 text-xs'
                  onClick={handleResend}
                  disabled={busy || isCoolingDown}
                >
                  {resendMutation.isPending ? (
                    <Loader2 size={12} className='animate-spin' />
                  ) : (
                    <RotateCw size={12} />
                  )}
                  {isCoolingDown
                    ? t('requestEmail.resendIn', { seconds: cooldownSeconds })
                    : t('requestEmail.resend')}
                </Button>
              )}
              {canFixBookingEmail && (
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  className='h-7 gap-1.5 text-xs'
                  onClick={() => setIsEditing(true)}
                  disabled={busy}
                >
                  <Pencil size={12} /> {t('requestEmail.fix')}
                </Button>
              )}
              {canCorrectClientEmail && (
                <Button asChild size='sm' variant='outline' className='h-7 gap-1.5 text-xs'>
                  <Link href={`/clients/${request.clientId}?correctEmail=1`}>
                    <UserRoundPen size={12} /> {t('requestEmail.correctOnClient')}
                  </Link>
                </Button>
              )}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
};

export default RequestEmailPanel;
