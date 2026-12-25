import { ConvexError } from "convex/values";

/** The viewer's own calendar day as "YYYY-MM-DD". */
export function localToday(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

/** Messages thrown as ConvexError are written for users. Others are not. */
export function errorMessage(error: unknown): string {
  return error instanceof ConvexError
    ? String(error.data)
    : "Something went wrong. Please try again.";
}
