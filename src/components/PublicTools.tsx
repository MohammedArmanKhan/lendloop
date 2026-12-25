"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { localToday } from "@/lib/client";
import { categoryLabels } from "@/lib/labels";
import { Empty, ListBoundary, Loading } from "./states";

export function PublicTools() {
  return (
    <ListBoundary what="the tool list">
      <ToolCards />
    </ListBoundary>
  );
}

function ToolCards() {
  const tools = useQuery(api.tools.listPublic, { today: localToday() });

  if (!tools) return <Loading label="Loading tools…" />;
  if (tools.length === 0) {
    return <Empty>No tools are available right now. Check back soon.</Empty>;
  }
  return (
    <ul className="cards">
      {tools.map((tool) => (
        <li key={tool.id}>
          <strong>{tool.name}</strong>
          <div className="muted">{categoryLabels[tool.category]}</div>
        </li>
      ))}
    </ul>
  );
}
