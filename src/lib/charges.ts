import type {
  ChargeDiscount,
  ChargesInput,
  ChargeValueType,
  InvoiceSetup,
  TaxLine,
  TaxLineInput,
} from '@/lib/api-client';
import type { TranslationKey } from '@/i18n/translate';
import { minorUnitDigits } from '@/lib/money';

/** What the charges form edits. A discount value of 0 means no discount. */
export interface ChargesFormState {
  discountType: ChargeValueType;
  discountValue: number;
  deliveryFee: number;
  taxOnDelivery: boolean;
  taxes: TaxLineInput[];
}

export interface ChargesPreview {
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  taxes: { line: TaxLineInput; amount: number }[];
  taxAmount: number;
  total: number;
}

interface StoredCharges {
  discount?: ChargeDiscount | null;
  deliveryFee?: number;
  taxOnDelivery?: boolean;
  taxes?: TaxLine[];
}

const toTaxInput = (tax: TaxLine | TaxLineInput): TaxLineInput => ({
  code: tax.code,
  name: tax.name,
  type: tax.type,
  value: tax.value,
});

/**
 * The form's starting point: what the job or invoice already has, else the owner's defaults.
 * A job made before charges existed has none yet, so it also starts from the defaults.
 */
export function initialChargesForm(
  stored: StoredCharges | undefined,
  setup: InvoiceSetup | undefined
): ChargesFormState {
  const discount = stored?.discount ?? null;
  return {
    discountType: discount?.type ?? 'percent',
    discountValue: discount?.value ?? 0,
    deliveryFee: stored?.deliveryFee ?? 0,
    taxOnDelivery:
      stored?.taxOnDelivery ?? setup?.defaults.taxOnDelivery ?? setup?.taxDeliveryByDefault ?? true,
    taxes: (stored ? stored.taxes ?? [] : setup?.defaults.taxes ?? []).map(toTaxInput),
  };
}

/** The request body. Amounts are never sent: the server works them out. */
export function toChargesInput(form: ChargesFormState, customTaxCode: string): ChargesInput {
  return {
    discount: form.discountValue > 0 ? { type: form.discountType, value: form.discountValue } : null,
    deliveryFee: form.deliveryFee,
    taxOnDelivery: form.taxOnDelivery,
    taxes: toTaxLinesInput(form.taxes, customTaxCode),
  };
}

export function toTaxLinesInput(taxes: TaxLineInput[], customTaxCode: string): TaxLineInput[] {
  return taxes.map((tax) =>
    tax.code === customTaxCode
      ? { code: tax.code, name: tax.name?.trim(), type: tax.type, value: tax.value }
      : { code: tax.code, type: tax.type, value: tax.value }
  );
}

/**
 * Mirrors the server's sums so the form can show the total before saving: integer minor units,
 * rounded half-up on each line, so the lines add up to the total. The server's figures win.
 * O(t) in the tax lines.
 */
export function previewCharges(
  subtotal: number,
  form: ChargesFormState,
  currency: string
): ChargesPreview {
  const scale = 10 ** minorUnitDigits(currency);
  const minor = (amount: number) => Math.round(amount * scale);
  const major = (amount: number) => amount / scale;

  const subtotalMinor = minor(subtotal);
  let discountMinor = 0;
  if (form.discountValue > 0) {
    discountMinor =
      form.discountType === 'percent'
        ? Math.round((subtotalMinor * Math.min(form.discountValue, 100)) / 100)
        : Math.min(minor(form.discountValue), subtotalMinor);
  }
  const deliveryMinor = minor(form.deliveryFee);
  const baseMinor = subtotalMinor - discountMinor + (form.taxOnDelivery ? deliveryMinor : 0);

  let taxMinor = 0;
  const taxes = form.taxes.map((line) => {
    const lineMinor =
      line.type === 'percent'
        ? Math.round((baseMinor * Math.min(line.value, 100)) / 100)
        : minor(line.value);
    taxMinor += lineMinor;
    return { line, amount: major(lineMinor) };
  });

  return {
    subtotal: major(subtotalMinor),
    discountAmount: major(discountMinor),
    deliveryFee: major(deliveryMinor),
    taxes,
    taxAmount: major(taxMinor),
    total: major(subtotalMinor - discountMinor + deliveryMinor + taxMinor),
  };
}

/** The least first payment, rounded up to the currency's smallest unit so it is never short. */
export function minimumUpfront(total: number, percent: number, currency: string): number {
  const scale = 10 ** minorUnitDigits(currency);
  return Math.ceil((Math.round(total * scale) * percent) / 100) / scale;
}

/**
 * The limits the server enforces, checked before saving so the owner sees them at once.
 * Returns the first problem's message key, or null. O(t) with hash maps over the catalogue.
 */
export function validateCharges(
  subtotal: number,
  form: ChargesFormState,
  setup: InvoiceSetup
): TranslationKey | null {
  if (form.discountValue > 0) {
    if (form.discountType === 'percent' && form.discountValue > 100) {
      return 'charges.errors.discountPercent';
    }
    if (form.discountType === 'fixed' && form.discountValue > subtotal) {
      return 'charges.errors.discountOverSubtotal';
    }
  }
  return validateTaxLines(form.taxes, setup);
}

export function validateTaxLines(taxes: TaxLineInput[], setup: InvoiceSetup): TranslationKey | null {
  if (taxes.length > setup.maxTaxLines) return 'charges.errors.tooManyTaxes';
  const catalogue = new Map(setup.taxTypes.map((type) => [type.code, type]));
  const used = new Set<string>();
  for (const tax of taxes) {
    if (tax.type === 'percent' && tax.value > 100) return 'charges.errors.taxPercent';
    if (tax.code === setup.customTaxCode) {
      if (!tax.name?.trim()) return 'charges.errors.customName';
      continue;
    }
    if (!catalogue.has(tax.code)) return 'charges.errors.unknownTax';
    if (used.has(tax.code)) return 'charges.errors.duplicateTax';
    used.add(tax.code);
  }
  for (const code of used) {
    if (catalogue.get(code)?.excludes.some((other) => used.has(other))) {
      return 'charges.errors.taxConflict';
    }
  }
  return null;
}

/**
 * Catalogue codes that can't be added next to the chosen ones: already used, or excluded by
 * (or excluding) one already chosen. O(t + k) with a hash set.
 */
export function blockedTaxCodes(taxes: TaxLineInput[], setup: InvoiceSetup): Set<string> {
  const blocked = new Set<string>();
  const chosen = new Set(taxes.map((tax) => tax.code));
  for (const type of setup.taxTypes) {
    if (chosen.has(type.code)) {
      blocked.add(type.code);
      type.excludes.forEach((code) => blocked.add(code));
    } else if (type.excludes.some((code) => chosen.has(code))) {
      blocked.add(type.code);
    }
  }
  return blocked;
}

/** The printed name of a tax line: the catalogue's, or the owner's own for CUSTOM. */
export function taxLineName(tax: TaxLineInput, setup: InvoiceSetup | undefined): string {
  if (tax.code === setup?.customTaxCode) return tax.name?.trim() || '';
  return setup?.taxTypes.find((type) => type.code === tax.code)?.name ?? tax.name ?? tax.code;
}
