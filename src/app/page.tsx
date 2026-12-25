import { Show, SignInButton } from "@clerk/nextjs";
import Link from "next/link";
import { PublicTools } from "@/components/PublicTools";

export default function HomePage() {
  return (
    <main>
      <h1>LendLoop</h1>
      <p>Borrow what you need. Lend what you don&apos;t.</p>
      <Show when="signed-out">
        <SignInButton mode="modal" forceRedirectUrl="/app">
          <button type="button">Sign in to lend or borrow</button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <Link href="/app">Go to your board</Link>
      </Show>
      <h2>Available tools</h2>
      <PublicTools />
    </main>
  );
}
