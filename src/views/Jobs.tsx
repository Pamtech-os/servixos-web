'use client';

import { useState, useMemo, useEffect } from 'react';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import {
  Briefcase,
  // Plus, // restore with the New Job button
  Search,
  Trash2,
  Eye,
  Play,
  FileText,
  MapPin,
  Clock,
  Banknote,
  CalendarDays,
  StickyNote,
  Sparkles,
  Send,
  Loader2,
  Receipt,
  Lock,
  Pencil,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import PaginationControls from '@/components/ui/pagination-controls';
import ConfirmModal from '@/components/ConfirmModal';
import { toast } from '@/components/ui/sonner';
import {
  getApiErrorMessage,
  getSubscriptionRequiredInfo,
  isAiCreditsExhausted,
} from '@/common/network/http-client';
import { useAccess } from '@/hooks/permissions/use-access';
import { useFeatureUpgrade } from '@/hooks/use-feature-upgrade';
import { useJob, useJobs, useJobWorkflow } from '@/hooks/queries/use-jobs';
import { useClients } from '@/hooks/queries/use-clients';
import {
  useDeleteJob,
  useBulkDeleteJobs,
  useStartJob,
  useCompleteJob,
} from '@/hooks/mutations/use-jobs';
import { useGenerateContract, useSendJobContract } from '@/hooks/mutations/use-contracts';
import { useContractByJob } from '@/hooks/queries/use-contracts';
import { useManualPayments } from '@/hooks/queries/use-online-payments';
import { useAiSuggestions } from '@/hooks/queries/use-ai-suggestions';
import { useUiActions } from '@/common/state/ui-context';
import CreateJobDialog from '@/components/jobs/CreateJobDialog';
import JobChargesDialog from '@/components/jobs/JobChargesDialog';
import JobChargesSummary from '@/components/jobs/JobChargesSummary';
import DepositDialog from '@/components/jobs/DepositDialog';
import ContractReviewDialog from '@/components/jobs/ContractReviewDialog';
import JobWorkflowTracker from '@/components/jobs/JobWorkflowTracker';
import { OPEN_JOB_EVENT } from '@/lib/open-job';
import { contractLocksPrice, type Job, type JobStatus } from '@/lib/api-client';
import { useMoney } from '@/hooks/use-money';
import { useT } from '@/i18n/I18nProvider';
import { useStatusLabel } from '@/i18n/status';

const ITEMS_PER_PAGE = 8;

const statusColor = (s: JobStatus) => {
  switch (s) {
    case 'pending':
      return 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/20';
    case 'in_progress':
      return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20';
    case 'completed':
      return 'bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/20';
    case 'cancelled':
      return 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20';
  }
};


const Jobs = () => {
  const money = useMoney();
  const t = useT();
  const statusLabel = useStatusLabel();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [clientFilter, setClientFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Job | null>(null);
  const [viewJob, setViewJob] = useState<Job | null>(null);
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [reviewContractId, setReviewContractId] = useState<string | null>(null);
  const [depositDialogOpen, setDepositDialogOpen] = useState(false);
  // `beforeContract` asks for the charges first, then drafts the contract.
  const [chargesMode, setChargesMode] = useState<'edit' | 'beforeContract' | null>(null);

  const jobsQuery = useJobs({
    search: search || undefined,
    clientId: clientFilter !== 'all' ? clientFilter : undefined,
    status: statusFilter !== 'all' ? (statusFilter as JobStatus) : undefined,
    page,
    limit: ITEMS_PER_PAGE,
  });

  const clientsQuery = useClients({ limit: 50 });

  const deleteJob = useDeleteJob();
  const bulkDeleteJobs = useBulkDeleteJobs();
  const startJob = useStartJob();
  const completeJob = useCompleteJob();
  const createContract = useGenerateContract();
  const jobContractQuery = useContractByJob(viewJob?._id, viewJob?.clientId);
  const jobContract = jobContractQuery.data ?? null;
  const { data: suggestionsData } = useAiSuggestions();
  const { setAiSuggestionsOpen, setReviewSuggestionId } = useUiActions();
  const sendJobContract = useSendJobContract();
  const { isOwner, canGenerateContracts, canDeleteJobs, canViewContracts, canCreateContracts } =
    useAccess();
  const showFeatureUpgrade = useFeatureUpgrade();

  // Deep link /jobs?id=<id> (from a notification or an AI card) opens that job once.
  const [linkedId, setLinkedId] = useState(() =>
    typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('id') ?? ''
  );
  const { data: linkedJob, isError: linkedError } = useJob(linkedId);
  // Same query as the dialog's progress tracker, so this adds no request.
  const { data: viewWorkflow } = useJobWorkflow(viewJob?._id);
  const depositSettled =
    viewWorkflow?.steps.some((step) => step.key === 'deposit_paid' && step.done) ?? false;
  // Gateway businesses' clients pay the deposit online; the webhook records it.
  const manualPayments = useManualPayments();

  useEffect(() => {
    const onOpen = (e: Event) => setLinkedId((e as CustomEvent<string>).detail);
    window.addEventListener(OPEN_JOB_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_JOB_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!linkedId || (!linkedJob && !linkedError)) return;
    if (linkedJob) setViewJob(linkedJob);
    else toast.error(t('jobs.notFound'));
    setLinkedId('');
    window.history.replaceState(null, '', window.location.pathname);
  }, [linkedId, linkedJob, linkedError, t]);

  const jobList = jobsQuery.data?.data ?? [];
  const paginationMeta = jobsQuery.data?.meta;
  const clientList = useMemo(() => clientsQuery.data?.data ?? [], [clientsQuery.data?.data]);

  const clientMap = useMemo(
    () => Object.fromEntries(clientList.map((c) => [c._id, c.name])),
    [clientList],
  );

  // A cancelled contract no longer counts: the job needs a new one, or none on Starter.
  const liveContract = jobContract && jobContract.status !== 'cancelled' ? jobContract : null;
  const contractSigned = liveContract?.status === 'signed';
  const contractSent = liveContract?.status === 'sent';
  const contractIsDraft = liveContract?.status === 'draft';
  const priceLocked = !!liveContract && contractLocksPrice(liveContract.status);
  // Plans without contracts go straight to the deposit invoice. A contract made before a
  // downgrade is still followed through, so it must be signed first.
  const contractsEnabled = viewWorkflow?.contractsEnabled !== false;
  const contractCleared = liveContract ? contractSigned : !contractsEnabled && !!viewWorkflow;
  // The invoice has been sent and the upfront minimum is not paid yet (the server's stage).
  const awaitingUpfrontPayment = viewWorkflow?.stage === 'awaiting_payment';

  const selectedJobsCount = selectedJobIds.length;
  const allVisibleSelected =
    jobList.length > 0 && jobList.every((job) => selectedJobIds.includes(job._id));
  const someVisibleSelected =
    jobList.some((job) => selectedJobIds.includes(job._id)) && !allVisibleSelected;

  const handleToggleJobSelection = (jobId: string, checked: boolean) => {
    setSelectedJobIds((prev) =>
      checked ? (prev.includes(jobId) ? prev : [...prev, jobId]) : prev.filter((id) => id !== jobId),
    );
  };

  const handleToggleVisibleSelection = (checked: boolean) => {
    const visibleIds = jobList.map((job) => job._id);
    setSelectedJobIds((prev) =>
      checked
        ? Array.from(new Set([...prev, ...visibleIds]))
        : prev.filter((id) => !visibleIds.includes(id)),
    );
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteJob.mutate(deleteTarget._id, {
      onSuccess: () => {
        toast.success(t('jobs.deleted'), {
          description: t('jobs.removed', { title: deleteTarget.title }),
        });
        setSelectedJobIds((prev) => prev.filter((id) => id !== deleteTarget._id));
        if (viewJob?._id === deleteTarget._id) setViewJob(null);
        setDeleteTarget(null);
      },
      onError: (err) => {
        toast.error(t('actions.deleteFailed'), { description: getApiErrorMessage(err) });
      },
    });
  };

  const handleBulkDelete = () => {
    bulkDeleteJobs.mutate(selectedJobIds, {
      onSuccess: (result) => {
        toast.success(t('jobs.bulkDeleted'), {
          description: t(result.deletedCount === 1 ? 'jobs.removedOne' : 'jobs.removedOther', {
            count: result.deletedCount,
          }),
        });
        if (viewJob && selectedJobIds.includes(viewJob._id)) setViewJob(null);
        setSelectedJobIds([]);
        setBulkDeleteOpen(false);
      },
      onError: (err) => {
        toast.error(t('actions.deleteFailed'), { description: getApiErrorMessage(err) });
      },
    });
  };

  const handleStartJob = (job: Job) => {
    startJob.mutate(job._id, {
      onSuccess: (updated) => {
        toast.success(t('jobs.started'), {
          description: t('jobs.startedDescription', { title: job.title }),
        });
        setViewJob(updated);
      },
      onError: (err) => {
        toast.error(t('jobs.startFailed'), { description: getApiErrorMessage(err) });
      },
    });
  };

  const handleCompleteJob = (job: Job) => {
    completeJob.mutate(job._id, {
      onSuccess: (updated) => {
        toast.success(t('jobs.completedToast'), {
          description: t('jobs.completedDescription', { title: job.title }),
        });
        setViewJob(updated);
      },
      onError: (err) => {
        toast.error(t('jobs.completeFailed'), { description: getApiErrorMessage(err) });
      },
    });
  };

  const handleGenerateContract = () => {
    if (!viewJob) return;
    if (!canGenerateContracts) {
      showFeatureUpgrade('ai.contract-generator');
      return;
    }
    setChargesMode('beforeContract');
  };

  const generateContract = (job: Job) => {
    createContract.mutate(job._id, {
      onSuccess: (generated) => setReviewContractId(generated.contractId),
      onError: (err) => {
        // The app-wide out-of-credits handler already told the user.
        if (isAiCreditsExhausted(err)) return;
        const required = getSubscriptionRequiredInfo(err);
        if (required) return showFeatureUpgrade('ai.contract-generator', required);
        toast.error(t('jobs.contractFailed'), { description: getApiErrorMessage(err) });
      },
    });
  };

  const handleSendContract = () => {
    if (!viewJob) return;
    sendJobContract.mutate(viewJob._id, {
      onSuccess: () => {
        setReviewContractId(null);
        void jobContractQuery.refetch();
        toast.success(t('jobs.contractOnItsWay'), {
          description: t('jobs.contractOnItsWayDescription'),
        });
      },
      onError: (err) => {
        toast.error(t('jobs.sendContractFailed'), { description: getApiErrorMessage(err) });
      },
    });
  };

  // The job's one invoice is made from its "Invoice" card, so it carries the contract's terms.
  const invoiceCard =
    viewJob && viewWorkflow?.stage === 'needs_invoice'
      ? suggestionsData?.suggestions.find(
          (card) =>
            card.category === 'job_workflow' &&
            card.action === 'execute' &&
            card.references?.jobId === viewJob._id &&
            card.status !== 'dismissed' &&
            card.status !== 'expired'
        )
      : undefined;

  const handleOpenInvoiceCard = () => {
    if (!invoiceCard) return;
    setViewJob(null);
    setAiSuggestionsOpen(true);
    setReviewSuggestionId(invoiceCard.id);
  };

  return (
    <div className='space-y-4 sm:space-y-6'>
      {/* Header */}
      <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <h1 className='text-xl font-bold tracking-tight sm:text-2xl'>{t('jobs.title')}</h1>
          <p className='text-sm text-muted-foreground'>{t('jobs.subtitle')}</p>
        </div>
        {/* <Button onClick={() => setCreateOpen(true)} className='w-full gap-2 sm:w-auto'>
          <Plus size={16} /> New Job
        </Button> */}
      </div>

      {/* Filters */}
      <div className='flex flex-col gap-3 sm:flex-row sm:items-center'>
        <div className='relative w-full flex-1 sm:max-w-sm'>
          <Search className='absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
          <Input
            placeholder={t('jobs.search')}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className='ps-9'
          />
        </div>
        <Select
          value={clientFilter}
          onValueChange={(v) => {
            setClientFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className='w-full sm:w-[180px]'>
            <SelectValue placeholder={t('jobs.allClients')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>{t('jobs.allClients')}</SelectItem>
            {clientList.map((c) => (
              <SelectItem key={c._id} value={c._id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className='w-full sm:w-[160px]'>
            <SelectValue placeholder={t('jobs.allStatuses')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>{t('jobs.allStatuses')}</SelectItem>
            <SelectItem value='pending'>{t('status.pending')}</SelectItem>
            <SelectItem value='in_progress'>{t('status.in_progress')}</SelectItem>
            <SelectItem value='completed'>{t('status.completed')}</SelectItem>
            <SelectItem value='cancelled'>{t('status.cancelled')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {selectedJobsCount > 0 && canDeleteJobs && (
        <Card className='card-shadow p-3'>
          <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
            <p className='text-sm font-medium'>
              {t(selectedJobsCount === 1 ? 'jobs.selectedOne' : 'jobs.selectedOther', {
                count: selectedJobsCount,
              })}
            </p>
            <Button variant='destructive' onClick={() => setBulkDeleteOpen(true)}>
              {t('jobs.deleteSelected')}
            </Button>
          </div>
        </Card>
      )}

      {/* Table */}
      {jobsQuery.isLoading ? (
        <div className='space-y-3'>
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className='h-12 rounded-lg' />
          ))}
        </div>
      ) : (
        <>
          <div className='space-y-3 md:hidden'>
            {jobList.length === 0 ? (
              <Card className='card-shadow p-6 text-center text-sm text-muted-foreground'>
                <Briefcase className='mx-auto mb-2 h-8 w-8 opacity-40' />
                {t('jobs.none')}
              </Card>
            ) : (
              jobList.map((job, i) => (
                <motion.div
                  key={job._id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                >
                  <Card className='card-shadow p-3'>
                    <div className='space-y-2'>
                      <div className='flex items-start justify-between gap-2'>
                        <div className='flex items-start gap-2'>
                          <Checkbox
                            checked={selectedJobIds.includes(job._id)}
                            onCheckedChange={(checked) =>
                              handleToggleJobSelection(job._id, checked === true)
                            }
                            aria-label={t('jobs.select', { title: job.title })}
                          />
                          <p className='text-sm font-medium leading-tight'>{job.title}</p>
                        </div>
                        <Badge variant='outline' className={statusColor(job.status)}>
                          {statusLabel(job.status)}
                        </Badge>
                      </div>
                      <p className='text-xs text-muted-foreground'>
                        {clientMap[job.clientId] ?? t('jobs.unknown')}
                      </p>
                      <p className='text-xs text-muted-foreground'>
                        {format(new Date(job.scheduledDate), 'PP')}
                      </p>
                      <div className='flex justify-end gap-1 pt-1'>
                        <Button variant='ghost' size='icon' onClick={() => setViewJob(job)}>
                          <Eye size={16} />
                        </Button>
                        {canDeleteJobs && (
                          <Button
                            variant='ghost'
                            size='icon'
                            onClick={() => setDeleteTarget(job)}
                            className='text-destructive hover:text-destructive'
                          >
                            <Trash2 size={16} />
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                </motion.div>
              ))
            )}
          </div>

          <Card className='card-shadow hidden overflow-hidden md:block'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className='w-10'>
                    <Checkbox
                      checked={
                        allVisibleSelected ? true : someVisibleSelected ? 'indeterminate' : false
                      }
                      onCheckedChange={(checked) =>
                        handleToggleVisibleSelection(checked === true)
                      }
                      aria-label={t('jobs.selectVisible')}
                    />
                  </TableHead>
                  <TableHead>{t('jobs.colTitle')}</TableHead>
                  <TableHead>{t('jobs.colClient')}</TableHead>
                  <TableHead>{t('jobs.colDate')}</TableHead>
                  <TableHead>{t('jobs.colStatus')}</TableHead>
                  <TableHead className='text-end'>{t('jobs.colActions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className='py-10 text-center text-muted-foreground'>
                      <Briefcase className='mx-auto mb-2 h-8 w-8 opacity-40' /> {t('jobs.none')}
                    </TableCell>
                  </TableRow>
                ) : (
                  jobList.map((job, i) => (
                    <motion.tr
                      key={job._id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03 }}
                      className='border-b transition-colors hover:bg-muted/50'
                    >
                      <TableCell>
                        <Checkbox
                          checked={selectedJobIds.includes(job._id)}
                          onCheckedChange={(checked) =>
                            handleToggleJobSelection(job._id, checked === true)
                          }
                          aria-label={t('jobs.select', { title: job.title })}
                        />
                      </TableCell>
                      <TableCell className='font-medium'>{job.title}</TableCell>
                      <TableCell>{clientMap[job.clientId] ?? t('jobs.unknown')}</TableCell>
                      <TableCell>{format(new Date(job.scheduledDate), 'PP')}</TableCell>
                      <TableCell>
                        <Badge variant='outline' className={statusColor(job.status)}>
                          {statusLabel(job.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className='text-end'>
                        <div className='flex justify-end gap-1'>
                          <Button variant='ghost' size='icon' onClick={() => setViewJob(job)}>
                            <Eye size={16} />
                          </Button>
                          {canDeleteJobs && (
                            <Button
                              variant='ghost'
                              size='icon'
                              onClick={() => setDeleteTarget(job)}
                              className='text-destructive hover:text-destructive'
                            >
                              <Trash2 size={16} />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </motion.tr>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>

          {paginationMeta && (
            <PaginationControls
              meta={paginationMeta}
              onPageChange={setPage}
              className='flex items-center justify-between gap-2 border-t px-1 py-3 sm:px-2 md:rounded-b-lg md:border md:px-4'
              controlsClassName='flex gap-1'
            />
          )}
        </>
      )}

      {/* Delete modal */}
      <ConfirmModal
        open={canDeleteJobs && !!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('jobs.deleteTitle')}
        description={t('jobs.deleteConfirm', { title: deleteTarget?.title ?? '' })}
        confirmLabel={t('actions.delete')}
        onConfirm={handleDelete}
        variant='destructive'
      />

      <ConfirmModal
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={t('jobs.bulkDeleteTitle')}
        description={t(selectedJobsCount === 1 ? 'jobs.bulkDeleteOne' : 'jobs.bulkDeleteOther', {
          count: selectedJobsCount,
        })}
        confirmLabel={t('jobs.deleteSelected')}
        onConfirm={handleBulkDelete}
        variant='destructive'
      />

      {/* View Job Detail Dialog */}
      <Dialog
        open={!!viewJob}
        onOpenChange={(open) => {
          if (!open) setViewJob(null);
        }}
      >
        <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-lg'>
          <DialogHeader>
            <DialogTitle>{t('jobs.details')}</DialogTitle>
            <DialogDescription>{t('jobs.detailsDescription')}</DialogDescription>
          </DialogHeader>
          {viewJob && (
            <div className='space-y-4 py-2'>
              <div className='flex items-center justify-between'>
                <h3 className='text-lg font-semibold'>{viewJob.title}</h3>
                <Badge variant='outline' className={statusColor(viewJob.status)}>
                  {statusLabel(viewJob.status)}
                </Badge>
              </div>
              <Separator />
              <div className='grid gap-3 sm:grid-cols-2'>
                <div className='flex items-center gap-2 text-sm'>
                  <Briefcase size={14} className='text-muted-foreground' />
                  <span className='text-muted-foreground'>{t('jobs.client')}</span>
                  <span className='font-medium'>{clientMap[viewJob.clientId] ?? t('jobs.unknown')}</span>
                </div>
                <div className='flex items-center gap-2 text-sm'>
                  <CalendarDays size={14} className='text-muted-foreground' />
                  <span className='text-muted-foreground'>{t('jobs.date')}</span>
                  <span className='font-medium'>
                    {format(new Date(viewJob.scheduledDate), 'PP')}
                  </span>
                </div>
                <div className='flex items-center gap-2 text-sm'>
                  <Clock size={14} className='text-muted-foreground' />
                  <span className='text-muted-foreground'>{t('jobs.time')}</span>
                  <span className='font-medium'>
                    {format(new Date(viewJob.scheduledDate), 'p')}
                  </span>
                </div>
                {viewJob.price != null && (
                  <div className='flex items-center gap-2 text-sm'>
                    <Banknote size={14} className='text-muted-foreground' />
                    <span className='text-muted-foreground'>{t('jobs.price')}</span>
                    <span className='font-medium'>
                      {money.format(viewJob.totalAmount ?? viewJob.price)}
                    </span>
                    {priceLocked && (
                      <Lock size={12} className='text-muted-foreground' aria-hidden />
                    )}
                  </div>
                )}
                {viewJob.price != null && (
                  <JobChargesSummary
                    job={viewJob}
                    upfrontPercent={viewWorkflow?.depositPercent}
                    className='sm:col-span-2'
                  />
                )}
                {priceLocked && (
                  <p className='text-xs text-muted-foreground sm:col-span-2'>
                    {t('job.priceLocked')}
                  </p>
                )}
                {viewJob.location && (
                  <div className='flex items-center gap-2 text-sm sm:col-span-2'>
                    <MapPin size={14} className='text-muted-foreground' />
                    <span className='text-muted-foreground'>{t('jobs.location')}</span>
                    <span className='font-medium'>{viewJob.location}</span>
                  </div>
                )}
              </div>
              {viewJob.description && (
                <>
                  <Separator />
                  <div className='space-y-1'>
                    <p className='text-sm text-muted-foreground'>{t('jobs.description')}</p>
                    <p className='text-sm'>{viewJob.description}</p>
                  </div>
                </>
              )}
              {viewJob.notes && (
                <>
                  <Separator />
                  <div className='space-y-1'>
                    <div className='flex items-center gap-2 text-sm text-muted-foreground'>
                      <StickyNote size={14} /> {t('jobs.notes')}
                    </div>
                    <p className='text-sm'>{viewJob.notes}</p>
                  </div>
                </>
              )}
              <Separator />
              <div className='space-y-2'>
                <p className='text-sm text-muted-foreground'>{t('jobs.progress')}</p>
                <JobWorkflowTracker jobId={viewJob._id} />
              </div>
              <Separator />
              <div className='flex flex-wrap gap-2'>
                {!liveContract && !contractsEnabled && (
                  <div className='flex w-full flex-wrap items-center gap-2 rounded-lg border border-dashed p-3'>
                    <p className='flex-1 text-sm text-muted-foreground'>{t('contracts.upsell')}</p>
                    {isOwner && (
                      <Button
                        size='sm'
                        variant='outline'
                        className='gap-1.5'
                        onClick={() => showFeatureUpgrade('ai.contract-generator')}
                      >
                        <Lock size={12} /> {t('planLimit.upgrade', { plan: 'Growth' })}
                      </Button>
                    )}
                  </div>
                )}

                {/* Once a contract is drafted its terms carry the price: it is no longer edited here. */}
                {!liveContract && viewJob.status === 'pending' && (
                  <Button
                    variant='outline'
                    className='gap-2'
                    onClick={() => setChargesMode('edit')}
                  >
                    <Pencil size={14} /> {t('charges.editButton')}
                  </Button>
                )}

                {!liveContract && contractsEnabled && viewWorkflow && canCreateContracts && (
                  <Button
                    onClick={handleGenerateContract}
                    className='gap-2'
                    disabled={createContract.isPending}
                  >
                    {createContract.isPending ? (
                      <Loader2 size={14} className='animate-spin' />
                    ) : (
                      <Sparkles size={14} />
                    )}
                    {createContract.isPending ? t('jobs.generating') : t('jobs.generateContract')}
                  </Button>
                )}

                {contractIsDraft && canViewContracts && (
                  <Button
                    variant='outline'
                    className='gap-2'
                    onClick={() => setReviewContractId(liveContract._id)}
                  >
                    <FileText size={14} /> {t('jobs.reviewSendContract')}
                  </Button>
                )}

                {(contractSent || contractSigned) && canViewContracts && (
                  <Button
                    variant='outline'
                    className='gap-2'
                    onClick={() => setReviewContractId(liveContract!._id)}
                  >
                    <FileText size={14} /> {t('contract.view')}
                  </Button>
                )}

                {contractSent && (
                  <Badge
                    variant='outline'
                    className='gap-1.5 border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-amber-600 dark:text-amber-400'
                  >
                    <Send size={14} /> {t('jobs.awaitingSignature')}
                  </Badge>
                )}

                {contractSigned && (
                  <Badge
                    variant='outline'
                    className='gap-1.5 border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-emerald-600 dark:text-emerald-400'
                  >
                    <FileText size={14} /> {t('jobs.contractSigned')}
                  </Badge>
                )}

                {contractCleared && viewJob.status === 'pending' && (
                  <Button
                    onClick={() => handleStartJob(viewJob)}
                    className='gap-2'
                    disabled={startJob.isPending}
                  >
                    {startJob.isPending ? (
                      <Loader2 size={14} className='animate-spin' />
                    ) : (
                      <Play size={14} />
                    )}
                    {t('jobs.start')}
                  </Button>
                )}
                {viewJob.status === 'in_progress' && (
                  <Button
                    onClick={() => handleCompleteJob(viewJob)}
                    className='gap-2'
                    disabled={completeJob.isPending}
                  >
                    {completeJob.isPending ? (
                      <Loader2 size={14} className='animate-spin' />
                    ) : (
                      <Briefcase size={14} />
                    )}
                    {t('jobs.markComplete')}
                  </Button>
                )}

                {invoiceCard && (
                  <Button variant='outline' onClick={handleOpenInvoiceCard} className='gap-2'>
                    <Receipt size={14} />
                    {invoiceCard.review.executeLabel}
                  </Button>
                )}

                {/* Only once the invoice is sent and the upfront minimum is awaited. */}
                {awaitingUpfrontPayment &&
                  viewJob.status === 'pending' &&
                  !depositSettled &&
                  (manualPayments ? (
                    <Button
                      variant='outline'
                      onClick={() => setDepositDialogOpen(true)}
                      className='gap-2'
                    >
                      <Banknote size={14} />
                      {t('jobs.recordDeposit')}
                    </Button>
                  ) : (
                    <p className='self-center text-sm text-muted-foreground'>
                      {t('jobs.depositPaidOnline')}
                    </p>
                  ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ContractReviewDialog
        open={!!reviewContractId}
        onOpenChange={(open) => {
          if (!open) setReviewContractId(null);
        }}
        contractId={reviewContractId}
        isSending={sendJobContract.isPending}
        onSend={handleSendContract}
        jobId={viewJob?._id}
        onRedrafted={setReviewContractId}
      />

      <JobChargesDialog
        open={!!chargesMode}
        onOpenChange={(open) => !open && setChargesMode(null)}
        job={viewJob}
        mode={chargesMode === 'beforeContract' ? 'beforeBilling' : 'edit'}
        onSaved={(saved) => {
          setViewJob(saved);
          if (chargesMode === 'beforeContract') generateContract(saved);
        }}
      />

      <DepositDialog
        open={depositDialogOpen}
        onOpenChange={setDepositDialogOpen}
        job={viewJob}
        depositPercent={viewWorkflow?.depositPercent}
      />

      <CreateJobDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        clientList={clientList}
      />
    </div>
  );
};

export default Jobs;
