import { protectedGet, protectedRequest } from './core';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ShiftEmployee {
  _id: string;
  fullName: string;
}

export interface Shift {
  _id: string;
  businessId: string;
  employeeId: string | ShiftEmployee;
  shiftDate: string;
  startTime: string;
  endTime: string;
  notes?: string;
  weekStartDate: string;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** HH:mm range; `end` may be '24:00' (open until midnight). */
export interface WorkingHours {
  start: string;
  end: string;
}

export const DEFAULT_WORKING_HOURS: WorkingHours = { start: '08:00', end: '17:00' };

export interface SchedulesList {
  data: Shift[];
  weekStartDate: string;
  /** The business's configured working hours. */
  workingHours: WorkingHours;
  /** Hour-aligned window for the grid: working hours widened to fit every shift. */
  visibleHours: WorkingHours;
}

export interface SchedulesQuery {
  weekStartDate?: string;
  employeeId?: string;
}

export interface CreateShiftInput {
  employeeId: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
  notes?: string;
}

export interface UpdateShiftInput {
  employeeId?: string;
  shiftDate?: string;
  startTime?: string;
  endTime?: string;
  notes?: string;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export const schedules = {
  list: async (
    businessId: string,
    query: SchedulesQuery = {}
  ): Promise<SchedulesList> => {
    const params = new URLSearchParams();
    if (query.weekStartDate) params.set('weekStartDate', query.weekStartDate);
    if (query.employeeId) params.set('employeeId', query.employeeId);

    const qs = params.toString();
    const path = `/schedules${qs ? `?${qs}` : ''}`;
    const envelope = await protectedGet<Shift[]>(path, businessId);
    return {
      data: envelope.data,
      weekStartDate: envelope.weekStartDate ?? query.weekStartDate ?? '',
      workingHours: envelope.workingHours ?? DEFAULT_WORKING_HOURS,
      visibleHours: envelope.visibleHours ?? envelope.workingHours ?? DEFAULT_WORKING_HOURS,
    };
  },

  getWorkingHours: async (businessId: string): Promise<WorkingHours> =>
    (await protectedGet<WorkingHours>('/schedules/working-hours', businessId)).data,

  updateWorkingHours: (businessId: string, input: WorkingHours): Promise<WorkingHours> =>
    protectedRequest<WorkingHours>('PATCH', '/schedules/working-hours', businessId, input),

  create: (businessId: string, input: CreateShiftInput): Promise<Shift> =>
    protectedRequest<Shift>('POST', '/schedules', businessId, input),

  update: (businessId: string, id: string, input: UpdateShiftInput): Promise<Shift> =>
    protectedRequest<Shift>('PATCH', `/schedules/${id}`, businessId, input),

  delete: (businessId: string, id: string): Promise<null> =>
    protectedRequest<null>('DELETE', `/schedules/${id}`, businessId),
};
