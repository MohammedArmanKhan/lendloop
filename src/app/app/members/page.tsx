"use client";

import { AdminOnly } from "@/components/AppShell";
import { Members } from "@/components/Members";
import { ListBoundary } from "@/components/states";

export default function MembersPage() {
  return (
    <>
      <h1>Members</h1>
      <AdminOnly>
        <ListBoundary what="the members">
          <Members />
        </ListBoundary>
      </AdminOnly>
    </>
  );
}
