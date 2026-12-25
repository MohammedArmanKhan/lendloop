"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { ErrorText } from "./ErrorText";
import { Empty, Loading } from "./states";
import { useAction } from "./useAction";

export function Members() {
  const users = useQuery(api.users.list);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const { run, busy, error } = useAction();

  return (
    <>
      <ErrorText error={error} />
      {!users && <Loading label="Loading members…" />}
      {users?.length === 0 && <Empty>No members yet.</Empty>}
      <ul className="cards">
        {users?.map((user) => (
          <li key={user.id} className="row">
            <strong>{user.name}</strong>
            <span className="muted">{user.role}</span>
            <label className="check">
              <input
                type="checkbox"
                disabled={busy}
                checked={user.isTrustedLender}
                onChange={(e) => {
                  const trusted = e.target.checked;
                  void run(() => setTrusted({ userId: user.id, trusted }));
                }}
              />
              Trusted Lender
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}
