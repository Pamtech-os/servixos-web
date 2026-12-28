'use client';

import { useState } from 'react';
import {
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  PenLine,
  RefreshCw,
  Send,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ConfirmModal from '@/components/ConfirmModal';
import SignContractDialog from '@/components/contracts/SignContractDialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import {
  getApiErrorMessage,
  getSubscriptionRequiredInfo,
  isAiCreditsExhausted,
} from '@/common/network/http-client';
import {
  useGetContractPdf,
  useRedraftContract,
  useUpdateContract,
} from '@/hooks/mutations/use-contracts';
import { useInvoiceSetup } from '@/hooks/queries/use-invoices';
import { useContract } from '@/hooks/queries/use-contracts';
import { useAccess } from '@/hooks/permissions/use-access';
import { useFeatureUpgrade } from '@/hooks/use-feature-upgrade';
import { useMoney } from '@/hooks/use-money';
import { contractLocksPrice, isContractEditable, type Contract } from '@/lib/api-client';

import { useT } from '@/i18n/I18nProvider';
import { useStatusLabel } from '@/i18n/status';
interface ContractReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Loaded with GET /contracts/:id, which carries the rendered html and pdfUrl. */
  contractId: string | null;
  onSend: () => void;
  isSending: boolean;
  sendLabel?: string;
  /** Enables "Cancel and redraft" on a sent or signed contract. */
  jobId?: string | null;
  /** The new draft made by "Cancel and redraft". */
  onRedrafted?: (contractId: string) => void;
}

const parsePercent = (value: string, floor: number): number | null => {
  if (!/^\d{1,3}$/.test(value.trim())) return null;
  const n = Number(value);
  return n >= floor && n <= 100 ? n : null;
};

/**
 * The least upfront share of a draft (the client may pay more): owners set the percent, never
 * below the platform floor; the server re-renders the payment terms.
 */
function DepositEditor({ contract, canEdit }: { contract: Contract; canEdit: boolean }) {
  const t = useT();
  const money = useMoney();
  const update = useUpdateContract();
  const { data: setup } = useInvoiceSetup({ enabled: canEdit });
  const floor = setup?.minUpfrontFloorPercent ?? 0;
  const saved = contract.terms?.depositPercent;
  // Re-seeded when the saved value changes (key on the caller), so edits start from it.
  const [value, setValue] = useState(saved != null ? String(saved) : '');
  const percent = parsePercent(value, floor);
  const dirty = percent != null && percent !== saved;

  if (saved == null) return null;

  const save = () => {
    if (percent == null || !dirty) return;
    update.mutate(
      { id: contract._id, input: { depositPercent: percent } },
      {
        onError: (err) =>
          toast.error(t('charges.upfrontFailed'), { description: getApiErrorMessage(err) }),
      }
    );
  };

  const { depositAmount, balanceAmount } = contract.terms ?? {};

  return (
    <div className='space-y-1.5 rounded-lg border p-3'>
      <Label htmlFor='contract-deposit'>{t('charges.upfrontPercent')}</Label>
      <div className='flex flex-wrap items-center gap-2'>
        <div className='relative w-24'>
          <Input
            id='contract-deposit'
            inputMode='numeric'
            value={value}
            disabled={!canEdit || update.isPending}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            aria-invalid={value !== '' && percent == null}
            className='pe-7'
          />
          <span className='pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground'>
            %
          </span>
        </div>
        {canEdit && (
          <Button size='sm' variant='outline' onClick={save} disabled={!dirty || update.isPending}>
            {update.isPending && <Loader2 className='animate-spin' />}
            {t('contract.saveDeposit')}
          </Button>
        )}
        <span className='text-xs text-muted-foreground'>
          {saved === 0
            ? t('charges.noUpfront')
            : depositAmount != null && balanceAmount != null
              ? t('charges.upfrontSplit', {
                  deposit: money.format(depositAmount),
                  balance: money.format(balanceAmount),
                })
              : null}
        </span>
      </div>
      {value !== '' && percent == null && (
        <p className='text-xs text-destructive'>{t('charges.upfrontInvalid', { floor })}</p>
      )}
    </div>
  );
}

/**
 * Shows a drafted contract before it goes to the client. Sending is up to the caller: the
 * jobs page uses the job's send route, the AI panel applies its "Review and send" card.
 */
export default function ContractReviewDialog({
  open,
  onOpenChange,
  contractId,
  onSend,
  isSending,
  sendLabel,
  jobId,
  onRedrafted,
}: ContractReviewDialogProps) {
  const t = useT();
  const statusLabel = useStatusLabel();
  const { canEditContracts, canCreateContracts } = useAccess();
  const showFeatureUpgrade = useFeatureUpgrade();
  const contractQuery = useContract(open ? (contractId ?? '') : '');
  const contract = contractQuery.data ?? null;
  const getPdf = useGetContractPdf();
  const redraft = useRedraftContract();
  const [confirmRedraft, setConfirmRedraft] = useState(false);
  // 'send' signs and then sends; 'change' only replaces the signature.
  const [signing, setSigning] = useState<'send' | 'change' | null>(null);
  const canSend = contract?.status === 'draft' && canEditContracts;
  const businessSignature = contract?.businessSignature;

  // The business signs before the client receives the contract.
  const handleSend = () => {
    if (!contract) return;
    if (!businessSignature) setSigning('send');
    else onSend();
  };
  const locked = !!contract && contractLocksPrice(contract.status);
  const canRedraft = locked && canCreateContracts && !!(jobId ?? contract?.jobId);

  const handleRedraft = () => {
    if (!contract) return;
    setConfirmRedraft(false);
    redraft.mutate(
      { contractId: contract._id, jobId: jobId ?? contract.jobId },
      {
        onSuccess: (next) => {
          toast.success(t('contract.redrafted'));
          if (next?.contractId) onRedrafted?.(next.contractId);
          else onOpenChange(false);
        },
        onError: (err) => {
          // The old contract is cancelled either way; the job page offers to generate again.
          onOpenChange(false);
          if (isAiCreditsExhausted(err)) return;
          const required = getSubscriptionRequiredInfo(err);
          if (required) return showFeatureUpgrade('ai.contract-generator', required);
          toast.error(t('contract.redraftFailed'), { description: getApiErrorMessage(err) });
        },
      }
    );
  };

  const handleGetPdf = () => {
    if (!contract) return;
    getPdf.mutate(contract._id, {
      onSuccess: ({ url }) => {
        window.open(url, '_blank', 'noreferrer');
      },
      onError: (err) => {
        toast.error(t('contractReview.pdfFailed'), { description: getApiErrorMessage(err) });
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSending && onOpenChange(next)}>
      <DialogContent
        className='flex max-h-[90dvh] flex-col sm:max-w-2xl'
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <FileText size={18} className='text-primary' />{' '}
            {contract && !canSend ? contract.title : t('contractReview.ready')}
          </DialogTitle>
          <DialogDescription>
            {contract && !canSend
              ? statusLabel(contract.status)
              : t('contractReview.reviewHint')}
          </DialogDescription>
        </DialogHeader>

        {contractQuery.isLoading && (
          <div className='space-y-3 py-2'>
            <Skeleton className='h-4 w-1/2' />
            <Skeleton className='h-56 w-full rounded-lg' />
          </div>
        )}

        {contractQuery.isError && (
          <p className='py-6 text-center text-sm text-muted-foreground'>
            {getApiErrorMessage(contractQuery.error, t('contractReview.loadFailed'))}
          </p>
        )}

        {contract && (
          <div className='flex-1 space-y-3 overflow-y-auto py-2'>
            {canSend && <p className='text-sm font-medium'>{contract.title}</p>}
            {locked && (
              <p className='flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400'>
                <Lock size={14} className='mt-0.5 shrink-0' /> {t('contract.locked')}
              </p>
            )}
            <DepositEditor
              key={`${contract._id}:${contract.terms?.depositPercent ?? ''}`}
              contract={contract}
              canEdit={canEditContracts && isContractEditable(contract.status)}
            />
            {contract.html ? (
              // The contract html is styled for a white page (it's what the PDF renders), so it
              // goes in a sandboxed iframe: the app's dark theme can't fade its text and its
              // styles can't leak into the app. sandbox='' also blocks any scripts in it.
              <iframe
                title={contract.title}
                sandbox=''
                srcDoc={`<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff;color:#111;color-scheme:light;font:14px/1.6 system-ui,sans-serif}body{padding:20px}</style></head><body>${contract.html}</body></html>`}
                className='h-[55dvh] w-full rounded-lg border bg-white'
              />
            ) : contract.pdfUrl ? (
              <a
                href={contract.pdfUrl}
                target='_blank'
                rel='noreferrer'
                className='flex items-center gap-2 text-sm text-primary hover:underline'
              >
                <ExternalLink size={14} /> Open PDF
              </a>
            ) : (
              <Button
                variant='outline'
                size='sm'
                className='gap-2'
                onClick={handleGetPdf}
                disabled={getPdf.isPending}
              >
                {getPdf.isPending ? (
                  <Loader2 size={14} className='animate-spin' />
                ) : (
                  <ExternalLink size={14} />
                )}
                {t('contractReview.getPdf')}
              </Button>
            )}
            {canSend && businessSignature && (
              <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm'>
                <span className='min-w-0'>
                  {t('signature.signedBy', {
                    name: businessSignature.fullName,
                    date: businessSignature.date,
                  })}
                </span>
                <Button
                  size='sm'
                  variant='outline'
                  className='gap-1.5'
                  onClick={() => setSigning('change')}
                  disabled={isSending}
                >
                  <PenLine size={14} /> {t('signature.change')}
                </Button>
              </div>
            )}
            {canSend && !businessSignature && (
              <p className='text-xs text-muted-foreground'>{t('signature.neededBeforeSend')}</p>
            )}
            {contract.status !== 'draft' && !locked && (
              <p className='text-xs text-muted-foreground'>
                {t('contractReview.cannotResend', { status: statusLabel(contract.status) })}
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button
            variant='outline'
            onClick={() => onOpenChange(false)}
            disabled={isSending || redraft.isPending}
          >
            {t('contractReview.close')}
          </Button>
          {canRedraft ? (
            <Button
              onClick={() => setConfirmRedraft(true)}
              className='gap-2'
              disabled={redraft.isPending}
            >
              {redraft.isPending ? (
                <Loader2 size={14} className='animate-spin' />
              ) : (
                <RefreshCw size={14} />
              )}
              {t('contract.cancelAndRedraft')}
            </Button>
          ) : (
            !locked && canEditContracts && (
              <Button onClick={handleSend} className='gap-2' disabled={isSending || !canSend}>
                {isSending ? <Loader2 size={14} className='animate-spin' /> : <Send size={14} />}
                {isSending
                  ? t('contractReview.sending')
                  : (sendLabel ?? t('contractReview.sendToClient'))}
              </Button>
            )
          )}
        </DialogFooter>
      </DialogContent>

      {contract && (
        <SignContractDialog
          open={!!signing}
          onOpenChange={(next) => !next && setSigning(null)}
          contractId={contract._id}
          confirmLabel={signing === 'change' ? t('signature.save') : undefined}
          onSigned={() => {
            const thenSend = signing === 'send';
            setSigning(null);
            if (thenSend) onSend();
          }}
        />
      )}

      <ConfirmModal
        open={confirmRedraft}
        onOpenChange={setConfirmRedraft}
        title={t('contract.cancelAndRedraft')}
        description={t('contract.redraftConfirm')}
        confirmLabel={t('contract.cancelAndRedraft')}
        cancelLabel={t('contractReview.close')}
        onConfirm={handleRedraft}
      />
    </Dialog>
  );
}
