"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import type { Category, Condition } from "../../convex/validators";
import { categoryLabels, conditionLabels } from "@/lib/labels";
import { ErrorText } from "./ErrorText";
import { Empty, ListBoundary, Loading } from "./states";
import { useAction } from "./useAction";

type Tool = FunctionReturnType<typeof api.tools.mine>[number];

export function MyListings() {
  const create = useMutation(api.tools.create);

  return (
    <section>
      <h2>List a tool</h2>
      <ToolForm submitLabel="List tool" onSubmit={(values) => create(values)} />
      <h2>Listed tools</h2>
      <ListBoundary what="your listings">
        <ListingCards />
      </ListBoundary>
    </section>
  );
}

function ListingCards() {
  const tools = useQuery(api.tools.mine);
  const update = useMutation(api.tools.update);
  const remove = useMutation(api.tools.remove);
  const { run, busy, error } = useAction();
  const [editing, setEditing] = useState<Tool["id"] | null>(null);

  return (
    <>
      <ErrorText error={error} />
      {!tools && <Loading label="Loading your listings…" />}
      {tools?.length === 0 && (
        <Empty>You have no listings yet. Use the form above to add one.</Empty>
      )}
      <ul className="cards">
        {tools?.map((tool) =>
          editing === tool.id ? (
            <li key={tool.id}>
              <ToolForm
                initial={tool}
                submitLabel="Save"
                onSubmit={async (values) => {
                  await update({ toolId: tool.id, ...values });
                  setEditing(null);
                }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
            </li>
          ) : (
            <li key={tool.id}>
              <strong>{tool.name}</strong>
              <div className="muted">
                {categoryLabels[tool.category]} ·{" "}
                {conditionLabels[tool.condition]}
              </div>
              <p>{tool.description}</p>
              <div className="actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditing(tool.id)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busy}
                  onClick={() => run(() => remove({ toolId: tool.id }))}
                >
                  Remove
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
    </>
  );
}

type Values = Omit<Tool, "id">;

const blank: Values = {
  name: "",
  category: "power_tools",
  condition: "good",
  description: "",
};

function ToolForm(props: {
  initial?: Values;
  submitLabel: string;
  onSubmit: (values: Values) => Promise<unknown>;
}) {
  const [values, setValues] = useState<Values>(() => {
    const { name, category, condition, description } = props.initial ?? blank;
    return { name, category, condition, description };
  });
  const { run, busy, error } = useAction();
  const set = (patch: Partial<Values>) => setValues({ ...values, ...patch });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const ok = await run(() => props.onSubmit(values));
    if (ok && !props.initial) setValues(blank);
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>
        Name
        <input
          required
          maxLength={80}
          value={values.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </label>
      <label>
        Category
        <select
          value={values.category}
          onChange={(e) => set({ category: e.target.value as Category })}
        >
          {Object.entries(categoryLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Condition
        <select
          value={values.condition}
          onChange={(e) => set({ condition: e.target.value as Condition })}
        >
          {Object.entries(conditionLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Short description
        <textarea
          required
          maxLength={500}
          value={values.description}
          onChange={(e) => set({ description: e.target.value })}
        />
      </label>
      <ErrorText error={error} />
      <button type="submit" className="btn" disabled={busy}>
        {props.submitLabel}
      </button>
    </form>
  );
}
