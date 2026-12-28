'use client';

import { useState } from 'react';
import type { WebsitePublicData, BookingField, BookingFieldKey } from '../types';
import { DEFAULT_BOOKING_FIELDS } from '../types';
import { fetchJson, getApiErrorCode } from '@/common/network/http-client';
import { DateValuePicker, formatDateValue } from '@/components/ui/date-picker';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { maskEmail } from '@/lib/mask-email';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://api-dev.servixos.com/api';

const INPUT_TYPE: Record<BookingFieldKey, string> = {
  clientName: 'text',
  clientEmail: 'email',
  clientPhone: 'tel',
  service: 'select',
  requestedDate: 'date',
  requestedEndDate: 'date',
  message: 'textarea',
};

/** Mirrors the API's PHONE_INPUT_PATTERN: digits, an optional leading +, and separators. */
const PHONE_PATTERN = /^\+?[0-9\s().-]{6,24}$/;
const PHONE_ERROR = 'Please enter a valid phone number using digits only, e.g. 0803 123 4567.';

/** Drops anything that can't be part of a phone number, keeping a + only in first position. */
const sanitizePhone = (raw: string): string =>
  raw.replace(/[^\d\s().+-]/g, '').replace(/(?!^)\+/g, '');

interface Props {
  data: WebsitePublicData;
  subdomain: string;
  /** Preview mode keeps test bookings out of the owner's inbox. */
  isPreview?: boolean;
  /** Service picked from a "Book Now" link; prefilled but still changeable. */
  initialService?: string;
}

export default function BookingFormClient({
  data,
  subdomain,
  isPreview = false,
  initialService = '',
}: Props) {
  const { business, website } = data;
  const { colorPrimary } = website;

  const form = website.bookingForm;
  const fields: BookingField[] = form?.fields ?? DEFAULT_BOOKING_FIELDS;
  const formTitle = form?.title ?? 'Book a Service';
  const formDescription =
    form?.description ?? "Fill out the form below and we'll get back to you within 24 hours.";

  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, f.key === 'service' ? initialService : '']))
  );
  const [submitting, setSubmitting] = useState(false);
  // The address the confirmation link went to; set once the booking is stored.
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The business is at its plan's client cap and can't take new people online; the API's
  // message says so without naming the plan.
  const [unavailable, setUnavailable] = useState<string | null>(null);

  const handleChange = (key: string, raw: string) => {
    const value = key === 'clientPhone' ? sanitizePhone(raw) : raw;
    setValues((prev) => {
      const next = { ...prev, [key]: value };
      // yyyy-MM-dd strings sort as dates: drop an end date the new start date has passed.
      if (key === 'requestedDate' && prev.requestedEndDate && prev.requestedEndDate < value) {
        next.requestedEndDate = '';
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPreview) return;
    // The date picker is a button, so the browser's `required` check doesn't cover it.
    const missingDate = fields.find(
      (f) => f.required && INPUT_TYPE[f.key] === 'date' && !values[f.key]
    );
    if (missingDate) {
      setError(`Please choose a date for "${missingDate.label}".`);
      return;
    }
    const phone = values.clientPhone?.trim();
    if (phone && !PHONE_PATTERN.test(phone)) {
      setError(PHONE_ERROR);
      return;
    }
    setSubmitting(true);
    setError(null);

    const body: Record<string, string> = {};
    for (const field of fields) {
      if (values[field.key]) body[field.key] = values[field.key];
    }

    try {
      await fetchJson(`${API_BASE}/requests?businessSlug=${subdomain}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setSubmittedEmail(body.clientEmail ?? '');
    } catch (err) {
      if (getApiErrorCode(err) === 'BOOKINGS_UNAVAILABLE') {
        setUnavailable(
          err instanceof Error && err.message
            ? err.message
            : 'This business is not taking new customers online right now. Please contact them directly.'
        );
        return;
      }
      const message = err instanceof Error ? err.message : null;
      setError(message ?? 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (unavailable) {
    return (
      <div className='flex min-h-[60vh] flex-col items-center justify-center px-4 py-20 text-center'>
        <div
          className='mb-6 flex h-16 w-16 items-center justify-center rounded-full'
          style={{ backgroundColor: `${colorPrimary}20` }}
        >
          <svg
            className='h-8 w-8'
            style={{ color: colorPrimary }}
            fill='none'
            viewBox='0 0 24 24'
            stroke='currentColor'
            strokeWidth={2}
            aria-hidden
          >
            <path
              strokeLinecap='round'
              strokeLinejoin='round'
              d='M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z'
            />
          </svg>
        </div>
        <h2 className='mb-3 text-2xl font-bold text-gray-900'>{business.name}</h2>
        <p className='mb-8 max-w-md text-gray-500'>{unavailable}</p>
        <a
          href='.'
          className='rounded-xl px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90'
          style={{ backgroundColor: colorPrimary }}
        >
          Back to Home
        </a>
      </div>
    );
  }

  // Every online booking waits for the client to confirm their email (the API sends the link),
  // so the request isn't complete until they do.
  if (submittedEmail !== null) {
    return (
      <div className='flex min-h-[60vh] flex-col items-center justify-center px-4 py-20 text-center'>
        <div
          className='mb-6 flex h-16 w-16 items-center justify-center rounded-full'
          style={{ backgroundColor: `${colorPrimary}20` }}
        >
          <svg
            className='h-8 w-8'
            style={{ color: colorPrimary }}
            fill='none'
            viewBox='0 0 24 24'
            stroke='currentColor'
            strokeWidth={2}
            aria-hidden
          >
            <path
              strokeLinecap='round'
              strokeLinejoin='round'
              d='M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z'
            />
          </svg>
        </div>
        <h2 className='mb-3 text-2xl font-bold text-gray-900'>
          Confirm your booking in your email
        </h2>
        <p className='max-w-md text-gray-600'>
          We sent a confirmation link to{' '}
          <span className='font-semibold text-gray-900'>
            {submittedEmail ? maskEmail(submittedEmail) : 'your email address'}
          </span>
          .
        </p>
        <p className='mb-8 mt-3 max-w-md text-sm text-gray-500'>
          Can&apos;t find it? Check your spam or promotions folder.
        </p>
        <a
          href='.'
          className='rounded-xl px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90'
          style={{ backgroundColor: colorPrimary }}
        >
          Back to Home
        </a>
      </div>
    );
  }

  return (
    <section className='px-4 py-16'>
      <div className='mx-auto max-w-xl'>
        <div className='mb-8 text-center'>
          <h1 className='text-3xl font-bold text-gray-900'>{formTitle}</h1>
          <p className='mt-2 text-gray-500'>{formDescription}</p>
        </div>

        <form onSubmit={handleSubmit} className='space-y-5'>
          {fields.map((field) => {
            const inputType = INPUT_TYPE[field.key];
            const value = values[field.key] ?? '';

            return (
              <div key={field.key}>
                <label
                  htmlFor={field.key}
                  className='mb-1.5 block text-sm font-medium text-gray-700'
                >
                  {field.label}
                  {field.required && <span className='ms-1 text-red-500'>*</span>}
                </label>

                {inputType === 'textarea' ? (
                  <textarea
                    id={field.key}
                    name={field.key}
                    placeholder={field.placeholder}
                    required={field.required}
                    rows={4}
                    value={value}
                    onChange={(e) => handleChange(field.key, e.target.value)}
                    className='w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 outline-none transition-colors focus:border-transparent focus:ring-2'
                    style={{ '--tw-ring-color': colorPrimary } as React.CSSProperties}
                  />
                ) : inputType === 'select' ? (
                  // Radix renders a hidden native select inside the form, so `required` still validates.
                  <Select
                    name={field.key}
                    required={field.required}
                    value={value}
                    onValueChange={(next) => handleChange(field.key, next)}
                  >
                    <SelectTrigger
                      id={field.key}
                      className='h-auto rounded-xl border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 ring-offset-white focus:ring-2 data-[placeholder]:text-gray-400'
                      style={{ '--tw-ring-color': colorPrimary } as React.CSSProperties}
                    >
                      <SelectValue placeholder={field.placeholder ?? 'Select an option'} />
                    </SelectTrigger>
                    {/* The site is always light, so the app theme's popover colours are overridden. */}
                    <SelectContent
                      className='rounded-xl border-gray-200 bg-white text-gray-900 shadow-lg'
                      style={{ '--site-brand': colorPrimary } as React.CSSProperties}
                    >
                      {(business.bookingServices ?? business.services).map((opt) => (
                        <SelectItem
                          key={opt}
                          value={opt}
                          className='cursor-pointer rounded-lg py-2.5 text-gray-900 focus:bg-gray-100 focus:text-gray-900 data-[highlighted]:bg-gray-100 data-[highlighted]:text-gray-900 data-[state=checked]:font-medium data-[state=checked]:text-[var(--site-brand)]'
                        >
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : inputType === 'date' ? (
                  <DateValuePicker
                    id={field.key}
                    value={value}
                    onChange={(next) => handleChange(field.key, next)}
                    placeholder={field.placeholder}
                    theme='site'
                    size='lg'
                    brandColor={colorPrimary}
                    // An end date can't come before the chosen start date; nothing before today.
                    min={
                      (field.key === 'requestedEndDate' && values.requestedDate) ||
                      formatDateValue(new Date())
                    }
                  />
                ) : (
                  <input
                    id={field.key}
                    name={field.key}
                    type={inputType}
                    {...(field.key === 'clientPhone' && {
                      inputMode: 'tel' as const,
                      autoComplete: 'tel',
                    })}
                    placeholder={field.placeholder}
                    required={field.required}
                    value={value}
                    onChange={(e) => handleChange(field.key, e.target.value)}
                    className='w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 outline-none transition-colors focus:ring-2'
                    style={{ '--tw-ring-color': colorPrimary } as React.CSSProperties}
                  />
                )}
              </div>
            );
          })}

          {error && <p className='rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600'>{error}</p>}

          {isPreview && (
            <p className='rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800'>
              Bookings are turned off in preview. Publish your site to start taking them.
            </p>
          )}

          <button
            type='submit'
            disabled={submitting || isPreview}
            className='w-full rounded-xl py-3.5 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60'
            style={{ backgroundColor: colorPrimary }}
          >
            {submitting ? 'Submitting…' : 'Submit Booking'}
          </button>
        </form>
      </div>
    </section>
  );
}
