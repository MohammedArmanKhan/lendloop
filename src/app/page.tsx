import { Show, SignInButton } from "@clerk/nextjs";
import Link from "next/link";
import { PublicTools } from "@/components/PublicTools";

export default function HomePage() {
  return (
    <main id="content">
      <h1>LendLoop</h1>
      <p className="tagline">Borrow what you need. Lend what you don&apos;t.</p>
      <Show when="signed-out">
        <SignInButton mode="modal" forceRedirectUrl="/app">
          <button type="button" className="btn">
            Sign in to lend or borrow
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <Link href="/app" className="btn">
          Go to your board
        </Link>
      </Show>
      <h2>Available tools</h2>
      <PublicTools />
    </main>
  );
}
