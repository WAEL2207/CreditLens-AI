import { FIELD_LIMITS, HISTORY_MONTHS } from "../constants";

export function clamp(num, { min, max, integer = false }) {
  const value = Math.min(Math.max(Number(num), min), max);
  return integer ? Math.round(value) : value;
}

export function limitsFor(key) {
  if (key === "LIMIT_BAL") return FIELD_LIMITS.LIMIT_BAL;
  if (key === "AGE") return FIELD_LIMITS.AGE;
  if (key.startsWith("PAY_AMT")) return FIELD_LIMITS.PAY_AMT;
  if (key.startsWith("PAY_")) return FIELD_LIMITS.PAY;
  if (key.startsWith("BILL_AMT")) return FIELD_LIMITS.BILL;
  return null;
}

/** Clamp every numeric field to the API's validated range before sending. */
export function sanitizeApplicant(values) {
  const clean = { ...values };
  for (const [key, value] of Object.entries(values)) {
    const limits = limitsFor(key);
    const num = Number(value);
    if (limits) clean[key] = clamp(Number.isNaN(num) ? limits.min : num, limits);
  }
  return clean;
}

export function sameValues(a, b) {
  if (!a || !b) return false;
  return Object.keys(a).every((key) => Number(a[key]) === Number(b[key]));
}

/** Copy the latest month's status, balance and payment into the 5 older months. */
export function fillHistoryFromLatest(values) {
  const latest = HISTORY_MONTHS[0];
  const next = { ...values };
  for (const month of HISTORY_MONTHS.slice(1)) {
    next[month.pay] = values[latest.pay];
    next[month.bill] = values[latest.bill];
    next[month.paid] = values[latest.paid];
  }
  return next;
}
