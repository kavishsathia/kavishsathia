"use client";

import { useState } from "react";

const OPTIONS = ["optimistic", "pessimistic"];

/** An inline decision, as it sits in the editor. The visitor gets to pick. */
export default function InlineDecision() {
  const [choice, setChoice] = useState<string | null>(null);

  return (
    <div className="border border-border">
      <p className="border-b border-border px-4 py-2 font-mono text-xs text-muted">
        src/save.js, line 4
      </p>
      <div className="p-4">
        <p className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={`size-2.5 rounded-full ${choice ? "bg-[#3fb950]" : "bg-[#f2555a]"}`}
          />
          Locking strategy?
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={choice === option}
              onClick={() => setChoice(choice === option ? null : option)}
              className="cursor-pointer border border-muted px-3 py-1.5 font-mono text-sm hover:bg-foreground hover:text-background aria-pressed:bg-foreground aria-pressed:text-background"
            >
              {option}
            </button>
          ))}
        </div>
        <p aria-live="polite" className="mt-4 text-sm text-muted">
          {choice
            ? `The agent carries on with ${choice}.`
            : "The agent is waiting. Pick one."}
        </p>
      </div>
    </div>
  );
}
