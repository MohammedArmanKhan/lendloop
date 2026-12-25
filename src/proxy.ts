import { clerkMiddleware } from "@clerk/nextjs/server";

// Attaches the Clerk session to requests. Access rules are enforced inside the
// Convex functions, so no route here is relied on to protect data.
export default clerkMiddleware();

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/:path*",
  ],
};
