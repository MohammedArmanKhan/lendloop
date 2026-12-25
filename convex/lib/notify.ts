import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

/**
 * Records a notification and schedules its delivery, both inside the calling
 * mutation: if the change to the loan rolls back, so does the notification.
 */
export async function notify(
  ctx: MutationCtx,
  loanId: Id<"loans">,
  change: "created" | Doc<"loans">["status"],
) {
  const loan = await ctx.db.get("loans", loanId);
  if (!loan) return;
  const created = change === "created";
  const kind = created ? "request_created" : "request_status_changed";
  const idempotencyKey = `${kind}:${loanId}:${change}`;

  const existing = await ctx.db
    .query("automationEvents")
    .withIndex("by_idempotency_key", (q) =>
      q.eq("idempotencyKey", idempotencyKey),
    )
    .unique();
  if (existing) return;

  const eventId = await ctx.db.insert("automationEvents", {
    idempotencyKey,
    loanId,
    // Owners hear about new requests, borrowers about what happened to theirs.
    recipientId: created ? loan.ownerId : loan.borrowerId,
    kind,
    status: "pending",
    attempts: 0,
    updatedAt: Date.now(),
  });
  await ctx.scheduler.runAfter(0, internal.automation.deliver, { eventId });
}
