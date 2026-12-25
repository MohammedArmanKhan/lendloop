import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import {
  findUser,
  requireAdmin,
  requireIdentity,
  requireUser,
} from "./lib/auth";
import { LIST_LIMIT } from "./lib/loans";
import { role } from "./validators";

/**
 * Creates or refreshes the caller's record after sign-in. It takes no arguments,
 * so nothing here (above all the role) can be chosen by the client.
 */
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    // requireUser cannot be used: the record may not exist yet.
    const identity = await requireIdentity(ctx);
    // Never fall back to the email address: names are shown to other users.
    const profile = {
      name: identity.name ?? identity.nickname ?? "Neighbour",
      email: identity.email,
    };
    const existing = await findUser(ctx, identity.tokenIdentifier);
    if (existing) {
      await ctx.db.patch("users", existing._id, profile);
      return existing._id;
    }
    return ctx.db.insert("users", {
      ...profile,
      tokenIdentifier: identity.tokenIdentifier,
      role: "user",
      isTrustedLender: false,
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return {
      id: user._id,
      name: user.name,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
    };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").take(LIST_LIMIT);
    return users.map((user) => ({
      id: user._id,
      name: user.name,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
    }));
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    if (!(await ctx.db.get("users", userId))) {
      throw new ConvexError("User not found.");
    }
    await ctx.db.patch("users", userId, { isTrustedLender: trusted });
  },
});

/**
 * Internal, so no client can call it. The project owner makes the first admin
 * from the Convex dashboard or `npx convex run users:setRole`.
 */
export const setRole = internalMutation({
  args: { userId: v.id("users"), role },
  handler: async (ctx, args) => {
    await ctx.db.patch("users", args.userId, { role: args.role });
  },
});
