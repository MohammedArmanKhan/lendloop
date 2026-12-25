import { ConvexError } from "convex/values";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Longest single loan, in days. */
export const MAX_LOAN_DAYS = 90;

export function toDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Throws unless the value is a real calendar day written as "YYYY-MM-DD". */
export function assertDay(value: string): void {
  const ms = Date.parse(`${value}T00:00:00Z`);
  // Round-tripping rejects both bad formats and dates such as 2027-02-30.
  if (Number.isNaN(ms) || toDay(ms) !== value) {
    throw new ConvexError("Dates must be real days in YYYY-MM-DD form.");
  }
}

/**
 * Users' local calendars can be a day behind or ahead of UTC, so date checks
 * against "now" allow one day of slack. Only call these from mutations.
 */
export const earliestToday = () => toDay(Date.now() - DAY_MS);
export const latestToday = () => toDay(Date.now() + DAY_MS);

export function assertLoanRange(startDate: string, endDate: string): void {
  assertDay(startDate);
  assertDay(endDate);
  if (endDate < startDate) {
    throw new ConvexError("The end date is before the start date.");
  }
  if (startDate < earliestToday()) {
    throw new ConvexError("The start date is in the past.");
  }
  const days = (Date.parse(endDate) - Date.parse(startDate)) / DAY_MS + 1;
  if (days > MAX_LOAN_DAYS) {
    throw new ConvexError(`Loans are limited to ${MAX_LOAN_DAYS} days.`);
  }
}

/** Both ranges are inclusive, so sharing a single day counts as overlapping. */
export function rangesOverlap(
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}
