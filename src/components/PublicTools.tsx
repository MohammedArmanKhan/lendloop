"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { localToday } from "@/lib/client";
import { categoryLabels } from "@/lib/labels";

export function PublicTools() {
  const tools = useQuery(api.tools.listPublic, { today: localToday() });

  if (!tools) return <p className="muted">Loading tools…</p>;
  if (tools.length === 0) return <p className="muted">No tools listed yet.</p>;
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
