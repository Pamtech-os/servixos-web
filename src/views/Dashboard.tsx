'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Banknote,
  Users,
  FileText,
  Star,
  TrendingUp,
  Briefcase,
  Clock,
  CreditCard,
  UserPlus,
  Settings,
  ShieldCheck,
  UserCog,
  CheckSquare,
  Globe,
  ArrowRight,
  FileSignature,
  CalendarClock,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import AIGuidanceCard from '@/components/dashboard/AIGuidanceCard';
import PrioritiesCard from '@/components/dashboard/PrioritiesCard';
import ReferralPromoCard from '@/components/dashboard/ReferralPromoCard';
import { useT } from '@/i18n/I18nProvider';
import { useFormat } from '@/i18n/format';

const RevenueChart = dynamic(() => import('@/components/charts/RevenueChart'), { ssr: false });
const JobsStatusChart = dynamic(() => import('@/components/charts/JobsStatusChart'), { ssr: false });
import {
  useAnalyticsDashboard,
  useAnalyticsRevenue,
  useAnalyticsJobs,
} from '@/hooks/queries/use-analytics';
import type { ActivityLogCategory } from '@/lib/api-client';
import { useMoney } from '@/hooks/use-money';

const STATUS_COLORS: Record<string, string> = {
  pending: '#f59e0b',
  in_progress: '#3b82f6',
  completed: '#22c55e',
  cancelled: '#ef4444',
};

const JOB_STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'] as const;

function isJobStatus(status: string): status is (typeof JOB_STATUSES)[number] {
  return (JOB_STATUSES as readonly string[]).includes(status);
}

const ACTIVITY_ICONS: Record<ActivityLogCategory, typeof Clock> = {
  invoice: FileText,
  client: UserPlus,
  job: Briefcase,
  payment: CreditCard,
  auth: ShieldCheck,
  settings: Settings,
  role: ShieldCheck,
  employee: UserCog,
  task: CheckSquare,
  request: FileText,
  website: Globe,
  contract: FileSignature,
  schedule: CalendarClock,
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

const Dashboard = () => {
  const money = useMoney();
  const t = useT();
  const format = useFormat();
  const { data: dashboardData, isPending: dashboardPending } = useAnalyticsDashboard();
  const { data: revenueData, isPending: revenuePending } = useAnalyticsRevenue(7);
  const { data: jobsData, isPending: jobsPending } = useAnalyticsJobs();

  const revenueChartData = (revenueData ?? []).map((d) => ({
    month: format.monthOf(d.month),
    revenue: d.revenue,
  }));

  const jobsChartData = (jobsData ?? [])
    .filter((d) => d.count > 0)
    .map((d) => ({
      name: isJobStatus(d.status) ? t(`jobStatus.${d.status}`) : d.status,
      value: d.count,
      fill: STATUS_COLORS[d.status] ?? '#94a3b8',
    }));

  const hasJobData = (jobsData ?? []).some((d) => d.count > 0);

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='font-display text-2xl font-bold md:text-3xl'>{t('dashboard.title')}</h1>
        <p className='text-sm text-muted-foreground'>{t('dashboard.subtitle')}</p>
      </div>

      <ReferralPromoCard />

      <PrioritiesCard />

      <AIGuidanceCard />

      {/* Stat Cards — columns follow the grid's own width (not the viewport), so they reflow when the AI panel opens */}
      <div className='grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4'>
        {[
          {
            title: t('dashboard.monthlyRevenue'),
            value: dashboardData != null
              ? money.format(dashboardData.monthlyRevenue, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
              : '—',
            sub: t('dashboard.currentMonth'),
            icon: Banknote,
            iconGradient: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--secondary)))',
          },
          {
            title: t('dashboard.activeClients'),
            value: dashboardData != null ? dashboardData.activeClientsCount.toLocaleString() : '—',
            sub: t('dashboard.withOpenJobs'),
            icon: Users,
            iconGradient: 'linear-gradient(135deg, hsl(var(--accent)), hsl(var(--primary)))',
          },
          {
            title: t('dashboard.outstandingInvoices'),
            value: dashboardData != null ? String(dashboardData.outstandingInvoices.count) : '—',
            sub: dashboardData != null
              ? t('dashboard.remaining', { amount: money.format(dashboardData.outstandingInvoices.totalAmount, { maximumFractionDigits: 2 }) })
              : '',
            icon: FileText,
            iconGradient: 'linear-gradient(135deg, hsl(var(--secondary)), hsl(var(--primary)))',
          },
          {
            title: t('dashboard.reviews'),
            value: '—',
            sub: t('dashboard.comingSoon'),
            icon: Star,
            iconGradient: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent)))',
            muted: true,
          },
        ].map((stat, i) => (
          <motion.div
            key={stat.title}
            className='h-full'
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
          >
            {dashboardPending ? (
              <Card className='h-full'>
                <CardContent className='p-6'>
                  <Skeleton className='mb-2 h-4 w-24' />
                  <Skeleton className='mb-1 h-8 w-20' />
                  <Skeleton className='h-3 w-16' />
                </CardContent>
              </Card>
            ) : (
              <Card className={stat.muted ? 'h-full overflow-hidden opacity-50' : 'h-full overflow-hidden'}>
                <CardContent className='relative p-6'>
                  <div
                    className='absolute end-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl text-primary-foreground shadow-sm'
                    style={{ background: stat.iconGradient }}
                  >
                    <stat.icon size={20} />
                  </div>
                  <p className='pe-12 text-sm font-medium text-muted-foreground'>{stat.title}</p>
                  <p className='mt-1 font-display text-2xl font-bold tabular-nums [overflow-wrap:anywhere]'>{stat.value}</p>
                  <p className='mt-1 min-h-4 text-xs text-muted-foreground [overflow-wrap:anywhere]'>{stat.sub}</p>
                </CardContent>
              </Card>
            )}
          </motion.div>
        ))}
      </div>

      {/* Charts Row */}
      <div className='grid grid-cols-1 gap-6 lg:grid-cols-3'>
        {/* Revenue Trend */}
        <motion.div
          className='lg:col-span-2'
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <Card>
            <CardHeader>
              <div className='flex w-full items-center justify-between'>
                <CardTitle className='flex items-center gap-2 text-base'>
                  <TrendingUp size={18} className='text-primary' />
                  {t('dashboard.revenueTrend')}
                </CardTitle>
                <span className='text-xs font-medium text-muted-foreground'>{t('dashboard.last7Months')}</span>
              </div>
            </CardHeader>
            <CardContent>
              {revenuePending ? (
                <Skeleton className='h-64 w-full' />
              ) : (
                <RevenueChart data={revenueChartData} />
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Jobs by Status */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Briefcase size={18} className='text-primary' />
                {t('dashboard.jobsByStatus')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {jobsPending ? (
                <Skeleton className='mx-auto h-52 w-52 rounded-full' />
              ) : !hasJobData ? (
                <div className='flex h-[260px] flex-col items-center justify-center gap-2 text-center'>
                  <p className='text-sm font-medium text-muted-foreground'>{t('dashboard.noJobs')}</p>
                  <p className='text-xs text-muted-foreground'>
                    {t('dashboard.noJobsHint')}
                  </p>
                </div>
              ) : (
                <JobsStatusChart data={jobsChartData} />
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Bottom Row */}
      <div className='grid grid-cols-1 gap-6 lg:grid-cols-2'>
        {/* Recent Activities */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
        >
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Clock size={18} className='text-primary' />
                {t('dashboard.recentActivities')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {dashboardPending ? (
                <div className='space-y-4'>
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className='flex items-start gap-3'>
                      <Skeleton className='h-8 w-8 rounded-lg' />
                      <div className='flex-1 space-y-1'>
                        <Skeleton className='h-4 w-3/4' />
                        <Skeleton className='h-3 w-1/4' />
                      </div>
                    </div>
                  ))}
                </div>
              ) : !dashboardData?.recentActivity.length ? (
                <div className='flex h-40 flex-col items-center justify-center gap-2 text-center'>
                  <p className='text-sm font-medium text-muted-foreground'>{t('dashboard.noActivity')}</p>
                  <p className='text-xs text-muted-foreground'>
                    {t('dashboard.noActivityHint')}
                  </p>
                </div>
              ) : (
                <div className='space-y-4'>
                  {dashboardData.recentActivity.map((activity) => {
                    const Icon = ACTIVITY_ICONS[activity.category] ?? Clock;
                    return (
                      <div key={activity.id} className='flex items-start gap-3'>
                        <div className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted'>
                          <Icon size={14} className='text-muted-foreground' />
                        </div>
                        <div className='min-w-0 flex-1'>
                          <p className='text-sm'>{activity.action}</p>
                          <p className='text-xs text-muted-foreground'>
                            {activity.actorName} · {format.relativeTime(activity.timestamp)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Top Clients */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
        >
          <Card>
            <CardHeader>
              <div className='flex w-full items-center justify-between'>
                <CardTitle className='flex items-center gap-2 text-base'>
                  <Users size={18} className='text-primary' />
                  {t('dashboard.topClients')}
                </CardTitle>
                <Link
                  href='/clients'
                  className='flex items-center gap-1 text-xs text-primary hover:underline'
                >
                  {t('dashboard.viewAll')} <ArrowRight size={12} />
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {dashboardPending ? (
                <div className='space-y-4'>
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className='flex items-center justify-between'>
                      <div className='flex items-center gap-3'>
                        <Skeleton className='h-9 w-9 rounded-full' />
                        <div className='space-y-1'>
                          <Skeleton className='h-4 w-28' />
                          <Skeleton className='h-3 w-20' />
                        </div>
                      </div>
                      <Skeleton className='h-4 w-16' />
                    </div>
                  ))}
                </div>
              ) : !dashboardData?.topClients.length ? (
                <div className='flex h-40 flex-col items-center justify-center gap-2 text-center'>
                  <p className='text-sm font-medium text-muted-foreground'>{t('dashboard.noClients')}</p>
                  <p className='text-xs text-muted-foreground'>
                    {t('dashboard.noClientsHint')}
                  </p>
                </div>
              ) : (
                <div className='space-y-4'>
                  {dashboardData.topClients.map((client) => (
                    <div key={client.clientId} className='flex items-center justify-between'>
                      <div className='flex items-center gap-3'>
                        <div className='gradient-bg flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-primary-foreground'>
                          {getInitials(client.name)}
                        </div>
                        <div>
                          <p className='text-sm font-medium'>{client.name}</p>
                          <p className='text-xs text-muted-foreground'>{client.email}</p>
                        </div>
                      </div>
                      <span className='font-display text-sm font-semibold'>
                        {money.format(client.totalSpent)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
};

export default Dashboard;
