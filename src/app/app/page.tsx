"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import Link from "next/link";
import { Board } from "@/components/Board";

export default function BoardPage() {
  return (
    <main>
      <header>
        <h1>
          <Link href="/">LendLoop</Link>
        </h1>
        <Authenticated>
          <UserButton />
        </Authenticated>
      </header>
      <AuthLoading>
        <p className="muted">Checking your sign-in…</p>
      </AuthLoading>
      <Unauthenticated>
        <p>Sign in to see the board.</p>
        <SignInButton mode="modal" forceRedirectUrl="/app">
          <button type="button">Sign in</button>
        </SignInButton>
      </Unauthenticated>
      <Authenticated>
        <Board />
      </Authenticated>
    </main>
  );
}
