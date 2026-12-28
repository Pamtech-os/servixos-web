'use client';

import { format } from 'date-fns';
import { useT } from '@/i18n/I18nProvider';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus,
  Search,
  Mail,
  Phone,
  ShieldCheck,
  Eye,
  Pencil,
  Trash2,
  Loader2,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import PhoneInput, {
  emptyPhone,
  getDefaultCountry,
  optionalPhoneError,
  phoneFromString,
} from '@/components/PhoneInput';
import type { PhoneValue } from '@/components/PhoneInput';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { DateValuePicker } from '@/components/ui/date-picker';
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
import PaginationControls from '@/components/ui/pagination-controls';
import ConfirmModal from '@/components/ConfirmModal';
import { useEmployees } from '@/hooks/queries/use-employees';
import { useRoles } from '@/hooks/queries/use-roles';
import {
  useCreateEmployee,
  useDeleteEmployee,
  useUpdateEmployee,
} from '@/hooks/mutations/use-employees';
import { toast } from '@/components/ui/sonner';
import { getApiErrorMessage, isPlanLimitReached } from '@/common/network/http-client';
import { usePlanLimitGuard } from '@/components/plan-limits/plan-limit-store';
import { PlanUsageHint } from '@/components/plan-limits/PlanUsage';
import type { Employee } from '@/lib/api-client';

const PAGE_SIZE = 5;

type EmployeeForm = {
  fullName: string;
  email: string;
  phone: PhoneValue;
  roleId: string;
  weeklyHoursTarget: string;
  dateJoined: string;
};

// Builds a fresh form each time so the phone country is read from the browser, not at SSR import
const emptyForm = (): EmployeeForm => ({
  fullName: '',
  email: '',
  phone: emptyPhone(getDefaultCountry()),
  roleId: '',
  weeklyHoursTarget: '40',
  dateJoined: '',
});

function getInitials(fullName: string): string {
  return fullName
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase();
}

function formatDate(value?: string): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return format(parsed, 'PP');
}


const EmployeesTab = () => {
  const t = useT();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState<Employee | null>(null);
  const [showDetail, setShowDetail] = useState<Employee | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeForm>(emptyForm);
  const [phoneErr, setPhoneErr] = useState<string | null>(null);

  const employeesQuery = useEmployees({
    search: search || undefined,
    roleId: roleFilter !== 'all' ? roleFilter : undefined,
    page,
    limit: PAGE_SIZE,
  });
  const rolesQuery = useRoles();

  const createEmployee = useCreateEmployee();
  const planLimitReached = usePlanLimitGuard();
  const updateEmployee = useUpdateEmployee();
  const deleteEmployee = useDeleteEmployee();

  const employees = employeesQuery.data?.data ?? [];
  const paginationMeta =
    employeesQuery.data?.meta ?? {
      page: 1,
      limit: PAGE_SIZE,
      total: 0,
      totalPages: 0,
    };
  const roleList = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);

  const roleNameById = useMemo(
    () => Object.fromEntries(roleList.map((role) => [role._id, role.name])),
    [roleList]
  );

  useEffect(() => {
    if (page !== paginationMeta.page) {
      setPage(paginationMeta.page);
    }
  }, [page, paginationMeta.page]);

  const isSubmitting = createEmployee.isPending || updateEmployee.isPending;

  const resetForm = () => {
    setForm(emptyForm());
    setPhoneErr(null);
  };

  const openAddDialog = () => {
    if (planLimitReached('employees')) return;
    resetForm();
    setShowAdd(true);
  };

  const openEditDialog = (employee: Employee) => {
    setForm({
      fullName: employee.fullName,
      email: employee.email,
      phone: phoneFromString(employee.phone, getDefaultCountry()),
      roleId: employee.roleId,
      weeklyHoursTarget: String(employee.weeklyHoursTarget),
      dateJoined: employee.dateJoined ? employee.dateJoined.split('T')[0] : '',
    });
    setPhoneErr(null);
    setShowEdit(employee);
  };

  const validateForm = (): { weeklyHoursTarget: number } | null => {
    if (!form.fullName.trim() || !form.email.trim() || !form.roleId) {
      toast.error(t('employees.fillRequired'));
      return null;
    }

    const weeklyHoursTarget = Number(form.weeklyHoursTarget);
    if (!Number.isFinite(weeklyHoursTarget) || weeklyHoursTarget < 1 || weeklyHoursTarget > 168) {
      toast.error(t('employees.hoursRange'));
      return null;
    }

    const phoneProblem = optionalPhoneError(form.phone, t);
    setPhoneErr(phoneProblem);
    if (phoneProblem) {
      toast.error(t('employees.validPhone'));
      return null;
    }

    return { weeklyHoursTarget };
  };

  const handleCreate = () => {
    const parsed = validateForm();
    if (!parsed) return;

    createEmployee.mutate(
      {
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.e164 || undefined,
        roleId: form.roleId,
        weeklyHoursTarget: parsed.weeklyHoursTarget,
        dateJoined: form.dateJoined || undefined,
      },
      {
        onSuccess: (employee) => {
          toast.success(t('employees.created'), {
            description: t('employees.createdBody', { name: employee.fullName }),
          });
          setShowAdd(false);
          resetForm();
          setPage(1);
        },
        onError: (err) => {
          // The plan limit dialog explains it; the form keeps what was typed.
          if (isPlanLimitReached(err)) return;
          toast.error(t('employees.createFailed'), { description: getApiErrorMessage(err) });
        },
      }
    );
  };

  const handleUpdate = () => {
    if (!showEdit) return;
    const parsed = validateForm();
    if (!parsed) return;

    updateEmployee.mutate(
      {
        id: showEdit._id,
        input: {
          fullName: form.fullName.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.e164 || undefined,
          roleId: form.roleId,
          weeklyHoursTarget: parsed.weeklyHoursTarget,
          dateJoined: form.dateJoined || undefined,
        },
      },
      {
        onSuccess: (employee) => {
          toast.success(t('employees.updated'), {
            description: t('employees.updatedBody', { name: employee.fullName }),
          });
          setShowEdit(null);
          if (showDetail?._id === employee._id) {
            setShowDetail(employee);
          }
        },
        onError: (err) => {
          toast.error(t('employees.updateFailed'), { description: getApiErrorMessage(err) });
        },
      }
    );
  };

  const handleDelete = () => {
    if (!deleteTarget) return;

    deleteEmployee.mutate(deleteTarget._id, {
      onSuccess: () => {
        toast.success(t('employees.deleted'), {
          description: t('employees.deletedBody', { name: deleteTarget.fullName }),
        });
        if (showDetail?._id === deleteTarget._id) {
          setShowDetail(null);
        }
        setDeleteTarget(null);
      },
      onError: (err) => {
        toast.error(t('employees.deleteFailed'), { description: getApiErrorMessage(err) });
      },
    });
  };

  return (
    <div className='mt-4 space-y-4'>
      <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex w-full flex-col gap-3 sm:flex-row sm:items-center'>
          <div className='relative w-full flex-1 sm:max-w-xs'>
            <Search
              size={16}
              className='absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground'
            />
            <Input
              placeholder={t('employees.search')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className='ps-9'
            />
          </div>
          <Select
            value={roleFilter}
            onValueChange={(value) => {
              setRoleFilter(value);
              setPage(1);
            }}
          >
            <SelectTrigger className='w-full sm:w-48'>
              <SelectValue placeholder={t('employees.filterRole')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>{t('employees.allRoles')}</SelectItem>
              {roleList.map((role) => (
                <SelectItem key={role._id} value={role._id}>
                  {role.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className='flex items-center gap-2'>
          <PlanUsageHint resource='employees' />
          <Button size='sm' className='gap-1.5' onClick={openAddDialog}>
            <Plus size={14} /> {t('employees.add')}
          </Button>
        </div>
      </div>

      {employeesQuery.isLoading ? (
        <div className='space-y-3'>
          {[...Array(4)].map((_, index) => (
            <Card key={index}>
              <CardContent className='flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between'>
                <div className='flex items-center gap-3'>
                  <Skeleton className='h-10 w-10 rounded-full' />
                  <div className='space-y-1.5'>
                    <Skeleton className='h-4 w-32' />
                    <Skeleton className='h-3 w-44' />
                  </div>
                </div>
                <div className='flex items-center gap-2'>
                  <Skeleton className='h-6 w-20 rounded-md' />
                  <Skeleton className='h-8 w-8 rounded-md' />
                  <Skeleton className='h-8 w-8 rounded-md' />
                  <Skeleton className='h-8 w-8 rounded-md' />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <>
          <div className='space-y-3'>
            {employees.map((employee, index) => (
              <motion.div
                key={employee._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
              >
                <Card className='transition-shadow hover:shadow-md'>
                  <CardContent className='flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between'>
                    <div className='flex min-w-0 items-center gap-3'>
                      <div className='gradient-bg flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-primary-foreground'>
                        {getInitials(employee.fullName)}
                      </div>
                      <div className='min-w-0 flex-1'>
                        <p className='truncate font-medium'>{employee.fullName}</p>
                        <div className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground'>
                          <span className='flex min-w-0 max-w-full items-center gap-1'>
                            <Mail size={12} className='shrink-0' />
                            <span className='truncate' title={employee.email}>
                              {employee.email}
                            </span>
                          </span>
                          {employee.phone && (
                            <span className='flex shrink-0 items-center gap-1'>
                              <Phone size={12} /> {employee.phone}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className='flex shrink-0 items-center gap-2'>
                      <Badge variant='outline' className='gap-1'>
                        <ShieldCheck size={12} /> {roleNameById[employee.roleId] ?? t('employees.unknownRole')}
                      </Badge>
                      <Button
                        size='icon'
                        variant='ghost'
                        onClick={() => setShowDetail(employee)}
                        title={t('employees.view')}
                      >
                        <Eye size={14} />
                      </Button>
                      <Button
                        size='icon'
                        variant='ghost'
                        onClick={() => openEditDialog(employee)}
                        title={t('employees.editLabel')}
                      >
                        <Pencil size={14} />
                      </Button>
                      <Button
                        size='icon'
                        variant='ghost'
                        className='text-destructive hover:text-destructive'
                        onClick={() => setDeleteTarget(employee)}
                        title={t('employees.deleteLabel')}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
            {employees.length === 0 && (
              <p className='py-8 text-center text-sm text-muted-foreground'>{t('employees.none')}</p>
            )}
          </div>

          <PaginationControls
            meta={paginationMeta}
            onPageChange={setPage}
            layout='centered'
            className='pt-2'
            buttonSize='sm'
          />
        </>
      )}

      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>{t('employees.addNew')}</DialogTitle>
          </DialogHeader>
          <div className='space-y-4'>
            <div>
              <Label>{t('employees.fullNameReq')}</Label>
              <Input
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder={t('employees.namePlaceholder')}
              />
            </div>
            <div>
              <Label>{t('employees.emailReq')}</Label>
              <Input
                type='email'
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder='john@servix.com'
              />
            </div>
            <div>
              <Label>{t('employees.phone')}</Label>
              <PhoneInput
                id='add-employee-phone'
                value={form.phone}
                onChange={(phone) => {
                  setForm((prev) => ({ ...prev, phone }));
                  setPhoneErr(null);
                }}
                error={phoneErr ?? undefined}
              />
            </div>
            <div>
              <Label>{t('employees.roleReq')}</Label>
              <Select value={form.roleId} onValueChange={(value) => setForm({ ...form, roleId: value })}>
                <SelectTrigger>
                  <SelectValue placeholder={t('employees.selectRole')} />
                </SelectTrigger>
                <SelectContent>
                  {roleList.map((role) => (
                    <SelectItem key={role._id} value={role._id}>
                      {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t('employees.hoursReq')}</Label>
              <Input
                type='number'
                min={1}
                max={168}
                value={form.weeklyHoursTarget}
                onChange={(e) => setForm({ ...form, weeklyHoursTarget: e.target.value })}
              />
            </div>
            <div>
              <Label>{t('employees.dateJoined')}</Label>
              <DateValuePicker
                value={form.dateJoined}
                onChange={(dateJoined) => setForm((prev) => ({ ...prev, dateJoined }))}
                clearable
              />
            </div>
            <p className='rounded-lg border border-border bg-muted/50 p-3 text-xs text-muted-foreground'>
              {t('employees.inviteNote')}
            </p>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setShowAdd(false)} disabled={isSubmitting}>
              {t('employees.cancel')}
            </Button>
            <Button onClick={handleCreate} disabled={isSubmitting || rolesQuery.isLoading || roleList.length === 0}>
              {isSubmitting ? <Loader2 size={14} className='me-1 animate-spin' /> : null}
              {t('employees.add')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!showEdit} onOpenChange={(open) => !open && setShowEdit(null)}>
        <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>{t('employees.edit')}</DialogTitle>
          </DialogHeader>
          <div className='space-y-4'>
            <div>
              <Label>{t('employees.fullNameReq')}</Label>
              <Input
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder={t('employees.namePlaceholder')}
              />
            </div>
            <div>
              <Label>{t('employees.emailReq')}</Label>
              <Input
                type='email'
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder='john@servix.com'
              />
            </div>
            <div>
              <Label>{t('employees.phone')}</Label>
              <PhoneInput
                id='edit-employee-phone'
                value={form.phone}
                onChange={(phone) => {
                  setForm((prev) => ({ ...prev, phone }));
                  setPhoneErr(null);
                }}
                error={phoneErr ?? undefined}
              />
            </div>
            <div>
              <Label>{t('employees.roleReq')}</Label>
              <Select value={form.roleId} onValueChange={(value) => setForm({ ...form, roleId: value })}>
                <SelectTrigger>
                  <SelectValue placeholder={t('employees.selectRole')} />
                </SelectTrigger>
                <SelectContent>
                  {roleList.map((role) => (
                    <SelectItem key={role._id} value={role._id}>
                      {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t('employees.hoursReq')}</Label>
              <Input
                type='number'
                min={1}
                max={168}
                value={form.weeklyHoursTarget}
                onChange={(e) => setForm({ ...form, weeklyHoursTarget: e.target.value })}
              />
            </div>
            <div>
              <Label>{t('employees.dateJoined')}</Label>
              <DateValuePicker
                value={form.dateJoined}
                onChange={(dateJoined) => setForm((prev) => ({ ...prev, dateJoined }))}
                clearable
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setShowEdit(null)} disabled={isSubmitting}>
              {t('employees.cancel')}
            </Button>
            <Button onClick={handleUpdate} disabled={isSubmitting || rolesQuery.isLoading || roleList.length === 0}>
              {isSubmitting ? <Loader2 size={14} className='me-1 animate-spin' /> : null}
              {t('employees.saveChanges')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!showDetail} onOpenChange={(open) => !open && setShowDetail(null)}>
        <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-lg'>
          <DialogHeader>
            <DialogTitle>{t('employees.details')}</DialogTitle>
          </DialogHeader>
          {showDetail && (
            <div className='space-y-4'>
              <div className='flex items-center gap-4'>
                <div className='gradient-bg flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-bold text-primary-foreground'>
                  {getInitials(showDetail.fullName)}
                </div>
                <div className='min-w-0'>
                  <h3 className='font-display text-lg font-bold [overflow-wrap:anywhere]'>
                    {showDetail.fullName}
                  </h3>
                  <Badge variant='outline'>
                    {roleNameById[showDetail.roleId] ?? t('employees.unknownRole')}
                  </Badge>
                </div>
              </div>
              <div className='grid grid-cols-1 gap-3 rounded-lg border border-border p-4 sm:grid-cols-2'>
                <div className='min-w-0'>
                  <p className='text-xs text-muted-foreground'>{t('employees.email')}</p>
                  <p className='text-sm font-medium [overflow-wrap:anywhere]'>{showDetail.email}</p>
                </div>
                <div className='min-w-0'>
                  <p className='text-xs text-muted-foreground'>{t('employees.phone')}</p>
                  <p className='text-sm font-medium [overflow-wrap:anywhere]'>
                    {showDetail.phone ?? '—'}
                  </p>
                </div>
                <div>
                  <p className='text-xs text-muted-foreground'>{t('employees.dateJoined')}</p>
                  <p className='text-sm font-medium'>{formatDate(showDetail.dateJoined)}</p>
                </div>
                <div>
                  <p className='text-xs text-muted-foreground'>{t('employees.hoursTarget')}</p>
                  <p className='text-sm font-medium'>{t('employees.hoursValue', { hours: showDetail.weeklyHoursTarget })}</p>
                </div>
              </div>
              <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                <Button
                  variant='outline'
                  onClick={() => {
                    setShowDetail(null);
                    openEditDialog(showDetail);
                  }}
                >
                  {t('employees.edit')}
                </Button>
                <Button
                  variant='outline'
                  onClick={() => {
                    setShowDetail(null);
                    router.push(`/teams/clock-history/${showDetail._id}?from=employees`);
                  }}
                >
                  {t('employees.viewClock')}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmModal
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('employees.deleteTitle')}
        description={t('employees.deleteConfirm', { name: deleteTarget?.fullName ?? '' })}
        confirmLabel={t('employees.delete')}
        onConfirm={handleDelete}
      />
    </div>
  );
};

export default EmployeesTab;
