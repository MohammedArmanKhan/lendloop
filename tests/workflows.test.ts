/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";

const files = import.meta.glob<string>("../n8n/*.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("exported n8n workflows", () => {
  it("include the two automations and the error handler", () => {
    expect(Object.keys(files)).toHaveLength(3);
  });

  it.each(Object.entries(files))("%s contains no secrets", (_, text) => {
    expect(text).not.toMatch(/hmacSecret|password|apiKey|authorization/i);
    // Long random-looking tokens: hex secrets and Clerk or Stripe style keys.
    expect(text).not.toMatch(/[0-9a-f]{32,}|(sk|pk)_(test|live)_/i);

    const workflow = JSON.parse(text) as {
      nodes: { credentials?: Record<string, object> }[];
    };
    // Credentials are referenced by id and name only.
    for (const node of workflow.nodes) {
      for (const reference of Object.values(node.credentials ?? {})) {
        expect(Object.keys(reference).sort()).toEqual(["id", "name"]);
      }
    }
  });
});
