"use client";

import { useMutation, useQuery } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Category } from "../../convex/validators";
import { localToday } from "@/lib/client";
import { categoryLabels, conditionLabels } from "@/lib/labels";
import { Badge } from "./Badge";
import { ErrorText } from "./ErrorText";
import { Empty, Loading } from "./states";
import { useAction } from "./useAction";

export function BrowseTools({ isAdmin }: { isAdmin: boolean }) {
  const [category, setCategory] = useState<Category | "">("");
  const tools = useQuery(api.tools.list, {
    today: localToday(),
    category: category || undefined,
  });
  const remove = useMutation(api.tools.remove);
  const { run, busy, error } = useAction();

  return (
    <section>
      <label>
        Category
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as Category | "")}
        >
          <option value="">All categories</option>
          {Object.entries(categoryLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <ErrorText error={error} />
      {!tools && <Loading label="Loading tools…" />}
      {tools?.length === 0 && (
        <Empty>
          {category
            ? `No ${categoryLabels[category].toLowerCase()} listed yet.`
            : "No tools listed yet. Be the first to list one."}
        </Empty>
      )}
      <ul className="cards">
        {tools?.map((tool) => (
          <li key={tool.id}>
            <div className="card-title">
              <strong>{tool.name}</strong>
              <Badge tone={tool.isAvailable ? "success" : "warning"}>
                {tool.isAvailable ? "Available" : "On loan"}
              </Badge>
            </div>
            <div className="muted">
              {categoryLabels[tool.category]} ·{" "}
              {conditionLabels[tool.condition]} ·{" "}
              {tool.isMine ? "Yours" : tool.ownerName}
              {tool.ownerIsTrusted && " · Trusted Lender"}
            </div>
            <p>{tool.description}</p>
            {!tool.isMine && <RequestForm toolId={tool.id} />}
            {isAdmin && !tool.isMine && (
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => run(() => remove({ toolId: tool.id }))}
              >
                Remove listing (admin)
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// A tool that is out today can still be booked for later days.
function RequestForm({ toolId }: { toolId: Id<"tools"> }) {
  const request = useMutation(api.loans.request);
  const { run, busy, error } = useAction();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSent(false);
    const ok = await run(() =>
      request({ toolId, startDate: start, endDate: end }),
    );
    if (ok) {
      setSent(true);
      setStart("");
      setEnd("");
    }
  }

  return (
    <details>
      <summary>Ask to borrow</summary>
      <form className="date-row" onSubmit={submit}>
        <label>
          From
          <input
            type="date"
            required
            min={localToday()}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            required
            min={start || localToday()}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <button type="submit" className="btn" disabled={busy}>
          Send request
        </button>
      </form>
      <ErrorText error={error} />
      {sent && <p role="status">Request sent.</p>}
    </details>
  );
}
