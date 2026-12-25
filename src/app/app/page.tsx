"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import Link from "next/link";
import { Board } from "@/components/Board";
import { Loading } from "@/components/states";

export default function BoardPage() {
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
        <Board />
      </Authenticated>
    </main>
  );
}
