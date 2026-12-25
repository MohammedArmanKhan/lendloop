"use client";

import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { BrowseTools } from "@/components/BrowseTools";
import { ListBoundary } from "@/components/states";

export default function AllToolsPage() {
  const me = useQuery(api.users.me);
  return (
    <>
      <h1>All tools</h1>
      <ListBoundary what="the tools">
        <BrowseTools isAdmin={me?.role === "admin"} />
      </ListBoundary>
    </>
  );
}
