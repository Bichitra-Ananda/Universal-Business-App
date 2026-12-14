import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { CreateExpenseInput, PaymentMethod } from '../models/expense.model';

const VALID_PAYMENT_METHODS = new Set<PaymentMethod>([
  'cash',
  'card',
  'bank_transfer',
  'upi',
  'other',
]);
const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export interface ValidatedExpensePayload {
  readonly valid: boolean;
  readonly error?: string;
  readonly normalized?: {
    readonly categoryId: string;
    readonly title: string;
    readonly amount: number;
    readonly expenseDate: string;
    readonly paymentMethod: PaymentMethod;
    readonly vendor: string;
    readonly notes: string;
    readonly receiptRef: string | null;
  };
}

export interface ValidatedCategoryPayload {
  readonly valid: boolean;
  readonly error?: string;
  readonly normalized?: {
    readonly name: string;
    readonly colorHex: string;
  };
}

/**
 * Dual-layer validator enforcing expense business rules before SQLite persistence.
 */
export function validateExpenseInput(input: CreateExpenseInput): ValidatedExpensePayload {
  const categoryId = input.categoryId.trim();
  const title = input.title.trim();
  const amount = Number(input.amount);
  const expenseDate = input.expenseDate.trim();
  const paymentMethod = input.paymentMethod;
  const vendor = (input.vendor ?? '').trim();
  const notes = (input.notes ?? '').trim();
  const receiptRef = input.receiptRef?.trim() || null;

  if (!categoryId) {
    return { valid: false, error: 'Please select an expense category.' };
  }
  if (title.length < 2 || title.length > 120) {
    return { valid: false, error: 'Expense title must be between 2 and 120 characters.' };
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) {
    return { valid: false, error: 'Expense amount must be greater than 0.' };
  }
  if (!ISO_DATE_ONLY.test(expenseDate) || Number.isNaN(Date.parse(`${expenseDate}T00:00:00Z`))) {
    return { valid: false, error: 'Expense date must be a valid YYYY-MM-DD date.' };
  }
  if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
    return { valid: false, error: 'Invalid payment method.' };
  }
  if (vendor.length > 120) {
    return { valid: false, error: 'Vendor name must not exceed 120 characters.' };
  }
  if (notes.length > 1000) {
    return { valid: false, error: 'Notes must not exceed 1000 characters.' };
  }
  if (receiptRef && receiptRef.length > 200) {
    return { valid: false, error: 'Receipt reference must not exceed 200 characters.' };
  }

  const roundedAmount = Math.round(amount * 100) / 100;
  if (roundedAmount <= 0) {
    return { valid: false, error: 'Expense amount must round to at least 0.01.' };
  }

  return {
    valid: true,
    normalized: {
      categoryId,
      title,
      amount: roundedAmount,
      expenseDate,
      paymentMethod,
      vendor,
      notes,
      receiptRef,
    },
  };
}

/**
 * Validates custom expense category names and badge colors.
 */
export function validateCategoryName(name: string, colorHex = '#2563eb'): ValidatedCategoryPayload {
  const trimmedName = name.trim();
  const normalizedHex = colorHex.trim() || '#2563eb';

  if (trimmedName.length < 2 || trimmedName.length > 48) {
    return { valid: false, error: 'Category name must be between 2 and 48 characters.' };
  }
  if (!HEX_COLOR.test(normalizedHex)) {
    return { valid: false, error: 'Category color must be a valid hex code (e.g., #2563eb).' };
  }

  return {
    valid: true,
    normalized: {
      name: trimmedName,
      colorHex: normalizedHex.toLowerCase(),
    },
  };
}

/**
 * Angular reactive form validator requiring a strictly positive finite number.
 */
export function positiveAmountValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = control.value;
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return { positiveAmount: true };
    }
    return null;
  };
}

/**
 * Angular reactive form validator ensuring `YYYY-MM-DD` date strings are calendar-valid.
 */
export function expenseIsoDateValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = typeof control.value === 'string' ? control.value.trim() : '';
    if (!value) {
      return null;
    }
    if (!ISO_DATE_ONLY.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
      return { isoDate: true };
    }
    return null;
  };
}
