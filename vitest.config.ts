import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Convex functions run in a V8 isolate, which edge-runtime approximates.
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test"] } },
  },
});
