"use client";

import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { errorMessage } from "@/lib/client";
import { BrowseTools } from "./BrowseTools";
import { ErrorText } from "./ErrorText";
import { AllLoans, IncomingRequests, MyRequests } from "./Loans";
import { Members } from "./Members";
import { MyListings } from "./MyListings";
import { ListBoundary, Loading } from "./states";

const views = {
  browse: "All tools",
  listings: "My listings",
  requests: "My requests",
  incoming: "Incoming requests",
  loans: "All loans",
  members: "Members",
} as const;

type View = keyof typeof views;
const adminViews: View[] = ["loans", "members"];

export function Board() {
  const store = useMutation(api.users.store);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Every other function needs the user record, so create it first.
  useEffect(() => {
    store()
      .then(() => setReady(true))
      .catch((caught) => setError(errorMessage(caught)));
  }, [store]);

  if (error) return <ErrorText error={error} />;
  return ready ? <Views /> : <Loading label="Setting up your account…" />;
}

function Views() {
  const me = useQuery(api.users.me);
  const [view, setView] = useState<View>("browse");
  if (!me) return <Loading label="Loading…" />;

  const isAdmin = me.role === "admin";
  // Hiding admin tabs is cosmetic. The queries behind them check the role.
  const tabs = (Object.keys(views) as View[]).filter(
    (key) => isAdmin || !adminViews.includes(key),
  );
  const current = tabs.includes(view) ? view : "browse";

  return (
    <>
      <nav aria-label="Views" className="row">
        {tabs.map((key) => (
          <button
            key={key}
            type="button"
            className="btn btn-secondary"
            aria-current={current === key ? "page" : undefined}
            onClick={() => setView(key)}
          >
            {views[key]}
          </button>
        ))}
      </nav>
      <ListBoundary key={current} what={views[current].toLowerCase()}>
        {current === "browse" && <BrowseTools isAdmin={isAdmin} />}
        {current === "listings" && <MyListings />}
        {current === "requests" && <MyRequests />}
        {current === "incoming" && <IncomingRequests />}
        {current === "loans" && <AllLoans />}
        {current === "members" && <Members />}
      </ListBoundary>
    </>
  );
}
