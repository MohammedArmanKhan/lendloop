"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import {
  Authenticated,
  AuthLoading,
  Unauthenticated,
  useMutation,
  useQuery,
} from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import { errorMessage } from "@/lib/client";
import { Empty, ListBoundary, Loading } from "./states";

const links = [
  { href: "/app", label: "All tools" },
  { href: "/app/listings", label: "My listings" },
  { href: "/app/requests", label: "My requests" },
  { href: "/app/incoming", label: "Incoming requests" },
  { href: "/app/loans", label: "All loans", adminOnly: true },
  { href: "/app/members", label: "Members", adminOnly: true },
];

/** Header, navigation and sign-in gate shared by every board page. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <main id="content">
      <header>
        <Link href="/" className="brand">
          LendLoop
        </Link>
        <Authenticated>
          <UserButton />
        </Authenticated>
      </header>
      <AuthLoading>
        <Loading label="Checking your sign-in…" />
      </AuthLoading>
      <Unauthenticated>
        <p>Sign in to see the board.</p>
        <SignInButton mode="modal" forceRedirectUrl="/app">
          <button type="button" className="btn">
            Sign in
          </button>
        </SignInButton>
      </Unauthenticated>
      <Authenticated>
        <Account>{children}</Account>
      </Authenticated>
    </main>
  );
}

/** Every other function needs the user record, so create it first. */
function Account({ children }: { children: ReactNode }) {
  const store = useMutation(api.users.store);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setUp = useCallback(() => {
    store()
      .then(() => setReady(true))
      .catch((caught) => setError(errorMessage(caught)));
  }, [store]);
  useEffect(setUp, [setUp]);

  if (error) {
    return (
      <div className="state state-error" role="alert">
        <span>{error}</span>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setError(null);
            setUp();
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (!ready) return <Loading label="Setting up your account…" />;
  return (
    <ListBoundary what="your account">
      <Navigation />
      {children}
    </ListBoundary>
  );
}

function Navigation() {
  const me = useQuery(api.users.me);
  const pathname = usePathname();
  // Hiding admin links is cosmetic. The queries behind them check the role.
  const visible = links.filter((l) => !l.adminOnly || me?.role === "admin");

  return (
    <nav aria-label="Board" className="nav">
      <ul>
        {visible.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={pathname === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Keeps admin queries from running, and erroring, for everyone else. */
export function AdminOnly({ children }: { children: ReactNode }) {
  const me = useQuery(api.users.me);
  if (!me) return <Loading label="Loading…" />;
  if (me.role !== "admin") return <Empty>This page is for admins.</Empty>;
  return children;
}
