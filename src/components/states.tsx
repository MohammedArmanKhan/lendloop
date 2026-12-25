"use client";

import { Component, useEffect, useState, type ReactNode } from "react";

/** After this long, say that something may be wrong instead of just waiting. */
const SLOW_MS = 8000;

export function Loading({ label }: { label: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="state" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>
        {label}
        {slow && " This is taking longer than usual. Check your connection."}
      </span>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="state state-empty">{children}</div>;
}

/**
 * Convex queries throw while rendering when the server refuses or fails. This
 * keeps that failure inside one list and offers another try.
 */
export class ListBoundary extends Component<
  { what: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="state state-error" role="alert">
        <span>Could not load {this.props.what}.</span>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => this.setState({ failed: false })}
        >
          Try again
        </button>
      </div>
    );
  }
}
