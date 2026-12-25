/**
 * HMAC-SHA256 request signing shared by both directions of the n8n integration.
 * The signed text is "<timestamp>.<purpose>.<raw body>". `purpose` names the
 * endpoint, so a captured request cannot be replayed against a different one.
 * The n8n workflows build the same string.
 */
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const SIGNATURE_HEADER = "x-lendloop-signature";

/** Requests older (or newer) than this are rejected. */
export const MAX_SKEW_SECONDS = 300;

export type Purpose = "notify" | "overdue" | "reminders";

const encoder = new TextEncoder();

function hmacKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

const signedText = (timestamp: string, purpose: Purpose, body: string) =>
  encoder.encode(`${timestamp}.${purpose}.${body}`);

export async function sign(
  secret: string,
  timestamp: string,
  purpose: Purpose,
  body: string,
): Promise<string> {
  const mac = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(secret),
    signedText(timestamp, purpose, body),
  );
  return Array.from(new Uint8Array(mac), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export async function verify(args: {
  secret: string;
  timestamp: string | null;
  signature: string | null;
  purpose: Purpose;
  body: string;
  nowMs: number;
}): Promise<boolean> {
  const { secret, timestamp, signature, purpose, body, nowMs } = args;
  if (!timestamp || !/^\d+$/.test(timestamp)) return false;
  if (!signature || !/^[0-9a-f]{64}$/.test(signature)) return false;
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > MAX_SKEW_SECONDS) {
    return false;
  }
  const bytes = Uint8Array.from(signature.match(/../g)!, (h) => parseInt(h, 16));
  // subtle.verify compares in constant time.
  return crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret),
    bytes,
    signedText(timestamp, purpose, body),
  );
}
