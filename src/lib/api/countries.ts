import { publicGet } from './core';

/** A country open to new signups, as GET /countries lists it (sorted by name). */
export interface SignupCountry {
  code: string;
  name: string;
  currency: string;
  defaultTimezone: string;
  /** Tax kinds businesses there can add to invoices; rates are entered by the owner. */
  taxTypes: { code: string; name: string; note: string | null }[];
}

export const countries = {
  list: () => publicGet<SignupCountry[]>('/countries'),
};
