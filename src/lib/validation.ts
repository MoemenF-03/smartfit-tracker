/**
 * Form validation.
 *
 * Deliberately hand-rolled rather than pulled from a schema library: the rules
 * here are a dozen numeric ranges, and owning them keeps the error copy in the
 * app's own voice ("Height looks off — 100–250 cm") instead of a generic
 * "Number must be greater than or equal to 100".
 */

export type FieldErrors = Record<string, string>;

/**
 * The translated copy every validator needs.
 *
 * Passed in rather than looked up: these helpers are synchronous and are called
 * from both server actions and Client Components, so neither `getTranslations`
 * (async, server-only) nor `useTranslations` (hook) can be reached from here.
 * Build one with `validationCopy()` on the server or `useValidationCopy()` on
 * the client and thread it through.
 */
export interface ValidationCopy {
  (key: string, values?: Record<string, string | number>): string;
}

export interface ParsedForm<T> {
  values: T;
  errors: FieldErrors;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

function raw(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Required non-empty string. */
export function requiredText(
  form: FormData,
  key: string,
  errors: FieldErrors,
  v: ValidationCopy,
  label: string,
  maxLength = 120,
): string {
  const value = raw(form, key);
  if (!value) {
    errors[key] = v("required", { label });
    return "";
  }
  if (value.length > maxLength) {
    errors[key] = v("tooLong", { label, max: maxLength });
    return value.slice(0, maxLength);
  }
  return value;
}

export function optionalText(form: FormData, key: string, maxLength = 500): string | null {
  const value = raw(form, key);
  if (!value) return null;
  return value.slice(0, maxLength);
}

/** Required number within an inclusive range. */
export function requiredNumber(
  form: FormData,
  key: string,
  errors: FieldErrors,
  v: ValidationCopy,
  label: string,
  min: number,
  max: number,
  unit = "",
): number {
  const value = raw(form, key);
  if (!value) {
    errors[key] = v("required", { label });
    return 0;
  }
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed)) {
    errors[key] = v("mustBeNumber", { label });
    return 0;
  }
  if (parsed < min || parsed > max) {
    errors[key] = v("looksOff", { label, min, max, unit });
    return parsed;
  }
  return parsed;
}

/** Number that defaults to 0 when the field is left blank. */
export function optionalNumber(
  form: FormData,
  key: string,
  errors: FieldErrors,
  v: ValidationCopy,
  label: string,
  min: number,
  max: number,
): number {
  const value = raw(form, key);
  if (!value) return 0;
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed)) {
    errors[key] = v("mustBeNumber", { label });
    return 0;
  }
  if (parsed < min || parsed > max) {
    errors[key] = v("outOfRange", { label, min, max });
    return parsed;
  }
  return parsed;
}

/**
 * Number that stays *unset* when the field is left blank.
 *
 * Not a variant of optionalNumber: there, blank means 0, which is right for a
 * macro (no protein is a real fact) and wrong for a quantity, where "0 g" and
 * "didn't weigh it" are different statements — and 0 violates the column's
 * `> 0` check besides. Anything invalid also returns null so a rejected value
 * can never reach an insert if a caller forgets to test hasErrors().
 */
export function optionalNullableNumber(
  form: FormData,
  key: string,
  errors: FieldErrors,
  v: ValidationCopy,
  label: string,
  min: number,
  max: number,
  unit = "",
): number | null {
  const value = raw(form, key);
  if (!value) return null;
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed)) {
    errors[key] = v("mustBeNumber", { label });
    return null;
  }
  if (parsed < min || parsed > max) {
    errors[key] = v("looksOff", { label, min, max, unit });
    return null;
  }
  return parsed;
}

/** Value must be one of a fixed union. */
export function requiredEnum<T extends string>(
  form: FormData,
  key: string,
  errors: FieldErrors,
  v: ValidationCopy,
  label: string,
  allowed: readonly T[],
): T {
  const value = raw(form, key) as T;
  if (!value) {
    errors[key] = v("required", { label });
    return allowed[0]!;
  }
  if (!allowed.includes(value)) {
    errors[key] = v("pickValid", { label: label.toLowerCase() });
    return allowed[0]!;
  }
  return value;
}

export function requiredDate(
  form: FormData,
  key: string,
  errors: FieldErrors,
  v: ValidationCopy,
  label: string,
): string {
  const value = raw(form, key);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    errors[key] = v("invalidDate", { label });
    return "";
  }
  return value;
}

// --- Auth ------------------------------------------------------------------

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(form: FormData, errors: FieldErrors, v: ValidationCopy): string {
  const value = raw(form, "email").toLowerCase();
  if (!value) {
    errors.email = v("emailRequired");
    return "";
  }
  if (!EMAIL_RE.test(value)) {
    errors.email = v("invalidEmail");
  }
  return value;
}

export function validatePassword(
  form: FormData,
  errors: FieldErrors,
  v: ValidationCopy,
  key = "password",
): string {
  const value = typeof form.get(key) === "string" ? (form.get(key) as string) : "";
  if (!value) {
    errors[key] = v("passwordRequired");
    return "";
  }
  if (value.length < 8) {
    errors[key] = v("passwordTooShort");
  }
  return value;
}
