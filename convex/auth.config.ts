import type { AuthConfig } from "convex/server";

export default {
  providers: [
    {
      // Set on the Convex deployment. Requires a Clerk JWT template named "convex".
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
