'use client';

import { useState, useEffect, memo, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Clock,
  Coffee,
  LogOut as LogOutIcon,
  Circle,
  Users,
  Loader2,
  Bell,
  CheckCheck,
  ShieldAlert,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useClock } from '@/contexts/ClockContext';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/contexts/AuthContext';
import { Skeleton } from '@/components/ui/skeleton';
import { useNotifications, useUnreadNotificationCount } from '@/hooks/queries/use-notifications';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '@/hooks/mutations/use-notifications';
import { getNotificationTarget } from '@/lib/notification-target';
import type { NotificationView } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { useOnlineEmployees } from '@/hooks/queries/use-employees';
import { useMe } from '@/hooks/queries/use-me';
import { useI18n, useT } from '@/i18n/I18nProvider';
import { useDateLocale } from '@/i18n/date-locale';

type OnlineTeamMember = {
  name: string;
  initials: string;
};

const MAX_VISIBLE_AVATARS = 5;

function toInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

const KNOWN_ROLES = ['owner', 'employee', 'staff'] as const;

function isKnownRole(role: string | null | undefined): role is (typeof KNOWN_ROLES)[number] {
  return KNOWN_ROLES.includes(role as (typeof KNOWN_ROLES)[number]);
}

function toTitleCase(value: string): string {
  if (!value) return '';
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

const OnlineTeamSection = memo(
  ({ members, isLoading }: { members: OnlineTeamMember[]; isLoading: boolean }) => {
    const t = useT();
    const visibleTeam = members.slice(0, MAX_VISIBLE_AVATARS);
    const overflowCount = Math.max(0, members.length - MAX_VISIBLE_AVATARS);

    return (
      <div className='flex items-center gap-2'>
        <div className='flex -space-x-2'>
          {visibleTeam.map((member) => (
            <Tooltip key={member.name}>
              <TooltipTrigger asChild>
                <Avatar className='h-8 w-8 cursor-pointer border-2 border-card'>
                  <AvatarFallback className='bg-muted text-[10px] font-medium'>
                    {member.initials}
                  </AvatarFallback>
                </Avatar>
              </TooltipTrigger>
              <TooltipContent side='bottom'>
                <div className='flex items-center gap-1.5'>
                  <Circle size={6} className='fill-emerald-500 text-emerald-500' />
                  {member.name}
                </div>
              </TooltipContent>
            </Tooltip>
          ))}
          {overflowCount > 0 && (
            <Popover>
              <PopoverTrigger asChild>
                <button className='flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-card bg-muted text-[10px] font-bold text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary'>
                  +{overflowCount}
                </button>
              </PopoverTrigger>
              <PopoverContent className='w-64 p-0' align='end'>
                <div className='border-b border-border px-3 py-2'>
                  <p className='flex items-center gap-1.5 text-xs font-semibold'>
                    <Users size={12} /> {t('header.allOnline', { count: members.length })}
                  </p>
                </div>
                <div className='max-h-[240px] overflow-y-auto'>
                  <div className='space-y-1 p-2'>
                    {members.map((member) => (
                      <div
                        key={member.name}
                        className='flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50'
                      >
                        <Avatar className='h-6 w-6'>
                          <AvatarFallback className='bg-muted text-[9px] font-medium'>
                            {member.initials}
                          </AvatarFallback>
                        </Avatar>
                        <span className='text-xs'>{member.name}</span>
                        <Circle size={6} className='ms-auto fill-emerald-500 text-emerald-500' />
                      </div>
                    ))}
                    {members.length === 0 && !isLoading && (
                      <p className='px-2 py-4 text-center text-xs text-muted-foreground'>
                        {t('header.nobodyClockedIn')}
                      </p>
                    )}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>
    );
  }
);
OnlineTeamSection.displayName = 'OnlineTeamSection';

const NotificationBell = memo(() => {
  const router = useRouter();
  const { t } = useI18n();
  const dateLocale = useDateLocale();
  const [open, setOpen] = useState(false);
  const { data: unreadCount = 0 } = useUnreadNotificationCount();
  const { data, isLoading } = useNotifications(open);
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const items = data?.data ?? [];

  const openNotification = (notification: NotificationView) => {
    if (!notification.readAt) markRead.mutate(notification.id);
    const target = getNotificationTarget(notification);
    if (target) {
      setOpen(false);
      target.open(router);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          aria-label={
            unreadCount > 0
              ? t('notifications.unreadLabel', { count: unreadCount })
              : t('notifications.title')
          }
          className='relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
        >
          <Bell size={18} />
          {unreadCount > 0 && (
            <Badge
              variant='destructive'
              className='absolute -top-0.5 -end-0.5 h-4 min-w-4 items-center justify-center rounded-full p-0 px-1 text-[10px] leading-none'
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </Badge>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className='w-80 p-0' align='end'>
        <div className='flex items-center justify-between gap-2 border-b border-border px-3 py-2'>
          <p className='flex items-center gap-1.5 text-xs font-semibold'>
            <Bell size={12} /> {t('notifications.title')}
          </p>
          <div className='flex items-center gap-1'>
            {unreadCount > 0 && (
              <button
                type='button'
                onClick={() => markAllRead.mutate()}
                disabled={markAllRead.isPending}
                className='flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-60'
              >
                <CheckCheck size={12} /> {t('notifications.markAllRead')}
              </button>
            )}
          </div>
        </div>
        <div className='max-h-[360px] overflow-y-auto'>
          <div className='space-y-1 p-2'>
            {isLoading &&
              Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className='h-12 w-full rounded-md' />
              ))}
            {items.map((notification) => {
              const unread = !notification.readAt;
              return (
                <button
                  key={notification.id}
                  type='button'
                  onClick={() => openNotification(notification)}
                  className={cn(
                    'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-start transition-colors hover:bg-muted/60',
                    unread && 'bg-primary/5'
                  )}
                >
                  {unread && (
                    <Circle size={6} className='mt-1.5 shrink-0 fill-primary text-primary' />
                  )}
                  <div className={unread ? '' : 'ms-3.5'}>
                    <p className='flex items-center gap-1 text-xs font-medium'>
                      {notification.type === 'online_payment_disputed' && (
                        <ShieldAlert size={12} className='shrink-0 text-destructive' aria-hidden />
                      )}
                      {notification.title}
                    </p>
                    <p className='text-xs text-muted-foreground'>{notification.body}</p>
                    <p className='mt-0.5 text-[10px] text-muted-foreground'>
                      {formatDistanceToNow(new Date(notification.createdAt), {
                        addSuffix: true,
                        locale: dateLocale,
                      })}
                    </p>
                  </div>
                </button>
              );
            })}
            {!isLoading && items.length === 0 && (
              <p className='px-2 py-6 text-center text-xs text-muted-foreground'>
                {t('notifications.empty')}
              </p>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
});
NotificationBell.displayName = 'NotificationBell';

const AppHeader = () => {
  const {
    status,
    clockIn,
    clockOut,
    startBreak,
    endBreak,
    clockedInAt,
    isActionPending,
    isClockAvailable,
  } = useClock();
  const { auth } = useAuth();
  const t = useT();
  const onlineEmployeesQuery = useOnlineEmployees();

  const user = auth.user;
  const displayName = user ? `${user.firstName} ${user.lastName}` : t('common.businessOwner');
  const initials = user
    ? `${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`.toUpperCase()
    : 'BO';
  // A team member's assigned role (Manager, Technician…) comes from /auth/me, read fresh, so a
  // change the owner makes shows here; the sign-in token only knows "owner" or "employee".
  const { data: me } = useMe();
  const assignedRole = auth.userRole === 'owner' ? null : me?.role?.name?.trim();
  const userRoleLabel = assignedRole
    ? assignedRole
    : isKnownRole(auth.userRole)
      ? t(`common.roles.${auth.userRole}`)
      : auth.userRole
        ? toTitleCase(auth.userRole)
        : t('common.user');
  const clockStatusLabel =
    status === 'clocked_in'
      ? t('header.clockedIn')
      : status === 'on_break'
        ? t('header.onBreak')
        : t('header.clockedOut');

  const onlineTeamMembers = useMemo(() => {
    const employees = Array.isArray(onlineEmployeesQuery.data) ? onlineEmployeesQuery.data : [];

    return employees.map((employee) => ({
      name: employee.fullName,
      initials: toInitials(employee.fullName),
    }));
  }, [onlineEmployeesQuery.data]);

  const [elapsed, setElapsed] = useState('');

  useEffect(() => {
    if (status === 'clocked_out' || !clockedInAt) {
      setElapsed('');
      return;
    }

    const tick = () => {
      const diff = Date.now() - clockedInAt.getTime();
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setElapsed(
        `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s
          .toString()
          .padStart(2, '0')}`
      );
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [status, clockedInAt]);

  const controlsDisabled = isActionPending;

  return (
    <header className='sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-border bg-card/95 px-3 py-2.5 backdrop-blur-sm sm:px-4 sm:py-3 md:px-6'>
      <div className='flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2'>
        <AnimatePresence mode='wait'>
          {!isClockAvailable ? null : status === 'clocked_out' ? (
            <motion.div
              key='clock-in'
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
            >
              <Button
                size='sm'
                aria-label={t('header.clockIn')}
                className='gap-1.5 whitespace-nowrap bg-emerald-600 px-2 text-primary-foreground hover:bg-emerald-700 sm:px-3'
                onClick={clockIn}
                disabled={controlsDisabled}
              >
                {isActionPending ? (
                  <Loader2 size={14} className='animate-spin' />
                ) : (
                  <Clock size={14} />
                )}
                <span className='hidden sm:inline'>{t('header.clockIn')}</span>
              </Button>
            </motion.div>
          ) : (
            <motion.div
              key='clock-actions'
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className='flex items-center gap-2'
            >
              {status === 'clocked_in' ? (
                <Button
                  size='sm'
                  variant='outline'
                  aria-label={t('header.takeBreak')}
                  className='gap-1.5 whitespace-nowrap px-2 sm:px-3'
                  onClick={startBreak}
                  disabled={controlsDisabled}
                >
                  {isActionPending ? (
                    <Loader2 size={14} className='animate-spin' />
                  ) : (
                    <Coffee size={14} />
                  )}
                  <span className='hidden sm:inline'>{t('header.takeBreak')}</span>
                </Button>
              ) : (
                <Button
                  size='sm'
                  variant='outline'
                  aria-label={t('header.endBreak')}
                  className='gap-1.5 whitespace-nowrap border-amber-500/50 px-2 text-amber-600 sm:px-3'
                  onClick={endBreak}
                  disabled={controlsDisabled}
                >
                  {isActionPending ? (
                    <Loader2 size={14} className='animate-spin' />
                  ) : (
                    <Coffee size={14} />
                  )}
                  <span className='hidden sm:inline'>{t('header.endBreak')}</span>
                </Button>
              )}
              <Button
                size='sm'
                variant='outline'
                aria-label={t('header.clockOut')}
                className='gap-1.5 whitespace-nowrap border-destructive/50 px-2 text-destructive hover:bg-destructive/10 sm:px-3'
                onClick={clockOut}
                disabled={controlsDisabled}
              >
                {isActionPending ? (
                  <Loader2 size={14} className='animate-spin' />
                ) : (
                  <LogOutIcon size={14} />
                )}
                <span className='hidden sm:inline'>{t('header.clockOut')}</span>
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
        {elapsed && (
          <span className='hidden rounded-md bg-muted px-2 py-1 font-mono text-xs text-muted-foreground sm:inline-block'>
            {elapsed}
          </span>
        )}
      </div>

      <div className='hidden lg:block'>
        <OnlineTeamSection members={onlineTeamMembers} isLoading={onlineEmployeesQuery.isLoading} />
      </div>

      <div className='ms-2 flex shrink-0 items-center gap-2 sm:gap-3'>
        <NotificationBell />
        <div className='hidden text-end sm:block'>
          <p className='text-sm font-semibold'>{displayName}</p>
          <p className='text-xs text-muted-foreground'>
            {userRoleLabel}
            {isClockAvailable && ` (${clockStatusLabel})`}
          </p>
        </div>
        <div className='gradient-bg flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-primary-foreground'>
          {initials}
        </div>
      </div>
    </header>
  );
};

export default memo(AppHeader);
