"use client";

import { AdminOnly } from "@/components/AppShell";
import { AllLoans } from "@/components/Loans";
import { ListBoundary } from "@/components/states";

export default function LoansPage() {
  return (
    <>
      <h1>All loans</h1>
      <AdminOnly>
        <ListBoundary what="the loans">
          <AllLoans />
        </ListBoundary>
      </AdminOnly>
    </>
  );
}
