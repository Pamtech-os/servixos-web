'use client';

import { currentLanguage, useI18n } from '@/i18n/I18nProvider';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Plus, Trash2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/sonner';
import { useSchedules } from '@/hooks/queries/use-schedules';
import {
  useCreateShift,
  useDeleteShift,
  useUpdateWorkingHours,
} from '@/hooks/mutations/use-schedules';
import { useEmployees } from '@/hooks/queries/use-employees';
import { useScheduleAccess } from '@/hooks/permissions/use-schedule-access';
import { getApiErrorMessage } from '@/common/network/http-client';
import { DEFAULT_WORKING_HOURS, type Shift, type WorkingHours } from '@/lib/api-client';

// Monday-first offsets; names come from Intl in the app language.
const DAY_NAMES = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function toLocalDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function resolveEmployeeId(s: Shift): string {
  return typeof s.employeeId === 'string' ? s.employeeId : s.employeeId._id;
}

function resolveEmployeeName(s: Shift): string | undefined {
  return typeof s.employeeId === 'object' ? s.employeeId.fullName : undefined;
}

/** Clock time for minutes since midnight, in the app language's 12h/24h style. */
function formatClock(totalMinutes: number): string {
  const d = new Date(2000, 0, 1, Math.floor(totalMinutes / 60) % 24, totalMinutes % 60);
  return new Intl.DateTimeFormat(currentLanguage(), { hour: 'numeric', minute: '2-digit' }).format(d);
}

const formatHourLabel = (hour: number) => formatClock(hour * 60);

const formatDayMonth = (d: Date) =>
  new Intl.DateTimeFormat(currentLanguage(), { month: 'short', day: 'numeric' }).format(d);

const formatWeekday = (d: Date) =>
  new Intl.DateTimeFormat(currentLanguage(), { weekday: 'short' }).format(d);

/** Minutes since midnight for an HH:mm string ('24:00' → 1440). */
function toMinutes(time: string): number {
  const [h, m] = time.split(':');
  return parseInt(h, 10) * 60 + parseInt(m, 10);
}

/**
 * The hour rows the grid draws: the API's visible window, widened here too so a
 * shift is never cut off even if the response predates the window field.
 */
function buildTimeSlots(visible: WorkingHours, shifts: Shift[]) {
  let startHour = Math.floor(toMinutes(visible.start) / 60);
  let endHour = Math.ceil(toMinutes(visible.end) / 60);
  for (const s of shifts) {
    startHour = Math.min(startHour, Math.floor(toMinutes(s.startTime) / 60));
    endHour = Math.max(endHour, Math.ceil(toMinutes(s.endTime) / 60));
  }
  // Rows are hour slots, so the closing hour gets a row too: hours 8–17 show 8 AM through
  // 5 PM. Capped at 11 PM, because a 24:00 close would add a row for the next day.
  const lastHour = Math.min(Math.max(endHour, startHour + 1), 23);
  return Array.from({ length: lastHour - startHour + 1 }, (_, i) => {
    const hour = startHour + i;
    return { hour, label: formatHourLabel(hour) };
  });
}

function isWorkingHour(hour: number, working: WorkingHours): boolean {
  const slotStart = hour * 60;
  return slotStart + 60 > toMinutes(working.start) && slotStart < toMinutes(working.end);
}

function formatRange(range: WorkingHours): string {
  return `${formatClock(toMinutes(range.start))} – ${formatClock(toMinutes(range.end))}`;
}

const COLORS = [
  'bg-primary/15 text-primary border-primary/30',
  'bg-secondary/15 text-secondary border-secondary/30',
  'bg-emerald-500/15 text-emerald-600 border-emerald-500/30',
  'bg-amber-500/15 text-amber-600 border-amber-500/30',
  'bg-violet-500/15 text-violet-600 border-violet-500/30',
  'bg-rose-500/15 text-rose-600 border-rose-500/30',
];

function getWeekMonday(date = new Date()): string {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toLocalDate(d);
}

function addWeeks(mondayStr: string, delta: number): string {
  const d = new Date(mondayStr + 'T00:00:00');
  d.setDate(d.getDate() + delta * 7);
  return toLocalDate(d);
}

function getWeekDates(mondayStr: string): string[] {
  const monday = new Date(mondayStr + 'T00:00:00');
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return toLocalDate(d);
  });
}

function shiftColumnIndex(shiftDate: string, mondayStr: string): number {
  const s = new Date(shiftDate.slice(0, 10) + 'T00:00:00');
  const m = new Date(mondayStr + 'T00:00:00');
  return Math.round((s.getTime() - m.getTime()) / 86400000);
}

function parseHour(time: string): number {
  return parseInt(time.split(':')[0], 10);
}

function formatWeekRange(mondayStr: string): string {
  const monday = new Date(mondayStr + 'T00:00:00');
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return `${formatDayMonth(monday)} – ${formatDayMonth(sunday)}`;
}

const SchedulingTab = () => {
  const { t, language } = useI18n();
  const {
    isOwner,
    canViewSchedules,
    canCreateSchedules,
    canDeleteSchedules,
    isResolvingPermissions,
  } = useScheduleAccess();

  const [weekMonday, setWeekMonday] = useState(getWeekMonday);
  const [showAdd, setShowAdd] = useState(false);
  const [showDetail, setShowDetail] = useState<Shift | null>(null);
  const [showHours, setShowHours] = useState(false);
  const [hoursForm, setHoursForm] = useState<WorkingHours>(DEFAULT_WORKING_HOURS);
  const [form, setForm] = useState({
    employeeId: '',
    dayOffset: '',
    startTime: '',
    endTime: '',
    notes: '',
  });

  const { data: scheduleData, isLoading } = useSchedules(
    { weekStartDate: weekMonday },
    { enabled: canViewSchedules }
  );
  const { data: employeesData } = useEmployees(
    { limit: 50 },
    { enabled: canCreateSchedules }
  );
  const createShift = useCreateShift();
  const deleteShift = useDeleteShift();
  const updateWorkingHours = useUpdateWorkingHours();

  const shifts = useMemo(() => scheduleData?.data ?? [], [scheduleData]);
  const employeeList = employeesData?.data ?? [];
  const weekDates = getWeekDates(weekMonday);
  const workingHours = scheduleData?.workingHours ?? DEFAULT_WORKING_HOURS;
  const visibleHours = scheduleData?.visibleHours ?? workingHours;
  const timeSlots = useMemo(() => buildTimeSlots(visibleHours, shifts), [visibleHours, shifts]);

  // Hash map keyed "column:startHour" — each shift is drawn once, in the row it
  // starts in, so the grid renders in O(shifts + cells) instead of O(shifts × cells).
  const shiftsByCell = useMemo(() => {
    const map = new Map<string, Shift[]>();
    for (const s of shifts) {
      const key = `${shiftColumnIndex(s.shiftDate, weekMonday)}:${parseHour(s.startTime)}`;
      const bucket = map.get(key);
      if (bucket) bucket.push(s);
      else map.set(key, [s]);
    }
    for (const bucket of map.values()) {
      bucket.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [shifts, weekMonday]);

  const empColorMap: Record<string, string> = {};
  employeeList.forEach((e, i) => {
    empColorMap[e._id] = COLORS[i % COLORS.length];
  });
  shifts.forEach((s) => {
    const id = resolveEmployeeId(s);
    if (!empColorMap[id]) empColorMap[id] = COLORS[Object.keys(empColorMap).length % COLORS.length];
  });

  function openWorkingHours() {
    setHoursForm(workingHours);
    setShowHours(true);
  }

  async function handleSaveWorkingHours() {
    if (!isOwner) {
      toast.error(t('schedule.ownerOnly'));
      return;
    }
    // A time input cannot show 24:00, so an end of 00:00 means "until midnight".
    const end = hoursForm.end === '00:00' ? '24:00' : hoursForm.end;
    if (!hoursForm.start || !end) {
      toast.error(t('schedule.setBoth'));
      return;
    }
    if (hoursForm.start >= end) {
      toast.error(t('schedule.startBeforeEnd'));
      return;
    }
    try {
      await updateWorkingHours.mutateAsync({ start: hoursForm.start, end });
      setShowHours(false);
      toast.success(t('schedule.hoursUpdated'));
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  }

  async function handleAdd() {
    if (!canCreateSchedules) {
      toast.error(t('schedule.noCreate'));
      return;
    }
    if (!form.employeeId || form.dayOffset === '' || !form.startTime || !form.endTime) {
      toast.error(t('schedule.fillAll'));
      return;
    }
    const shiftDate = weekDates[parseInt(form.dayOffset, 10)];
    try {
      await createShift.mutateAsync({
        employeeId: form.employeeId,
        shiftDate,
        startTime: form.startTime,
        endTime: form.endTime,
        notes: form.notes || undefined,
      });
      setForm({ employeeId: '', dayOffset: '', startTime: '', endTime: '', notes: '' });
      setShowAdd(false);
      toast.success(t('schedule.shiftAdded'));
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  }

  async function handleDelete(id: string) {
    if (!canDeleteSchedules) {
      toast.error(t('schedule.noDelete'));
      return;
    }
    try {
      await deleteShift.mutateAsync(id);
      setShowDetail(null);
      toast.success(t('schedule.shiftDeleted'));
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  }

  const detailEmployee = showDetail
    ? employeeList.find((e) => e._id === resolveEmployeeId(showDetail))
    : null;

  if (isResolvingPermissions) {
    return (
      <div className='mt-4 py-8 text-center text-sm text-muted-foreground'>
        {t('schedule.checking')}
      </div>
    );
  }

  if (!canViewSchedules) {
    return (
      <div className='mt-4 py-8 text-center text-sm text-muted-foreground'>
        {t('schedule.noView')}
      </div>
    );
  }

  return (
    <div className='mt-4 space-y-4'>
      <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
        <h3 className='font-display text-lg font-semibold'>{t('schedule.weekly')}</h3>
        <div className='flex items-center gap-2'>
          <Button
            variant='outline'
            size='icon'
            className='h-8 w-8'
            onClick={() => setWeekMonday((m) => addWeeks(m, -1))}
            aria-label={t('schedule.prevWeek')}
          >
            <ChevronLeft size={16} />
          </Button>
          <span className='min-w-[140px] text-center text-sm font-medium'>
            {formatWeekRange(weekMonday)}
          </span>
          <Button
            variant='outline'
            size='icon'
            className='h-8 w-8'
            onClick={() => setWeekMonday((m) => addWeeks(m, 1))}
            aria-label={t('schedule.nextWeek')}
          >
            <ChevronRight size={16} />
          </Button>
          {isOwner && (
            <Button
              variant='outline'
              size='sm'
              className='ms-2 gap-1.5'
              onClick={openWorkingHours}
            >
              <Clock size={14} /> {t('schedule.workingHours')}
            </Button>
          )}
          {canCreateSchedules && (
            <Button size='sm' className='gap-1.5' onClick={() => setShowAdd(true)}>
              <Plus size={14} /> {t('schedule.addShift')}
            </Button>
          )}
        </div>
      </div>

      <p className='text-xs text-muted-foreground'>
        {t('schedule.hoursLine', { range: formatRange(workingHours) })}
      </p>

      <Card>
        <CardContent className='overflow-x-auto p-0'>
          <div className='min-w-[760px] sm:min-w-[900px]'>
            {/* Header */}
            <div className='grid grid-cols-8 border-b border-border'>
              <div className='border-e border-border p-3 text-xs font-semibold text-muted-foreground'>
                {t('schedule.time')}
              </div>
              {DAY_NAMES.map((name, i) => {
                const d = new Date(weekDates[i] + 'T00:00:00');
                return (
                  <div
                    key={name}
                    className='border-e border-border p-3 text-center last:border-e-0'
                  >
                    <div className='text-xs font-semibold'>{formatWeekday(d)}</div>
                    <div className='text-[11px] text-muted-foreground'>
                      {formatDayMonth(d)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Body */}
            {isLoading ? (
              <div className='py-12 text-center text-sm text-muted-foreground'>
                Loading schedule&hellip;
              </div>
            ) : (
              timeSlots.map(({ hour, label }) => (
                <div
                  key={hour}
                  className={`grid grid-cols-8 border-b border-border last:border-b-0 ${
                    isWorkingHour(hour, workingHours) ? '' : 'bg-muted/40'
                  }`}
                >
                  <div className='flex items-center border-e border-border px-3 py-2 text-xs text-muted-foreground'>
                    {label}
                  </div>
                  {DAY_NAMES.map((_, colIndex) => {
                    const cellShifts = shiftsByCell.get(`${colIndex}:${hour}`) ?? [];
                    return (
                      <div
                        key={colIndex}
                        className='min-h-[48px] border-e border-border p-1 last:border-e-0'
                      >
                        {cellShifts.map((s) => (
                          <button
                            key={s._id}
                            onClick={() => setShowDetail(s)}
                            className={`mb-1 w-full rounded-md border px-2 py-1 text-start text-[11px] font-medium transition-all last:mb-0 hover:opacity-80 ${
                              empColorMap[resolveEmployeeId(s)] ?? COLORS[0]
                            }`}
                          >
                            <span className='block truncate'>
                              {(
                                resolveEmployeeName(s) ??
                                employeeList.find((e) => e._id === resolveEmployeeId(s))?.fullName
                              )?.split(' ')[0] ?? '—'}
                            </span>
                            <span className='block text-[10px] font-normal opacity-80'>
                              {s.startTime}–{s.endTime}
                            </span>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Add Shift Dialog */}
      {canCreateSchedules && (
        <Dialog open={showAdd} onOpenChange={setShowAdd}>
          <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-md'>
            <DialogHeader>
              <DialogTitle>{t('schedule.addShift')}</DialogTitle>
            </DialogHeader>
            <div className='space-y-4'>
              <div>
                <Label>{t('schedule.employeeReq')}</Label>
                <Select
                  value={form.employeeId}
                  onValueChange={(v) => setForm({ ...form, employeeId: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t('schedule.selectEmployee')} />
                  </SelectTrigger>
                  <SelectContent>
                    {employeeList.map((e) => (
                      <SelectItem key={e._id} value={e._id}>
                        {e.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t('schedule.dayReq')}</Label>
                <Select
                  value={form.dayOffset}
                  onValueChange={(v) => setForm({ ...form, dayOffset: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t('schedule.selectDay')} />
                  </SelectTrigger>
                  <SelectContent>
                    {DAY_NAMES.map((name, i) => {
                      const d = new Date(weekDates[i] + 'T00:00:00');
                      return (
                        <SelectItem key={i} value={String(i)}>
                          {formatWeekday(d)} — {formatDayMonth(d)}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                <div>
                  <Label>{t('schedule.startReq')}</Label>
                  <Input
                    type='time'
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t('schedule.endReq')}</Label>
                  <Input
                    type='time'
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label>{t('schedule.notes')}</Label>
                <Textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder={t('schedule.notesPlaceholder')}
                  rows={2}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant='outline' onClick={() => setShowAdd(false)}>
                {t('schedule.cancel')}
              </Button>
              <Button onClick={handleAdd} disabled={createShift.isPending}>
                {createShift.isPending ? 'Saving…' : t('schedule.addShift')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Working Hours Dialog */}
      {isOwner && (
        <Dialog open={showHours} onOpenChange={setShowHours}>
          <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-sm'>
            <DialogHeader>
              <DialogTitle>{t('schedule.workingHours')}</DialogTitle>
            </DialogHeader>
            <div className='space-y-4'>
              <p className='text-sm text-muted-foreground'>
                {t('schedule.hoursHelp')}
              </p>
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                <div>
                  <Label>{t('schedule.opensReq')}</Label>
                  <Input
                    type='time'
                    value={hoursForm.start}
                    onChange={(e) => setHoursForm({ ...hoursForm, start: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t('schedule.closesReq')}</Label>
                  <Input
                    type='time'
                    value={hoursForm.end === '24:00' ? '00:00' : hoursForm.end}
                    onChange={(e) => setHoursForm({ ...hoursForm, end: e.target.value })}
                  />
                </div>
              </div>
              <p className='text-xs text-muted-foreground'>
                {t('schedule.midnight')}
              </p>
            </div>
            <DialogFooter>
              <Button variant='outline' onClick={() => setShowHours(false)}>
                {t('schedule.cancel')}
              </Button>
              <Button onClick={handleSaveWorkingHours} disabled={updateWorkingHours.isPending}>
                {updateWorkingHours.isPending ? 'Saving…' : t('schedule.save')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Shift Detail Dialog */}
      <Dialog open={!!showDetail} onOpenChange={(open) => !open && setShowDetail(null)}>
        <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-sm'>
          <DialogHeader>
            <DialogTitle>{t('schedule.details')}</DialogTitle>
          </DialogHeader>
          {showDetail && (
            <div className='space-y-3'>
              <div className='space-y-2 rounded-lg border border-border p-4'>
                <div>
                  <p className='text-xs text-muted-foreground'>{t('schedule.employee')}</p>
                  <p className='font-medium'>
                    {detailEmployee?.fullName ?? resolveEmployeeName(showDetail) ?? resolveEmployeeId(showDetail)}
                  </p>
                </div>
                <div>
                  <p className='text-xs text-muted-foreground'>{t('schedule.date')}</p>
                  <p className='font-medium'>
                    {new Intl.DateTimeFormat(language, {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                    }).format(new Date(showDetail.shiftDate.slice(0, 10) + 'T00:00:00'))}
                  </p>
                </div>
                <div className='flex flex-col gap-2 sm:flex-row sm:gap-4'>
                  <div>
                    <p className='text-xs text-muted-foreground'>Start</p>
                    <p className='font-medium'>{showDetail.startTime}</p>
                  </div>
                  <div>
                    <p className='text-xs text-muted-foreground'>End</p>
                    <p className='font-medium'>{showDetail.endTime}</p>
                  </div>
                </div>
                {showDetail.notes && (
                  <div>
                    <p className='text-xs text-muted-foreground'>{t('schedule.notes')}</p>
                    <p className='text-sm'>{showDetail.notes}</p>
                  </div>
                )}
              </div>
              {canDeleteSchedules && (
                <Button
                  variant='destructive'
                  size='sm'
                  className='w-full gap-2'
                  onClick={() => handleDelete(showDetail._id)}
                  disabled={deleteShift.isPending}
                >
                  <Trash2 size={14} />
                  {deleteShift.isPending ? t('schedule.deleting') : t('schedule.deleteShift')}
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SchedulingTab;
