import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { drill, newBackend, signIn } from "./helpers";

const today = "2027-03-10";
const range = { startDate: "2027-03-12", endDate: "2027-03-14" };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${today}T12:00:00Z`));
});

/** Owner lists a drill, borrower asks for it; a bystander and an admin exist. */
async function scenario() {
  const t = newBackend();
  const owner = await signIn(t, "Owner");
  const borrower = await signIn(t, "Borrower");
  const other = await signIn(t, "Other");
  const admin = await signIn(t, "Admin", true);
  const toolId = await owner.as.mutation(api.tools.create, drill);
  const loanId = await borrower.as.mutation(api.loans.request, {
    toolId,
    ...range,
  });
  return { t, owner, borrower, other, admin, toolId, loanId };
}

describe("signed out", () => {
  it("can see only the name and category of available tools", async () => {
    const { t } = await scenario();
    const tools = await t.query(api.tools.listPublic, { today });
    expect(tools).toHaveLength(1);
    expect(Object.keys(tools[0]!).sort()).toEqual(["category", "id", "name"]);
  });

  it("cannot use signed-in functions", async () => {
    const { t, loanId } = await scenario();
    await expect(t.query(api.tools.list, { today })).rejects.toThrow("sign in");
    await expect(t.mutation(api.tools.create, drill)).rejects.toThrow("sign in");
    await expect(
      t.mutation(api.loans.decide, { loanId, approve: true }),
    ).rejects.toThrow("sign in");
  });
});

describe("user", () => {
  it("starts as a plain user, and signing in again keeps an admin's role", async () => {
    const { borrower, admin } = await scenario();
    expect((await borrower.as.query(api.users.me)).role).toBe("user");
    await admin.as.mutation(api.users.store, {});
    expect((await admin.as.query(api.users.me)).role).toBe("admin");
  });

  it("cannot edit or remove someone else's listing", async () => {
    const { other, toolId } = await scenario();
    await expect(
      other.as.mutation(api.tools.update, { toolId, ...drill }),
    ).rejects.toThrow("your own");
    await expect(
      other.as.mutation(api.tools.remove, { toolId }),
    ).rejects.toThrow("your own");
  });

  it("cannot decide or close a loan on someone else's tool", async () => {
    const { owner, borrower, other, loanId } = await scenario();
    for (const intruder of [borrower, other]) {
      await expect(
        intruder.as.mutation(api.loans.decide, { loanId, approve: true }),
      ).rejects.toThrow("not found");
    }
    await owner.as.mutation(api.loans.decide, { loanId, approve: true });
    await expect(
      borrower.as.mutation(api.loans.markReturned, { loanId }),
    ).rejects.toThrow("not found");
  });

  it("sees only loans they are part of, without email addresses", async () => {
    const { owner, borrower, other } = await scenario();
    expect(await borrower.as.query(api.loans.myRequests)).toHaveLength(1);
    expect(await owner.as.query(api.loans.incoming)).toHaveLength(1);
    expect(await other.as.query(api.loans.myRequests)).toHaveLength(0);
    expect(await other.as.query(api.loans.incoming)).toHaveLength(0);
    const seen = JSON.stringify(await owner.as.query(api.loans.incoming));
    expect(seen).not.toContain("@example.com");
  });

  it("cannot use admin functions", async () => {
    const { other } = await scenario();
    await expect(other.as.query(api.loans.all)).rejects.toThrow("Admins only");
    await expect(other.as.query(api.users.list)).rejects.toThrow("Admins only");
    await expect(
      other.as.mutation(api.users.setTrustedLender, {
        userId: other.id,
        trusted: true,
      }),
    ).rejects.toThrow("Admins only");
  });
});

describe("admin", () => {
  it("can view all loans and mark a Trusted Lender", async () => {
    const { owner, admin } = await scenario();
    expect(await admin.as.query(api.loans.all)).toHaveLength(1);
    await admin.as.mutation(api.users.setTrustedLender, {
      userId: owner.id,
      trusted: true,
    });
    expect((await owner.as.query(api.users.me)).isTrustedLender).toBe(true);
  });

  it("can remove any listing, which declines its pending requests", async () => {
    const { borrower, admin, toolId } = await scenario();
    await admin.as.mutation(api.tools.remove, { toolId });
    expect(await borrower.as.query(api.tools.list, { today })).toHaveLength(0);
    const [loan] = await borrower.as.query(api.loans.myRequests);
    expect(loan?.status).toBe("declined");
  });

  it("cannot edit or approve on an owner's behalf", async () => {
    const { admin, toolId, loanId } = await scenario();
    await expect(
      admin.as.mutation(api.tools.update, { toolId, ...drill }),
    ).rejects.toThrow("your own");
    await expect(
      admin.as.mutation(api.loans.decide, { loanId, approve: true }),
    ).rejects.toThrow("not found");
  });
});
