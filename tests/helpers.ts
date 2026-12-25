/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob([
  "../convex/**/*.{ts,js}",
  "!../convex/**/*.d.ts",
]);

export const newBackend = () => convexTest(schema, modules);
export type Backend = ReturnType<typeof newBackend>;

/** Signs someone in the way the app does: a verified identity, then `store`. */
export async function signIn(t: Backend, name: string, admin = false) {
  const as = t.withIdentity({
    tokenIdentifier: `test|${name}`,
    name,
    email: `${name.toLowerCase()}@example.com`,
  });
  const id = await as.mutation(api.users.store, {});
  if (admin) {
    await t.mutation(internal.users.setRole, { userId: id, role: "admin" });
  }
  return { as, id };
}

export const drill = {
  name: "Cordless drill",
  category: "power_tools",
  condition: "good",
  description: "18V with two batteries.",
} as const;
