import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { assertDay } from "./lib/dates";
import { LIST_LIMIT, loansForTool } from "./lib/loans";
import { notify } from "./lib/notify";
import { category, condition, type Category } from "./validators";

const toolFields = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
};

function cleanText(value: string, label: string, max: number): string {
  const text = value.trim();
  if (!text) throw new ConvexError(`${label} is required.`);
  if (text.length > max) {
    throw new ConvexError(`${label} must be ${max} characters or fewer.`);
  }
  return text;
}

function listedTools(ctx: QueryCtx, wanted?: Category) {
  return ctx.db
    .query("tools")
    .withIndex("by_removed_and_category", (q) =>
      wanted
        ? q.eq("isRemoved", false).eq("category", wanted)
        : q.eq("isRemoved", false),
    )
    .take(LIST_LIMIT);
}

/** A tool is out if an approved loan has started and was not yet returned. */
async function isOnLoan(ctx: QueryCtx, tool: Doc<"tools">, today: string) {
  const approved = await loansForTool(ctx, tool._id, "approved");
  return approved.some((loan) => loan.startDate <= today);
}

/**
 * The only function that works signed out. It returns names and categories of
 * available tools and nothing about owners. `today` is an argument because
 * queries must not read the clock, or their cached results would go stale.
 */
export const listPublic = query({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    assertDay(today);
    const tools = await listedTools(ctx);
    const out = await Promise.all(tools.map((t) => isOnLoan(ctx, t, today)));
    return tools
      .filter((_, i) => !out[i])
      .map((t) => ({ id: t._id, name: t.name, category: t.category }));
  },
});

export const list = query({
  args: { today: v.string(), category: v.optional(category) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    assertDay(args.today);
    const tools = await listedTools(ctx, args.category);
    return Promise.all(
      tools.map(async (tool) => {
        const owner = await ctx.db.get("users", tool.ownerId);
        return {
          id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          ownerName: owner?.name ?? "Unknown",
          ownerIsTrusted: owner?.isTrustedLender ?? false,
          isMine: tool.ownerId === user._id,
          isAvailable: !(await isOnLoan(ctx, tool, args.today)),
        };
      }),
    );
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .take(LIST_LIMIT);
    return tools
      .filter((tool) => !tool.isRemoved)
      .map((tool) => ({
        id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
      }));
  },
});

export const create = mutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    return ctx.db.insert("tools", {
      ownerId: user._id,
      name: cleanText(args.name, "Name", 80),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 500),
      isRemoved: false,
    });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...toolFields },
  handler: async (ctx, { toolId, ...fields }) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (!tool || tool.isRemoved) throw new ConvexError("Tool not found.");
    // Editing is for the owner only. Admins may remove a listing, not rewrite it.
    if (tool.ownerId !== user._id) {
      throw new ConvexError("You can only edit your own listings.");
    }
    await ctx.db.patch("tools", toolId, {
      name: cleanText(fields.name, "Name", 80),
      category: fields.category,
      condition: fields.condition,
      description: cleanText(fields.description, "Description", 500),
    });
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (!tool || tool.isRemoved) throw new ConvexError("Tool not found.");

    const isAdmin = user.role === "admin";
    if (tool.ownerId !== user._id && !isAdmin) {
      throw new ConvexError("You can only remove your own listings.");
    }
    const approved = await loansForTool(ctx, toolId, "approved");
    if (approved.length > 0 && !isAdmin) {
      throw new ConvexError("Mark its loans as returned before removing it.");
    }
    for (const loan of await loansForTool(ctx, toolId, "pending")) {
      await ctx.db.patch("loans", loan._id, {
        status: "declined",
        decidedAt: Date.now(),
      });
      await notify(ctx, loan._id, "declined");
    }
    await ctx.db.patch("tools", toolId, { isRemoved: true });
  },
});
