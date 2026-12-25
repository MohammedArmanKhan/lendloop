import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { toDay } from "./lib/dates";
import {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  verify,
  type Purpose,
} from "./lib/hmac";

/** Returns the raw body only if the request carries a fresh, valid signature. */
async function signedBody(
  request: Request,
  purpose: Purpose,
): Promise<string | null> {
  const secret = process.env.N8N_WEBHOOK_SECRET;
  if (!secret) return null;
  const body = await request.text();
  const ok = await verify({
    secret,
    timestamp: request.headers.get(TIMESTAMP_HEADER),
    signature: request.headers.get(SIGNATURE_HEADER),
    purpose,
    body,
    nowMs: Date.now(),
  });
  return ok ? body : null;
}

const unauthorized = () => new Response("Unauthorized", { status: 401 });

const http = httpRouter();

// POST, so that the request has a body to sign like every other message.
http.route({
  path: "/automation/overdue",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if ((await signedBody(request, "overdue")) === null) return unauthorized();
    const loans = await ctx.runQuery(internal.automation.overdue, {
      today: toDay(Date.now()),
    });
    return Response.json({ loans });
  }),
});

http.route({
  path: "/automation/reminders",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await signedBody(request, "reminders");
    if (body === null) return unauthorized();

    let data: { idempotencyKey?: unknown; status?: unknown; error?: unknown };
    try {
      data = JSON.parse(body);
    } catch {
      return new Response("Bad request", { status: 400 });
    }
    const { idempotencyKey, status, error } = data ?? {};
    if (
      typeof idempotencyKey !== "string" ||
      (status !== "sent" && status !== "failed")
    ) {
      return new Response("Bad request", { status: 400 });
    }
    const result = await ctx.runMutation(internal.automation.recordReminder, {
      idempotencyKey,
      status,
      error: typeof error === "string" ? error.slice(0, 200) : undefined,
    });
    return Response.json(
      { result },
      { status: result === "rejected" ? 422 : 200 },
    );
  }),
});

export default http;
