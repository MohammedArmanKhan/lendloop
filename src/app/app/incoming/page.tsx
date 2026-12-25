"use client";

import { IncomingRequests } from "@/components/Loans";
import { ListBoundary } from "@/components/states";

export default function IncomingPage() {
  return (
    <>
      <h1>Incoming requests</h1>
      <ListBoundary what="incoming requests">
        <IncomingRequests />
      </ListBoundary>
    </>
  );
}
