'use client';

import { useState } from 'react';
import { format } from 'date-fns';
import { FileText, ScrollText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import PaginationControls from '@/components/ui/pagination-controls';
import ContractReviewDialog from '@/components/jobs/ContractReviewDialog';
import { getApiErrorMessage } from '@/common/network/http-client';
import { useContracts } from '@/hooks/queries/use-contracts';
import { useSendJobContract } from '@/hooks/mutations/use-contracts';
import { useMoney } from '@/hooks/use-money';
import type { Contract, ContractStatus } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { useStatusLabel } from '@/i18n/status';

const STATUS_FILTERS: (ContractStatus | 'all')[] = ['all', 'draft', 'sent', 'signed', 'cancelled'];

const STATUS_COLORS: Record<ContractStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  sent: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  signed: 'bg-green-500/10 text-green-600 dark:text-green-400',
  cancelled: 'bg-red-500/10 text-red-600 dark:text-red-400',
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : format(date, 'PP');
};

/** Every contract of the business, for anyone whose role includes contracts. */
export default function Contracts() {
  const t = useT();
  const money = useMoney();
  const statusLabel = useStatusLabel();
  const [status, setStatus] = useState<ContractStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Contract | null>(null);
  const sendJobContract = useSendJobContract();

  const { data, isLoading, isError, error } = useContracts({
    status: status === 'all' ? undefined : status,
    page,
    limit: 20,
  });
  const rows = data?.data ?? [];

  const handleSend = () => {
    if (!open?.jobId) return;
    sendJobContract.mutate(open.jobId, {
      onSuccess: () => {
        setOpen(null);
        toast.success(t('jobs.contractOnItsWay'), {
          description: t('jobs.contractOnItsWayDescription'),
        });
      },
      onError: (err) =>
        toast.error(t('jobs.sendContractFailed'), { description: getApiErrorMessage(err) }),
    });
  };

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='font-display text-2xl font-bold md:text-3xl'>{t('contractsPage.title')}</h1>
        <p className='text-sm text-muted-foreground'>{t('contractsPage.subtitle')}</p>
      </div>

      <div className='flex flex-wrap gap-2'>
        {STATUS_FILTERS.map((value) => (
          <Button
            key={value}
            size='sm'
            variant={status === value ? 'default' : 'outline'}
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
          >
            {value === 'all' ? t('contractsPage.all') : statusLabel(value)}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className='space-y-3 p-4'>
          {isLoading ? (
            [...Array(3)].map((_, i) => <Skeleton key={i} className='h-16 w-full' />)
          ) : isError ? (
            <p className='py-8 text-center text-sm text-muted-foreground'>
              {getApiErrorMessage(error, t('contractsPage.loadFailed'))}
            </p>
          ) : rows.length === 0 ? (
            <div className='flex flex-col items-center gap-2 py-10 text-center text-muted-foreground'>
              <ScrollText size={28} />
              <p className='text-sm'>{t('contractsPage.empty')}</p>
            </div>
          ) : (
            rows.map((contract) => (
              <div
                key={contract._id}
                className='flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between'
              >
                <div className='min-w-0'>
                  <p className='truncate font-medium'>{contract.title}</p>
                  <p className='truncate text-sm text-muted-foreground'>
                    {contract.clientName ?? t('contractsPage.unknownClient')} ·{' '}
                    {formatDate(contract.sentAt ?? contract.createdAt)}
                  </p>
                </div>
                <div className='flex flex-wrap items-center gap-3'>
                  <span className='font-display font-semibold'>
                    {money.format(contract.terms?.total ?? contract.amount)}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[contract.status]}`}
                  >
                    {statusLabel(contract.status)}
                  </span>
                  <Button
                    size='sm'
                    variant='outline'
                    className='gap-1.5'
                    onClick={() => setOpen(contract)}
                  >
                    <FileText size={14} /> {t('contractsPage.open')}
                  </Button>
                </div>
              </div>
            ))
          )}

          {data?.meta && (
            <PaginationControls
              meta={data.meta}
              onPageChange={setPage}
              hideWhenSinglePage
              className='mt-4 flex items-center justify-between'
              controlsClassName='flex gap-1'
            />
          )}
        </CardContent>
      </Card>

      <ContractReviewDialog
        open={!!open}
        onOpenChange={(next) => !next && setOpen(null)}
        contractId={open?._id ?? null}
        isSending={sendJobContract.isPending}
        onSend={handleSend}
        jobId={open?.jobId}
        onRedrafted={(contractId) => setOpen((prev) => prev && { ...prev, _id: contractId })}
      />
    </div>
  );
}
