import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";

export default function BoardLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
