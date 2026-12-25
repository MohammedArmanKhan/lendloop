import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { LoanStatus } from "../validators";

/** Upper bound on every list read. Pagination is a production follow-up. */
export const LIST_LIMIT = 200;

/**
 * All loans for one tool in one status. Deliberately unbounded: a truncated read
 * here could let an overlapping loan through.
 */
export function loansForTool(
  ctx: QueryCtx,
  toolId: Id<"tools">,
  status: LoanStatus,
) {
  return ctx.db
    .query("loans")
    .withIndex("by_tool_and_status", (q) =>
      q.eq("toolId", toolId).eq("status", status),
    )
    .collect();
}

/** A loan as shown to its parties and admins. Never includes email or tokens. */
export async function toLoanView(ctx: QueryCtx, loan: Doc<"loans">) {
  const [tool, borrower, owner, events] = await Promise.all([
    ctx.db.get("tools", loan.toolId),
    ctx.db.get("users", loan.borrowerId),
    ctx.db.get("users", loan.ownerId),
    ctx.db
      .query("automationEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .order("desc")
      .take(5),
  ]);
  return {
    id: loan._id,
    toolId: loan.toolId,
    toolName: tool?.name ?? "Unknown tool",
    borrowerName: borrower?.name ?? "Unknown",
    ownerName: owner?.name ?? "Unknown",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    // What the automation did, without recipients or error details.
    activity: events.map((event) => ({
      id: event._id,
      kind: event.kind,
      status: event.status,
      at: event.updatedAt,
    })),
  };
}
