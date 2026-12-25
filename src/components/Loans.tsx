"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { localToday } from "@/lib/client";
import { activityText, statusLabels } from "@/lib/labels";
import { ErrorText } from "./ErrorText";
import { Empty, Loading } from "./states";
import { useAction } from "./useAction";

type Loan = FunctionReturnType<typeof api.loans.myRequests>[number];

export function MyRequests() {
  const loans = useQuery(api.loans.myRequests);
  return <LoanList loans={loans} empty="You have not asked to borrow anything yet. Find a tool under All tools." />;
}

export function IncomingRequests() {
  const loans = useQuery(api.loans.incoming);
  return (
    <LoanList loans={loans} empty="No one has asked for your tools yet." asOwner />
  );
}

export function AllLoans() {
  const loans = useQuery(api.loans.all);
  return <LoanList loans={loans} empty="No loans yet." />;
}

function LoanList(props: {
  loans: Loan[] | undefined;
  empty: string;
  asOwner?: boolean;
}) {
  const decide = useMutation(api.loans.decide);
  const markReturned = useMutation(api.loans.markReturned);
  const { run, busy, error } = useAction();
  const today = localToday();
  // Kept in state so that rendering stays pure; refreshed once a minute.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  if (!props.loans) return <Loading label="Loading loans…" />;
  if (props.loans.length === 0) return <Empty>{props.empty}</Empty>;
  return (
    <>
      <ErrorText error={error} />
      <ul className="cards">
        {props.loans.map((loan) => (
          <li key={loan.id}>
            <div className="card-title">
              <strong>{loan.toolName}</strong>
              <span className="muted">
              {statusLabels[loan.status]}
              {loan.status === "approved" && loan.endDate < today && (
                <span className="error"> · Overdue</span>
              )}
              </span>
            </div>
            <div className="muted">
              {loan.startDate} to {loan.endDate} · {loan.borrowerName} borrows
              from {loan.ownerName}
            </div>
            {loan.activity.map((event) => (
              <div key={event.id} className="muted">
                <small>{activityText(event, now)}</small>
              </div>
            ))}
            {props.asOwner && loan.status === "pending" && (
              <div className="actions">
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    run(() => decide({ loanId: loan.id, approve: true }))
                  }
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() =>
                    run(() => decide({ loanId: loan.id, approve: false }))
                  }
                >
                  Decline
                </button>
              </div>
            )}
            {props.asOwner && loan.status === "approved" && (
              <div className="actions">
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => run(() => markReturned({ loanId: loan.id }))}
                >
                  Mark as returned
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
