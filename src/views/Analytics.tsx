'use client';

import { useI18n } from '@/i18n/I18nProvider';
import dynamic from 'next/dynamic';
import { motion } from 'framer-motion';
import { Eye, MousePointerClick, TrendingUp, Target, Info } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const TrafficChart = dynamic(() => import('@/components/charts/TrafficChart'), { ssr: false });
import { useAnalyticsTraffic } from '@/hooks/queries/use-analytics';

function formatChartDate(dateStr: string, language: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month - 1, day))
  );
}

const Analytics = () => {
  const { t, language } = useI18n();
  const { data, isPending } = useAnalyticsTraffic();

  const stats = data?.stats;
  const trafficData = (data?.trafficData ?? []).map((d) => ({
    ...d,
    date: formatChartDate(d.date, language),
  }));
  const topPages = data?.topPages ?? [];
  const hasTrafficData = trafficData.some((d) => d.pageViews > 0);

  const statCards = [
    {
      title: t('analytics.visitors'),
      value: stats != null ? stats.totalVisitors.toLocaleString(language) : '—',
      icon: Eye,
      iconGradient: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--secondary)))',
    },
    {
      title: t('analytics.pageViews'),
      value: stats != null ? stats.totalPageViews.toLocaleString(language) : '—',
      icon: MousePointerClick,
      iconGradient: 'linear-gradient(135deg, hsl(var(--secondary)), hsl(var(--primary)))',
    },
    {
      title: t('analytics.dailyAvg'),
      value: stats != null ? Math.round(stats.dailyAverage).toLocaleString(language) : '—',
      icon: TrendingUp,
      iconGradient: 'linear-gradient(135deg, hsl(var(--accent)), hsl(var(--primary)))',
    },
    {
      title: t('analytics.conversion'),
      value: stats != null ? new Intl.NumberFormat(language, {
              style: 'percent',
              minimumFractionDigits: 2,
            }).format(stats.conversionRate / 100) : '—',
      icon: Target,
      iconGradient: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent)))',
      tooltip: t('analytics.conversionTip'),
    },
  ];

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='font-display text-2xl font-bold md:text-3xl'>{t('analytics.title')}</h1>
        <p className='text-sm text-muted-foreground'>
          {t('analytics.subtitle')}
        </p>
      </div>

      {/* Stat Cards */}
      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        {statCards.map((stat, i) => (
          <motion.div
            key={stat.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
          >
            {isPending ? (
              <Card>
                <CardContent className='p-6'>
                  <Skeleton className='mb-2 h-4 w-24' />
                  <Skeleton className='mb-1 h-8 w-20' />
                  <Skeleton className='h-3 w-16' />
                </CardContent>
              </Card>
            ) : (
              <Card className='overflow-hidden'>
                <CardContent className='relative p-6'>
                  <div
                    className='absolute end-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl text-primary-foreground shadow-sm'
                    style={{ background: stat.iconGradient }}
                  >
                    <stat.icon size={20} />
                  </div>
                  <p className='text-sm font-medium text-muted-foreground'>{stat.title}</p>
                  <p className='mt-1 font-display text-2xl font-bold'>{stat.value}</p>
                  {stat.tooltip && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <p className='mt-1 flex cursor-help items-center gap-1 text-xs text-muted-foreground'>
                          <Info size={11} />
                          {t('analytics.pending')}
                        </p>
                      </TooltipTrigger>
                      <TooltipContent className='max-w-64 text-xs'>
                        {stat.tooltip}
                      </TooltipContent>
                    </Tooltip>
                  )}
                </CardContent>
              </Card>
            )}
          </motion.div>
        ))}
      </div>

      {/* Traffic Overview + Top Pages side by side */}
      <div className='grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]'>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <Card className='h-full'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <TrendingUp size={18} className='text-primary' />
                {t('analytics.overview')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isPending ? (
                <Skeleton className='h-72 w-full' />
              ) : !hasTrafficData ? (
                <div className='flex h-72 flex-col items-center justify-center gap-2 text-center'>
                  <p className='text-sm font-medium text-muted-foreground'>{t('analytics.noTraffic')}</p>
                  <p className='text-xs text-muted-foreground'>
                    {t('analytics.noTrafficBody')}
                  </p>
                </div>
              ) : (
                <TrafficChart data={trafficData} />
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <Card className='h-full'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <MousePointerClick size={18} className='text-primary' />
                {t('analytics.topPages')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isPending ? (
                <div className='space-y-4'>
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className='flex items-center gap-4'>
                      <Skeleton className='h-4 w-24' />
                      <Skeleton className='h-3 flex-1' />
                      <Skeleton className='h-4 w-16' />
                    </div>
                  ))}
                </div>
              ) : topPages.length === 0 ? (
                <div className='flex h-40 flex-col items-center justify-center gap-2 text-center'>
                  <p className='text-sm font-medium text-muted-foreground'>{t('analytics.noPages')}</p>
                  <p className='text-xs text-muted-foreground'>
                    {t('analytics.noPagesBody')}
                  </p>
                </div>
              ) : (
                <div className='space-y-4'>
                  {topPages.map((page, i) => (
                    <motion.div
                      key={page.page}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.5 + i * 0.05 }}
                      className='flex items-center gap-3'
                    >
                      <span className='w-20 shrink-0 truncate text-xs font-medium'>
                        {page.page}
                      </span>
                      <div className='flex-1'>
                        <Progress value={page.percentage} className='h-2' />
                      </div>
                      <span className='w-12 text-end text-xs font-semibold tabular-nums text-muted-foreground'>
                        {page.views.toLocaleString(language)}
                      </span>
                    </motion.div>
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

export default Analytics;
