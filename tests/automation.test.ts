import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { MAX_ATTEMPTS } from "../convex/automation";
import { sign, type Purpose } from "../convex/lib/hmac";
import { type Backend, drill, newBackend, signIn } from "./helpers";

const secret = "test-only-secret";
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-10T12:00:00Z"));
  vi.stubEnv("N8N_WEBHOOK_URL", "http://n8n.test/webhook/lendloop-request");
  vi.stubEnv("N8N_WEBHOOK_SECRET", secret);
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset().mockResolvedValue(new Response("ok"));
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const drain = (t: Backend) => t.finishAllScheduledFunctions(vi.runAllTimers);
const events = (t: Backend) =>
  t.run((ctx) => ctx.db.query("automationEvents").collect());

async function requested() {
  const t = newBackend();
  const owner = await signIn(t, "Owner");
  const borrower = await signIn(t, "Borrower");
  const toolId = await owner.as.mutation(api.tools.create, drill);
  const loanId = await borrower.as.mutation(api.loans.request, {
    toolId,
    startDate: "2027-03-10",
    endDate: "2027-03-11",
  });
  return { t, owner, borrower, loanId };
}

describe("request notifications", () => {
  it("sends the owner a signed message with only the needed fields", async () => {
    const { t } = await requested();
    await drain(t);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0]![1]!;
    const body = init.body as string;
    expect(Object.keys(JSON.parse(body)).sort()).toEqual([
      "endDate",
      "event",
      "idempotencyKey",
      "recipientEmail",
      "recipientName",
      "startDate",
      "status",
      "toolName",
    ]);
    expect(JSON.parse(body).recipientName).toBe("Owner");
    const headers = init.headers as Record<string, string>;
    expect(headers["x-lendloop-signature"]).toBe(
      await sign(secret, headers["x-lendloop-timestamp"]!, "notify", body),
    );
    expect((await events(t))[0]?.status).toBe("sent");
  });

  it("retries, then records the failure", async () => {
    fetchMock.mockResolvedValue(new Response("down", { status: 503 }));
    const { t, borrower } = await requested();
    await drain(t);

    expect(fetchMock).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    const [event] = await events(t);
    expect(event).toMatchObject({ status: "failed", attempts: MAX_ATTEMPTS });
    const [loan] = await borrower.as.query(api.loans.myRequests);
    expect(loan?.activity[0]?.status).toBe("failed");
  });

  it("notifies the borrower of the decision", async () => {
    const { t, owner, loanId } = await requested();
    await owner.as.mutation(api.loans.decide, { loanId, approve: true });
    await drain(t);
    const sent = fetchMock.mock.calls.map((c) => JSON.parse(c[1]!.body as string));
    expect(sent.map((m) => [m.recipientName, m.status])).toContainEqual([
      "Borrower",
      "approved",
    ]);
  });
});

async function post(
  t: Backend,
  path: string,
  purpose: Purpose,
  data: unknown,
  signWith = secret,
) {
  const body = JSON.stringify(data);
  const timestamp = String(Math.floor(Date.now() / 1000));
  return t.fetch(path, {
    method: "POST",
    headers: {
      "x-lendloop-timestamp": timestamp,
      "x-lendloop-signature": await sign(signWith, timestamp, purpose, body),
    },
    body,
  });
}

async function overdueLoan() {
  const setup = await requested();
  const { t, owner, loanId } = setup;
  await owner.as.mutation(api.loans.decide, { loanId, approve: true });
  await drain(t);
  vi.setSystemTime(new Date("2027-03-14T09:00:00Z"));
  const list = async () => {
    const res = await post(t, "/automation/overdue", "overdue", {});
    return ((await res.json()) as { loans: { idempotencyKey: string }[] }).loans;
  };
  const writeBack = async (idempotencyKey: string, status = "sent") => {
    const res = await post(t, "/automation/reminders", "reminders", {
      idempotencyKey,
      status,
    });
    return ((await res.json()) as { result: string }).result;
  };
  const reminders = async () =>
    (await events(t)).filter((e) => e.kind === "overdue_reminder");
  return { ...setup, list, writeBack, reminders };
}

describe("overdue endpoints", () => {
  it("reject unsigned and wrongly signed requests", async () => {
    const { t } = await requested();
    for (const path of ["/automation/overdue", "/automation/reminders"]) {
      expect((await t.fetch(path, { method: "POST" })).status).toBe(401);
    }
    const forged = await post(t, "/automation/overdue", "overdue", {}, "guess");
    expect(forged.status).toBe(401);
  });

  it("creates one record however often the write-back is retried", async () => {
    const { list, writeBack, reminders } = await overdueLoan();
    const [loan] = await list();

    expect(await writeBack(loan!.idempotencyKey)).toBe("created");
    expect(await writeBack(loan!.idempotencyKey)).toBe("duplicate");
    expect(await writeBack(loan!.idempotencyKey, "failed")).toBe("duplicate");
    expect(await reminders()).toMatchObject([{ status: "sent", attempts: 1 }]);
    expect(await list()).toHaveLength(0);
  });

  it("keeps a failed reminder on the list until it is sent", async () => {
    const { list, writeBack, reminders } = await overdueLoan();
    const [loan] = await list();

    expect(await writeBack(loan!.idempotencyKey, "failed")).toBe("created");
    expect(await list()).toHaveLength(1);
    expect(await writeBack(loan!.idempotencyKey)).toBe("updated");
    expect(await reminders()).toHaveLength(1);
  });

  it("rejects a key that names no loan", async () => {
    const { writeBack, reminders } = await overdueLoan();
    expect(await writeBack("overdue:nonsense:2027-03-14")).toBe("rejected");
    expect(await reminders()).toHaveLength(0);
  });
});
