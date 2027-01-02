'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Download,
  Mail,
  Phone,
  FileText,
  Briefcase,
  ScrollText,
  Loader2,
  ExternalLink,
  Trash2,
  Upload,
  UserRoundPen,
  Eye,
} from 'lucide-react';
import CorrectClientEmailDialog from '@/components/clients/CorrectClientEmailDialog';
import { useAccess } from '@/hooks/permissions/use-access';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useClient } from '@/hooks/queries/use-clients';
import { useJobs } from '@/hooks/queries/use-jobs';
import { useClientFiles } from '@/hooks/queries/use-client-files';
import { useContracts } from '@/hooks/queries/use-contracts';
import { useSendJobContract } from '@/hooks/mutations/use-contracts';
import ContractReviewDialog from '@/components/jobs/ContractReviewDialog';
import { useInvoices } from '@/hooks/queries/use-invoices';
import { useExportClient } from '@/hooks/mutations/use-clients';
import { useUploadClientFile, useDeleteClientFile } from '@/hooks/mutations/use-files';
import { useClientChatSocket } from '@/hooks/use-client-chat-socket';
import { toast } from '@/components/ui/sonner';
import { getApiErrorMessage } from '@/common/network/http-client';
import ChatUI from '@/components/ChatUI';
import { format } from 'date-fns';
import { useMoney } from '@/hooks/use-money';
import { useT } from '@/i18n/I18nProvider';
import { useStatusLabel } from '@/i18n/status';

const statusColors: Record<string, string> = {
  paid: 'bg-green-500/10 text-green-600 dark:text-green-400',
  pending: 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400',
  partial: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  in_progress: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  completed: 'bg-green-500/10 text-green-600 dark:text-green-400',
  cancelled: 'bg-red-500/10 text-red-600 dark:text-red-400',
  signed: 'bg-green-500/10 text-green-600 dark:text-green-400',
};

// Mounted only while the Messages tab is active (Radix unmounts inactive TabsContent),
// so the chat socket connects/disconnects along with tab visibility.
const CLIENT_TABS = ['jobs', 'invoices', 'files', 'contracts', 'messages'];

function ClientMessagesPanel({ clientId, clientName }: { clientId: string; clientName: string }) {
  const {
    chatMessages,
    isClientOnline,
    typingLabel,
    sendMessage,
    emitTypingStart,
    emitTypingStop,
    attachmentLink,
  } = useClientChatSocket({
    clientId,
    peerName: clientName,
    enabled: !!clientId,
  });

  return (
    <ChatUI
      messages={chatMessages}
      onSendMessage={sendMessage}
      clientName={clientName}
      isClientOnline={isClientOnline}
      onTypingStart={emitTypingStart}
      onTypingStop={emitTypingStop}
      typingIndicatorText={typingLabel}
      resolveAttachmentUrl={attachmentLink}
      className='h-full border-border/70'
    />
  );
}

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : format(date, 'PP');
};

const ClientDetail = () => {
  const money = useMoney();
  const t = useT();
  const statusLabel = useStatusLabel();
  const params = useParams<{ id: string }>();
  // Deep links such as /clients/<id>?tab=messages (from a new-message notification). Read from the
  // router: on a client navigation window.location still holds the previous page's URL.
  const tabParam = useSearchParams().get('tab');
  const id = typeof params?.id === 'string' ? params.id : '';
  const router = useRouter();

  const { data: client, isLoading: clientLoading, refetch: refetchClient } = useClient(id);
  const {
    canEditClients,
    canViewJobs,
    canViewInvoices,
    canViewContracts,
    canUseFiles,
    canUseMessaging,
  } = useAccess();
  // Only the tabs the role includes; the rest would be refused by the API.
  const allowedTabs = CLIENT_TABS.filter(
    (tab) =>
      (tab !== 'jobs' || canViewJobs) &&
      (tab !== 'invoices' || canViewInvoices) &&
      (tab !== 'contracts' || canViewContracts) &&
      (tab !== 'files' || canUseFiles) &&
      (tab !== 'messages' || canUseMessaging)
  );
  const [chosenTab, setChosenTab] = useState<string | null>(() =>
    tabParam && CLIENT_TABS.includes(tabParam) ? tabParam : null
  );
  const activeTab =
    chosenTab && allowedTabs.includes(chosenTab) ? chosenTab : (allowedTabs[0] ?? 'files');
  const [openContractId, setOpenContractId] = useState<string | null>(null);
  const [openContractJobId, setOpenContractJobId] = useState<string | null>(null);
  const sendJobContract = useSendJobContract();
  const [correctEmailOpen, setCorrectEmailOpen] = useState(false);
  // Bumped on each open so the dialog starts fresh.
  const [correctEmailKey, setCorrectEmailKey] = useState(0);
  const openCorrectEmail = () => {
    setCorrectEmailKey((k) => k + 1);
    setCorrectEmailOpen(true);
  };

  // `?correctEmail=1` (from a request's "Correct email on client") opens the dialog once.
  useEffect(() => {
    if (!client || !canEditClients) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('correctEmail') !== '1') return;
    openCorrectEmail();
    window.history.replaceState(null, '', window.location.pathname);
  }, [client, canEditClients]);
  const { data: jobsData, isLoading: jobsLoading } = useJobs(
    { clientId: id, limit: 50 },
    { enabled: canViewJobs }
  );
  const { data: clientFiles = [], isLoading: filesLoading } = useClientFiles(id);
  const { data: contractsData, isLoading: contractsLoading } = useContracts({ clientId: id });
  const contractList = contractsData?.data ?? [];
  const exportClient = useExportClient();
  const uploadFile = useUploadClientFile(id);
  const deleteFile = useDeleteClientFile(id);

  const jobList = jobsData?.data ?? [];

  // 50 is the API's page cap; the stat card shows the full total from meta.
  const { data: invoicesData, isLoading: invoicesLoading } = useInvoices(
    { clientId: id, limit: 50 },
    { enabled: !!id && canViewInvoices }
  );
  const invoiceList = invoicesData?.data ?? [];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    uploadFile.mutate(file, {
      onSuccess: () => toast.success(t('clientDetail.fileUploaded')),
      onError: (err) => toast.error(t('clientDetail.uploadFailed'), { description: getApiErrorMessage(err) }),
    });
  };

  const handleDeleteFile = (fileId: string) => {
    deleteFile.mutate(fileId, {
      onSuccess: () => toast.success(t('clientDetail.fileDeleted')),
      onError: (err) => toast.error(t('clientDetail.deleteFailed'), { description: getApiErrorMessage(err) }),
    });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleExport = () => {
    exportClient.mutate(id, {
      onSuccess: ({ exportUrl }) => {
        window.open(exportUrl, '_blank', 'noreferrer');
        toast.success(t('clientDetail.exportReady'), {
          description: t('clientDetail.exportReadyDescription'),
        });
      },
      onError: (err) => {
        toast.error(t('clientDetail.exportFailed'), { description: getApiErrorMessage(err) });
      },
    });
  };

  if (!client && !clientLoading) {
    return (
      <div className='flex flex-col items-center justify-center py-20'>
        <p className='text-muted-foreground'>{t('clientDetail.notFound')}</p>
        <button
          onClick={() => router.push('/clients')}
          className='mt-4 text-sm text-primary hover:underline'
        >
          {t('clientDetail.back')}
        </button>
      </div>
    );
  }

  const handleSendContract = () => {
    if (!openContractJobId) return;
    sendJobContract.mutate(openContractJobId, {
      onSuccess: () => {
        setOpenContractId(null);
        toast.success(t('jobs.contractOnItsWay'), {
          description: t('jobs.contractOnItsWayDescription'),
        });
      },
      onError: (err) =>
        toast.error(t('jobs.sendContractFailed'), { description: getApiErrorMessage(err) }),
    });
  };

  const allStats = [
    {
      key: 'jobs',
      title: t('clientDetail.jobs'),
      value: jobsLoading ? '...' : String(jobsData?.meta.total ?? jobList.length),
      icon: Briefcase,
      iconGradient: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--secondary)))',
    },
    {
      key: 'invoices',
      title: t('clientDetail.invoices'),
      value: invoicesLoading ? '...' : String(invoicesData?.meta.total ?? invoiceList.length),
      icon: FileText,
      iconGradient: 'linear-gradient(135deg, rgb(16 185 129), rgb(5 150 105))',
    },
    {
      key: 'contracts',
      title: t('clientDetail.contracts'),
      value: contractsLoading ? '...' : String(contractsData?.meta.total ?? contractList.length),
      icon: ScrollText,
      iconGradient: 'linear-gradient(135deg, rgb(245 158 11), rgb(217 119 6))',
    },
  ];
  const quickStats = allStats.filter((stat) => allowedTabs.includes(stat.key));

  return (
    <div className='space-y-6'>
      <div className='flex items-center justify-between'>
        <button
          onClick={() => router.push('/clients')}
          className='flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground'
        >
          <ArrowLeft size={16} /> {t('clientDetail.back')}
        </button>
        <div className='flex flex-wrap items-center justify-end gap-2'>
          {canEditClients && client && (
            <Button size='sm' variant='outline' className='gap-1.5' onClick={openCorrectEmail}>
              <UserRoundPen size={14} /> {t('clientDetail.correctEmail')}
            </Button>
          )}
          <Button
            size='sm'
            variant='outline'
            className='gap-1.5'
            onClick={handleExport}
            disabled={exportClient.isPending}
          >
            {exportClient.isPending ? (
              <Loader2 size={14} className='animate-spin' />
            ) : (
              <ExternalLink size={14} />
            )}{' '}
            {t('clientDetail.exportData')}
          </Button>
          {/* <Button
            size='sm'
            className='gap-1.5'
            onClick={() => toast.info('Send invoice feature coming soon!')}
          >
            <Send size={14} /> Send Invoice
          </Button> */}
        </div>
      </div>

      {/* Client Info Header */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Card>
          <CardContent className='p-6'>
            {clientLoading ? (
              <div className='flex flex-col gap-4 sm:flex-row sm:items-center'>
                <Skeleton className='h-16 w-16 rounded-full' />
                <div className='space-y-2'>
                  <Skeleton className='h-6 w-48' />
                  <Skeleton className='h-4 w-64' />
                  <Skeleton className='h-4 w-40' />
                </div>
              </div>
            ) : (
              <div className='flex flex-col gap-4 sm:flex-row sm:items-center'>
                <div className='flex items-center gap-4'>
                  <div className='gradient-bg flex h-16 w-16 items-center justify-center rounded-full text-lg font-bold text-primary-foreground'>
                    {client!.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')}
                  </div>
                  <div>
                    <h1 className='font-display text-xl font-bold'>{client!.name}</h1>
                    <div className='mt-1 flex flex-wrap gap-3 text-sm text-muted-foreground'>
                      <span className='flex items-center gap-1'>
                        <Mail size={14} /> {client!.email}
                      </span>
                      {client!.phone && (
                        <span className='flex items-center gap-1'>
                          <Phone size={14} /> {client!.phone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Quick Stat Cards */}
      <div className='grid grid-cols-3 gap-4'>
        {quickStats.map((stat, i) => (
          <motion.div
            key={stat.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.05 }}
          >
            {clientLoading ? (
              <Card>
                <CardContent className='p-4'>
                  <Skeleton className='mb-2 h-4 w-16' />
                  <Skeleton className='h-6 w-12' />
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className='relative p-4'>
                  <div
                    className='absolute end-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-primary-foreground shadow-sm'
                    style={{ background: stat.iconGradient }}
                  >
                    <stat.icon size={16} />
                  </div>
                  <p className='text-xs font-medium text-muted-foreground'>{stat.title}</p>
                  <p className='mt-1 font-display text-lg font-bold'>{stat.value}</p>
                </CardContent>
              </Card>
            )}
          </motion.div>
        ))}
      </div>

      {/* Tabs */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Tabs value={activeTab} onValueChange={setChosenTab}>
          <TabsList className='w-full flex-wrap justify-start'>
            {canViewJobs && <TabsTrigger value='jobs'>{t('clientDetail.jobs')}</TabsTrigger>}
            {canViewInvoices && (
              <TabsTrigger value='invoices'>{t('clientDetail.invoices')}</TabsTrigger>
            )}
            {canUseFiles && <TabsTrigger value='files'>{t('clientDetail.files')}</TabsTrigger>}
            {canViewContracts && (
              <TabsTrigger value='contracts'>{t('clientDetail.contracts')}</TabsTrigger>
            )}
            {canUseMessaging && (
              <TabsTrigger value='messages'>{t('clientDetail.messages')}</TabsTrigger>
            )}
          </TabsList>

          {/* Jobs */}
          <TabsContent value='jobs'>
            <Card>
              <CardHeader>
                <CardTitle className='text-base'>{t('clientDetail.jobs')}</CardTitle>
              </CardHeader>
              <CardContent>
                {jobsLoading ? (
                  <div className='space-y-3'>
                    {[...Array(3)].map((_, i) => (
                      <Skeleton key={i} className='h-12 w-full' />
                    ))}
                  </div>
                ) : jobList.length === 0 ? (
                  <p className='py-4 text-center text-sm text-muted-foreground'>
                    {t('clientDetail.noJobs')}
                  </p>
                ) : (
                  <div className='space-y-3'>
                    {jobList.map((job) => (
                      <div
                        key={job._id}
                        className='flex flex-col gap-2 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between'
                      >
                        <div>
                          <p className='font-medium'>{job.title}</p>
                          <p className='text-sm text-muted-foreground'>
                            {formatDate(job.scheduledDate)}
                          </p>
                        </div>
                        <span
                          className={`w-fit rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            statusColors[job.status]
                          }`}
                        >
                          {statusLabel(job.status)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Invoices */}
          <TabsContent value='invoices'>
            <Card>
              <CardHeader>
                <CardTitle className='text-base'>{t('clientDetail.invoices')}</CardTitle>
              </CardHeader>
              <CardContent>
                {invoicesLoading ? (
                  <div className='space-y-3'>
                    {[...Array(3)].map((_, i) => (
                      <Skeleton key={i} className='h-12 w-full' />
                    ))}
                  </div>
                ) : invoiceList.length === 0 ? (
                  <p className='py-4 text-center text-sm text-muted-foreground'>
                    {t('clientDetail.noInvoices')}
                  </p>
                ) : (
                  <div className='space-y-3'>
                    {invoiceList.map((inv) => (
                      <div
                        key={inv._id}
                        className='flex flex-col gap-2 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between'
                      >
                        <div>
                          <p className='font-medium'>{inv.invoiceNumber}</p>
                          <p className='text-sm text-muted-foreground'>
                            {formatDate(inv.invoiceDate)}
                          </p>
                        </div>
                        <div className='flex items-center gap-3'>
                          <span className='font-display font-semibold'>
                            {money.format(inv.totalAmount)}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              statusColors[inv.status]
                            }`}
                          >
                            {statusLabel(inv.status)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Files */}
          {canUseFiles && (
            <TabsContent value='files'>
              <Card>
                <CardHeader className='flex flex-row items-center justify-between'>
                  <CardTitle className='text-base'>{t('clientDetail.files')}</CardTitle>
                  <label>
                    <input
                      type='file'
                      className='sr-only'
                      accept='.pdf,.doc,.docx,.png,.jpg,.jpeg'
                      onChange={handleFileUpload}
                      disabled={uploadFile.isPending}
                    />
                    <Button
                      size='sm'
                      variant='outline'
                      className='gap-1.5'
                      asChild
                      disabled={uploadFile.isPending}
                    >
                      <span>
                        {uploadFile.isPending ? (
                          <Loader2 size={14} className='animate-spin' />
                        ) : (
                          <Upload size={14} />
                        )}{' '}
                        {t('clientDetail.uploadFile')}
                      </span>
                    </Button>
                  </label>
                </CardHeader>
                <CardContent>
                  {filesLoading ? (
                    <div className='space-y-3'>
                      {[...Array(2)].map((_, i) => (
                        <Skeleton key={i} className='h-14 w-full' />
                      ))}
                    </div>
                  ) : clientFiles.length === 0 ? (
                    <p className='py-4 text-center text-sm text-muted-foreground'>
                      {t('clientDetail.noFiles')}
                    </p>
                  ) : (
                    <div className='space-y-3'>
                      {clientFiles.map((file) => (
                        <div
                          key={file._id}
                          className='flex flex-col gap-2 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between'
                        >
                          <div>
                            <p className='font-medium'>{file.filename}</p>
                            <p className='text-sm text-muted-foreground'>
                              {formatFileSize(file.filesizeBytes)} · {formatDate(file.createdAt)}
                            </p>
                          </div>
                          <div className='flex items-center gap-2'>
                            <Badge variant='outline' className='uppercase'>
                              {file.format}
                            </Badge>
                            <a
                              href={file.url}
                              target='_blank'
                              rel='noreferrer'
                              className='rounded-lg p-2 text-primary transition-colors hover:bg-primary/10'
                            >
                              <Download size={16} />
                            </a>
                            <button
                              className='rounded-lg p-2 text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50'
                              onClick={() => handleDeleteFile(file._id)}
                              disabled={deleteFile.isPending}
                            >
                              {deleteFile.isPending && deleteFile.variables === file._id ? (
                                <Loader2 size={16} className='animate-spin' />
                              ) : (
                                <Trash2 size={16} />
                              )}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Contracts */}
          <TabsContent value='contracts'>
            <Card>
              <CardHeader>
                <CardTitle className='text-base'>{t('clientDetail.contracts')}</CardTitle>
              </CardHeader>
              <CardContent>
                {contractsLoading ? (
                  <div className='space-y-3'>
                    {[...Array(2)].map((_, i) => (
                      <Skeleton key={i} className='h-14 w-full' />
                    ))}
                  </div>
                ) : contractList.length === 0 ? (
                  <p className='py-4 text-center text-sm text-muted-foreground'>
                    {t('clientDetail.noContracts')}
                  </p>
                ) : (
                  <div className='space-y-3'>
                    {contractList.map((contract) => (
                      <div
                        key={contract._id}
                        className='flex flex-col gap-2 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between'
                      >
                        <div>
                          <p className='font-medium'>{contract.title}</p>
                          <p className='text-sm text-muted-foreground'>
                            {formatDate(contract.createdAt)}
                          </p>
                        </div>
                        <div className='flex items-center gap-3'>
                          <span className='font-display font-semibold'>
                            {money.format(contract.amount)}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              statusColors[contract.status]
                            }`}
                          >
                            {statusLabel(contract.status)}
                          </span>
                          <button
                            type='button'
                            onClick={() => {
                              setOpenContractId(contract._id);
                              setOpenContractJobId(contract.jobId);
                            }}
                            aria-label={t('contractsPage.open')}
                            className='rounded-lg p-1.5 text-primary transition-colors hover:bg-primary/10'
                          >
                            <Eye size={15} />
                          </button>
                          {contract.pdfUrl && (
                            <a
                              href={contract.pdfUrl}
                              target='_blank'
                              rel='noreferrer'
                              className='rounded-lg p-1.5 text-primary transition-colors hover:bg-primary/10'
                            >
                              <Download size={15} />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Messages */}
          {canUseMessaging && (
            <TabsContent value='messages' className='mt-1'>
              <Card>
                <CardContent className='p-0'>
                  <div className='h-[400px] px-4 pb-4 pt-2 sm:h-[440px] sm:px-6 sm:pb-6 sm:pt-3'>
                    <ClientMessagesPanel clientId={id} clientName={client?.name ?? t('clientDetail.client')} />
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          )}
        </Tabs>
      </motion.div>

      {client && (
        <CorrectClientEmailDialog
          key={`${client._id}-${correctEmailKey}`}
          client={client}
          open={correctEmailOpen}
          onOpenChange={setCorrectEmailOpen}
          onStale={() => void refetchClient()}
        />
      )}
      <ContractReviewDialog
        open={!!openContractId}
        onOpenChange={(next) => !next && setOpenContractId(null)}
        contractId={openContractId}
        isSending={sendJobContract.isPending}
        onSend={handleSendContract}
        jobId={openContractJobId}
        onRedrafted={setOpenContractId}
      />
    </div>
  );
};

export default ClientDetail;
