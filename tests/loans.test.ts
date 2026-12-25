import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { drill, newBackend, signIn } from "./helpers";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-10T12:00:00Z"));
});

async function setup() {
  const t = newBackend();
  const owner = await signIn(t, "Owner");
  const first = await signIn(t, "First");
  const second = await signIn(t, "Second");
  const toolId = await owner.as.mutation(api.tools.create, drill);
  const ask = (who: typeof first, startDate: string, endDate: string) =>
    who.as.mutation(api.loans.request, { toolId, startDate, endDate });
  return { t, owner, first, second, toolId, ask };
}

describe("overlapping loans", () => {
  it("cannot both be approved, even on a single shared day", async () => {
    const { owner, first, second, ask } = await setup();
    const a = await ask(first, "2027-03-12", "2027-03-14");
    const b = await ask(second, "2027-03-14", "2027-03-16");
    await owner.as.mutation(api.loans.decide, { loanId: a, approve: true });
    await expect(
      owner.as.mutation(api.loans.decide, { loanId: b, approve: true }),
    ).rejects.toThrow("already booked");
  });

  it("cannot be requested over an approved loan, but adjacent days can", async () => {
    const { owner, first, second, ask } = await setup();
    const a = await ask(first, "2027-03-12", "2027-03-14");
    await owner.as.mutation(api.loans.decide, { loanId: a, approve: true });
    await expect(ask(second, "2027-03-13", "2027-03-13")).rejects.toThrow(
      "already booked",
    );
    await expect(ask(second, "2027-03-15", "2027-03-16")).resolves.toBeDefined();
  });
});

describe("request validation", () => {
  it.each([
    ["2027-03-01", "2027-03-12", "past"],
    ["2027-03-14", "2027-03-12", "before the start"],
    ["2027-02-30", "2027-03-12", "real days"],
    ["2027-03-12", "2027-09-12", "limited"],
  ])("rejects %s to %s", async (start, end, message) => {
    const { first, ask } = await setup();
    await expect(ask(first, start, end)).rejects.toThrow(message);
  });

  it("rejects borrowing your own tool", async () => {
    const { owner, ask } = await setup();
    await expect(ask(owner, "2027-03-12", "2027-03-13")).rejects.toThrow(
      "your own tool",
    );
  });

  it("rejects a repeat request for the same days", async () => {
    const { first, ask } = await setup();
    await ask(first, "2027-03-12", "2027-03-14");
    await expect(ask(first, "2027-03-13", "2027-03-15")).rejects.toThrow(
      "already asked",
    );
  });
});

describe("returning", () => {
  it("makes the tool available again and blocks removal until then", async () => {
    const { t, owner, first, toolId, ask } = await setup();
    const loanId = await ask(first, "2027-03-10", "2027-03-11");
    await owner.as.mutation(api.loans.decide, { loanId, approve: true });
    const available = () =>
      t.query(api.tools.listPublic, { today: "2027-03-10" });

    expect(await available()).toHaveLength(0);
    await expect(
      owner.as.mutation(api.tools.remove, { toolId }),
    ).rejects.toThrow("returned");

    await owner.as.mutation(api.loans.markReturned, { loanId });
    expect(await available()).toHaveLength(1);
  });
});
