'use client';

import { EN_MESSAGES } from './messages/en';
import { useT } from './I18nProvider';

type StatusKey = keyof typeof EN_MESSAGES.status;

const titleCase = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** Label for any record status (job, invoice, contract, request…); unknown ones are title-cased. */
export function useStatusLabel(): (status: string) => string {
  const t = useT();
  return (status) =>
    status in EN_MESSAGES.status ? t(`status.${status as StatusKey}`) : titleCase(status);
}
