'use client';

import { useT } from '@/i18n/I18nProvider';
import { format } from 'date-fns';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, Clock, Coffee, LogOut } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import PaginationControls from '@/components/ui/pagination-controls';
import { useEmployee, useEmployeeClockHistory } from '@/hooks/queries/use-employees';
import { useRoles } from '@/hooks/queries/use-roles';
import { formatWorkedDuration, parseBusinessLocalDateTime } from '@/common/utils/datetime';

const PAGE_SIZE = 20;

function formatDate(value?: string): string {
  const parsed = parseBusinessLocalDateTime(value);
  if (!parsed) return '—';
  return format(parsed, 'PP');
}

function formatTime(value?: string | null): string {
  const parsed = parseBusinessLocalDateTime(value);
  if (!parsed) return '—';
  return format(parsed, 'p');
}

const ClockHistory = () => {
  const t = useT();
  const params = useParams<{ employeeId: string }>();
  const employeeId = typeof params?.employeeId === 'string' ? params.employeeId : '';
  const router = useRouter();
  // The Teams tab that opened this page (e.g. ?from=time-tracking), so Back returns to it.
  const fromTab = useSearchParams().get('from');
  const teamsHref = fromTab ? `/teams?tab=${encodeURIComponent(fromTab)}` : '/teams';
  const [page, setPage] = useState(1);

  const employeeQuery = useEmployee(employeeId);
  const historyQuery = useEmployeeClockHistory(employeeId, { page, limit: PAGE_SIZE });
  const rolesQuery = useRoles();

  const employee = employeeQuery.data;
  const history = historyQuery.data?.data ?? [];
  const paginationMeta = historyQuery.data?.meta ?? {
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  };

  const roleName = useMemo(() => {
    if (!employee) return t('clockHistory.unknownRole');
    const role = (rolesQuery.data ?? []).find((item) => item._id === employee.roleId);
    return role?.name ?? t('clockHistory.unknownRole');
  }, [employee, rolesQuery.data, t]);

  useEffect(() => {
    if (page !== paginationMeta.page) {
      setPage(paginationMeta.page);
    }
  }, [page, paginationMeta.page]);

  if (employeeQuery.isLoading) {
    return (
      <div className='space-y-6'>
        <Skeleton className='h-4 w-24 rounded-md' />
        <div className='space-y-1'>
          <Skeleton className='h-8 w-56 rounded-md' />
          <Skeleton className='h-4 w-40 rounded-md' />
        </div>
        <div className='space-y-3'>
          {[...Array(4)].map((_, index) => (
            <Card key={index}>
              <CardContent className='flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between'>
                <Skeleton className='h-4 w-24 rounded-md' />
                <Skeleton className='h-4 w-64 rounded-md' />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className='flex flex-col items-center justify-center py-20'>
        <p className='text-muted-foreground'>{t('clockHistory.notFound')}</p>
        <button
          onClick={() => router.push(teamsHref)}
          className='mt-4 text-sm text-primary hover:underline'
        >
          {t('clockHistory.backToTeams')}
        </button>
      </div>
    );
  }

  return (
    <div className='space-y-6'>
      <div className='flex items-center gap-3'>
        <button
          onClick={() => router.push(teamsHref)}
          className='flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground'
        >
          <ArrowLeft size={16} /> {t('clockHistory.backToTeams')}
        </button>
      </div>

      <div>
        <h1 className='font-display text-2xl font-bold'>{t('clockHistory.title')}</h1>
        <p className='text-sm text-muted-foreground'>
          {employee.fullName} · {roleName}
        </p>
      </div>

      <div className='space-y-3'>
        {history.length === 0 ? (
          <Card>
            <CardContent className='py-12 text-center text-sm text-muted-foreground'>
              {t('clockHistory.none')}
            </CardContent>
          </Card>
        ) : (
          history.map((record, index) => (
            <motion.div
              key={record._id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.04 }}
            >
              <Card>
                <CardContent className='flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between'>
                  <div className='font-medium'>{formatDate(record.clockInAt)}</div>
                  <div className='flex flex-wrap items-center gap-3 text-sm'>
                    <span className='flex items-center gap-1.5 text-emerald-600'>
                      <Clock size={14} /> {t('timeTracking.in', { time: formatTime(record.clockInAt) })}
                    </span>
                    <span className='flex items-center gap-1.5 text-amber-600'>
                      <Coffee size={14} /> {t('timeTracking.break', { minutes: record.breakMinutes })}
                    </span>
                    <span className='flex items-center gap-1.5 text-destructive'>
                      <LogOut size={14} /> {t('timeTracking.out', { time: formatTime(record.clockOutAt) })}
                    </span>
                    <Badge variant='secondary'>
                      {(() => {
                        const duration = formatWorkedDuration(record);
                        return duration ? t('clockHistory.total', { duration }) : '—';
                      })()}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))
        )}
      </div>

      <PaginationControls
        meta={paginationMeta}
        onPageChange={setPage}
        layout='centered'
        className='pt-2'
        buttonSize='sm'
      />
    </div>
  );
};

export default ClockHistory;
