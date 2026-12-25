"use client";

import { MyRequests } from "@/components/Loans";
import { ListBoundary } from "@/components/states";

export default function RequestsPage() {
  return (
    <>
      <h1>My requests</h1>
      <ListBoundary what="your requests">
        <MyRequests />
      </ListBoundary>
    </>
  );
}
