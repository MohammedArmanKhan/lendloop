import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { assertDay, toDay } from "./lib/dates";
import { SIGNATURE_HEADER, sign, TIMESTAMP_HEADER } from "./lib/hmac";
import { LIST_LIMIT } from "./lib/loans";

export const MAX_ATTEMPTS = 5;
/** 10s, 20s, 40s, 80s between the five attempts. */
export const retryDelayMs = (attempts: number) => 10_000 * 2 ** (attempts - 1);

/**
 * Only the fields n8n needs to address and word one notification. Returns null
 * once there is nothing left to send.
 */
export const payload = internalQuery({
  args: { eventId: v.id("automationEvents") },
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db.get("automationEvents", eventId);
    if (!event || event.status !== "pending") return null;
    const loan = await ctx.db.get("loans", event.loanId);
    const recipient = await ctx.db.get("users", event.recipientId);
    if (!loan || !recipient) return null;
    const tool = await ctx.db.get("tools", loan.toolId);
    return {
      idempotencyKey: event.idempotencyKey,
      event: event.kind,
      // Taken from the key, so a late retry still reports the change it was for.
      status: event.idempotencyKey.split(":")[2]!,
      toolName: tool?.name ?? "a tool",
      startDate: loan.startDate,
      endDate: loan.endDate,
      recipientName: recipient.name,
      recipientEmail: recipient.email ?? null,
    };
  },
});

export const recordAttempt = internalMutation({
  args: { eventId: v.id("automationEvents"), error: v.optional(v.string()) },
  handler: async (ctx, { eventId, error }) => {
    const event = await ctx.db.get("automationEvents", eventId);
    if (!event || event.status !== "pending") return;
    const attempts = event.attempts + 1;
    const retry = error !== undefined && attempts < MAX_ATTEMPTS;
    await ctx.db.patch("automationEvents", eventId, {
      attempts,
      status: error === undefined ? "sent" : retry ? "pending" : "failed",
      lastError: error,
      updatedAt: Date.now(),
    });
    if (retry) {
      await ctx.scheduler.runAfter(
        retryDelayMs(attempts),
        internal.automation.deliver,
        { eventId },
      );
    } else if (error !== undefined) {
      console.error(`Notification ${event.idempotencyKey} failed: ${error}`);
    }
  },
});

export const deliver = internalAction({
  args: { eventId: v.id("automationEvents") },
  handler: async (ctx, { eventId }): Promise<void> => {
    const data = await ctx.runQuery(internal.automation.payload, { eventId });
    if (!data) return;

    const url = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    let error: string | undefined;
    if (!url || !secret) {
      error = "N8N_WEBHOOK_URL or N8N_WEBHOOK_SECRET is not set";
    } else {
      const body = JSON.stringify(data);
      const timestamp = String(Math.floor(Date.now() / 1000));
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            [TIMESTAMP_HEADER]: timestamp,
            [SIGNATURE_HEADER]: await sign(secret, timestamp, "notify", body),
          },
          body,
        });
        if (!response.ok) error = `n8n answered ${response.status}`;
      } catch {
        error = "n8n could not be reached";
      }
    }
    await ctx.runMutation(internal.automation.recordAttempt, {
      eventId,
      error,
    });
  },
});

const reminderKey = (loanId: Id<"loans">, day: string) =>
  `overdue:${loanId}:${day}`;

/** Overdue loans that have not had a reminder sent on `today`. */
export const overdue = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_and_end_date", (q) =>
        q.eq("status", "approved").lt("endDate", today),
      )
      .take(LIST_LIMIT);

    const due = [];
    for (const loan of loans) {
      const idempotencyKey = reminderKey(loan._id, today);
      const event = await ctx.db
        .query("automationEvents")
        .withIndex("by_idempotency_key", (q) =>
          q.eq("idempotencyKey", idempotencyKey),
        )
        .unique();
      if (event?.status === "sent") continue;

      const borrower = await ctx.db.get("users", loan.borrowerId);
      const tool = await ctx.db.get("tools", loan.toolId);
      if (!borrower) continue;
      due.push({
        idempotencyKey,
        loanId: loan._id,
        toolName: tool?.name ?? "a tool",
        endDate: loan.endDate,
        recipientName: borrower.name,
        recipientEmail: borrower.email ?? null,
      });
    }
    return due;
  },
});

/**
 * n8n's write-back. Safe to repeat: there is at most one row per key, and a
 * reminder marked sent never changes again.
 */
export const recordReminder = internalMutation({
  args: {
    idempotencyKey: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { idempotencyKey, status, error }) => {
    const [prefix, rawLoanId, day] = idempotencyKey.split(":");
    const loanId = ctx.db.normalizeId("loans", rawLoanId ?? "");
    const loan = loanId && (await ctx.db.get("loans", loanId));
    if (prefix !== "overdue" || !day || !loan) return "rejected" as const;
    assertDay(day);
    if (day > toDay(Date.now())) return "rejected" as const;

    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", idempotencyKey),
      )
      .unique();
    if (existing?.status === "sent") return "duplicate" as const;

    const fields = { status, lastError: error, updatedAt: Date.now() };
    if (existing) {
      await ctx.db.patch("automationEvents", existing._id, {
        ...fields,
        attempts: existing.attempts + 1,
      });
      return "updated" as const;
    }
    await ctx.db.insert("automationEvents", {
      ...fields,
      idempotencyKey,
      loanId: loan._id,
      // From the loan, not from the request.
      recipientId: loan.borrowerId,
      kind: "overdue_reminder",
      attempts: 1,
    });
    return "created" as const;
  },
});
