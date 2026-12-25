/**
 * Demo data for local development and screenshots. Both functions are internal,
 * so only someone with access to the deployment can run them:
 *
 *   npx convex run seed:demo
 *   npx convex run seed:reset
 *
 * Demo members are recognised by a "demo|" token. A real Clerk token starts
 * with the issuer URL, so these can never match a signed-in person.
 */
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { toDay } from "./lib/dates";

const PREFIX = "demo|";

const demoMembers = (ctx: MutationCtx) =>
  ctx.db
    .query("users")
    .withIndex("by_token", (q) =>
      // "}" is the character after "|", so this is every token with the prefix.
      q.gte("tokenIdentifier", PREFIX).lt("tokenIdentifier", "demo}"),
    )
    .collect();

const daysFromNow = (days: number) =>
  toDay(Date.now() + days * 24 * 60 * 60 * 1000);

export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    if ((await demoMembers(ctx)).length > 0) {
      return "Demo data already exists. Run seed:reset first.";
    }
    const member = (key: string, name: string, isTrustedLender = false) =>
      ctx.db.insert("users", {
        tokenIdentifier: `${PREFIX}${key}`,
        name,
        role: "user",
        isTrustedLender,
      });
    const alex = await member("alex", "Demo Alex", true);
    const sam = await member("sam", "Demo Sam");

    const tool = (
      ownerId: Id<"users">,
      name: string,
      category: "power_tools" | "garden" | "kitchen" | "camping",
      condition: "new" | "good" | "fair",
      description: string,
    ) =>
      ctx.db.insert("tools", {
        ownerId,
        name,
        category,
        condition,
        description,
        isRemoved: false,
      });
    const drill = await tool(alex, "Cordless drill", "power_tools", "good",
      "18V drill with two batteries and a charger.");
    await tool(alex, "Stand mixer", "kitchen", "new",
      "Five litre bowl, with dough hook and whisk.");
    const trimmer = await tool(sam, "Hedge trimmer", "garden", "fair",
      "Electric, 50 cm blade. Bring your own extension lead.");
    await tool(sam, "Two-person tent", "camping", "good",
      "Pitches in ten minutes. All pegs included.");

    // Written directly, not through loans.request, so nothing is notified.
    // One upcoming request, and one loan that is overdue for the reminder demo.
    await ctx.db.insert("loans", {
      toolId: drill,
      borrowerId: sam,
      ownerId: alex,
      startDate: daysFromNow(3),
      endDate: daysFromNow(5),
      status: "pending",
    });
    await ctx.db.insert("loans", {
      toolId: trimmer,
      borrowerId: alex,
      ownerId: sam,
      startDate: daysFromNow(-7),
      endDate: daysFromNow(-2),
      status: "approved",
      decidedAt: Date.now(),
    });
    return "Added 2 demo members, 4 tools and 2 loans.";
  },
});

/**
 * Deletes the demo members, their tools, and any loan or notification that
 * involves them (including one you made yourself on a demo tool).
 */
export const reset = internalMutation({
  args: {},
  handler: async (ctx) => {
    const members = await demoMembers(ctx);
    let tools = 0;
    let loans = 0;
    for (const { _id } of members) {
      const involved = [
        ...(await ctx.db
          .query("loans")
          .withIndex("by_borrower", (q) => q.eq("borrowerId", _id))
          .collect()),
        ...(await ctx.db
          .query("loans")
          .withIndex("by_owner", (q) => q.eq("ownerId", _id))
          .collect()),
      ];
      for (const loan of involved) {
        // A loan between two demo members turns up twice.
        if (!(await ctx.db.get("loans", loan._id))) continue;
        const events = await ctx.db
          .query("automationEvents")
          .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
          .collect();
        for (const event of events) {
          await ctx.db.delete("automationEvents", event._id);
        }
        await ctx.db.delete("loans", loan._id);
        loans++;
      }
      const owned = await ctx.db
        .query("tools")
        .withIndex("by_owner", (q) => q.eq("ownerId", _id))
        .collect();
      for (const tool of owned) {
        await ctx.db.delete("tools", tool._id);
        tools++;
      }
    }
    for (const { _id } of members) await ctx.db.delete("users", _id);
    return `Removed ${members.length} demo members, ${tools} tools and ${loans} loans.`;
  },
});
