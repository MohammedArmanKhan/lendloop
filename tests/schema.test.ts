import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";

// convex-test locates the function root through a "_generated" path. No
// functions exist yet, so a stub is enough to exercise the schema.
const modules = { "../convex/_generated/api.js": async () => ({}) };

const user = {
  tokenIdentifier: "test|1",
  name: "Test User",
  role: "user" as const,
  isTrustedLender: false,
};

describe("schema", () => {
  it("accepts a valid user and finds them by token", async () => {
    const t = convexTest(schema, modules);
    const found = await t.run(async (ctx) => {
      await ctx.db.insert("users", user);
      return ctx.db
        .query("users")
        .withIndex("by_token", (q) => q.eq("tokenIdentifier", "test|1"))
        .unique();
    });
    expect(found?.name).toBe("Test User");
  });

  it("rejects a role outside user and admin", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.run((ctx) =>
        ctx.db.insert("users", { ...user, role: "owner" as "user" }),
      ),
    ).rejects.toThrow();
  });
});
