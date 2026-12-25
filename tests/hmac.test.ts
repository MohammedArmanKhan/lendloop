import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MAX_SKEW_SECONDS, sign, verify } from "../convex/lib/hmac";

const secret = "test-only-secret";
const nowMs = 1_800_000_000_000;
const timestamp = String(nowMs / 1000);
const body = '{"hello":"world"}';

async function check(overrides: Partial<Parameters<typeof verify>[0]> = {}) {
  return verify({
    secret,
    timestamp,
    signature: await sign(secret, timestamp, "notify", body),
    purpose: "notify",
    body,
    nowMs,
    ...overrides,
  });
}

describe("webhook signatures", () => {
  it("matches a standard HMAC-SHA256, as n8n computes it", async () => {
    expect(await sign(secret, timestamp, "notify", body)).toBe(
      createHmac("sha256", secret)
        .update(`${timestamp}.notify.${body}`)
        .digest("hex"),
    );
  });

  it("accepts a fresh, untouched request", async () => {
    expect(await check()).toBe(true);
  });

  it.each([
    ["a changed body", { body: '{"hello":"there"}' }],
    ["another secret", { secret: "other" }],
    ["another endpoint", { purpose: "reminders" as const }],
    ["a changed timestamp", { timestamp: String(nowMs / 1000 + 1) }],
    ["a missing signature", { signature: null }],
    ["a malformed signature", { signature: "nope" }],
    ["an old request", { nowMs: nowMs + (MAX_SKEW_SECONDS + 1) * 1000 }],
    ["a future request", { nowMs: nowMs - (MAX_SKEW_SECONDS + 1) * 1000 }],
  ])("rejects %s", async (_, overrides) => {
    expect(await check(overrides)).toBe(false);
  });
});
