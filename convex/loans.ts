import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireAdmin, requireUser } from "./lib/auth";
import { assertLoanRange, latestToday, rangesOverlap } from "./lib/dates";
import { LIST_LIMIT, loansForTool, toLoanView } from "./lib/loans";
import { notify } from "./lib/notify";

/**
 * Convex mutations are serializable transactions, so checking and then writing
 * in one mutation cannot let two overlapping approvals through.
 */
async function assertDatesFree(
  ctx: MutationCtx,
  toolId: Id<"tools">,
  range: { startDate: string; endDate: string },
) {
  const approved = await loansForTool(ctx, toolId, "approved");
  if (approved.some((loan) => rangesOverlap(loan, range))) {
    throw new ConvexError("The tool is already booked for some of those days.");
  }
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const user = await requireUser(ctx);
    assertLoanRange(startDate, endDate);
    const tool = await ctx.db.get("tools", toolId);
    if (!tool || tool.isRemoved) throw new ConvexError("Tool not found.");
    if (tool.ownerId === user._id) {
      throw new ConvexError("You cannot borrow your own tool.");
    }
    const range = { startDate, endDate };
    await assertDatesFree(ctx, toolId, range);

    const pending = await loansForTool(ctx, toolId, "pending");
    if (
      pending.some(
        (loan) => loan.borrowerId === user._id && rangesOverlap(loan, range),
      )
    ) {
      throw new ConvexError("You already asked for some of those days.");
    }
    const loanId = await ctx.db.insert("loans", {
      toolId,
      borrowerId: user._id,
      ownerId: tool.ownerId,
      ...range,
      status: "pending",
    });
    await notify(ctx, loanId, "created");
    return loanId;
  },
});

export const decide = mutation({
  args: { loanId: v.id("loans"), approve: v.boolean() },
  handler: async (ctx, { loanId, approve }) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get("loans", loanId);
    // Same message for "missing" and "not yours", so IDs cannot be probed.
    if (!loan || loan.ownerId !== user._id) {
      throw new ConvexError("Request not found.");
    }
    if (loan.status !== "pending") {
      throw new ConvexError("This request was already decided.");
    }
    if (approve) {
      const tool = await ctx.db.get("tools", loan.toolId);
      if (!tool || tool.isRemoved) throw new ConvexError("Tool not found.");
      if (loan.endDate < new Date().toISOString().slice(0, 10)) {
        throw new ConvexError("Those dates have already passed.");
      }
      await assertDatesFree(ctx, loan.toolId, loan);
    }
    await ctx.db.patch("loans", loanId, {
      status: approve ? "approved" : "declined",
      decidedAt: Date.now(),
    });
    await notify(ctx, loanId, approve ? "approved" : "declined");
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get("loans", loanId);
    // The owner confirms returns. A borrower could otherwise silence reminders.
    if (!loan || loan.ownerId !== user._id) {
      throw new ConvexError("Loan not found.");
    }
    if (loan.status !== "approved") {
      throw new ConvexError("Only an approved loan can be returned.");
    }
    if (loan.startDate > latestToday()) {
      throw new ConvexError("This loan has not started yet.");
    }
    await ctx.db.patch("loans", loanId, {
      status: "returned",
      returnedAt: Date.now(),
    });
    await notify(ctx, loanId, "returned");
  },
});

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .take(LIST_LIMIT);
    return Promise.all(loans.map((loan) => toLoanView(ctx, loan)));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(LIST_LIMIT);
    return Promise.all(loans.map((loan) => toLoanView(ctx, loan)));
  },
});

export const all = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(LIST_LIMIT);
    return Promise.all(loans.map((loan) => toLoanView(ctx, loan)));
  },
});
