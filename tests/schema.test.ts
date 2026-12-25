import { describe, expect, it } from "vitest";
import { newBackend } from "./helpers";

describe("schema", () => {
  it("rejects a role outside user and admin", async () => {
    const t = newBackend();
    await expect(
      t.run((ctx) =>
        ctx.db.insert("users", {
          tokenIdentifier: "test|1",
          name: "Test User",
          role: "owner" as "user",
          isTrustedLender: false,
        }),
      ),
    ).rejects.toThrow();
  });
});
