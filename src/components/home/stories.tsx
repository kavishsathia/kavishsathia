import Image from "next/image";
import type { ReactNode } from "react";

/**
 * What an open row shows. One idea each: what you mean, the one line that says
 * it to the machine, and what happens. Anything more belongs on the project's
 * own site.
 */
export type Story = {
  mean: string;
  code: ReactNode;
  result: ReactNode;
};

const Mark = ({ children }: { children: ReactNode }) => (
  <mark className="bg-mark text-mark-ink px-1 -mx-0.5">{children}</mark>
);

/* Verdict colours are complier's own mint, and red on its red wash. */
const Step = ({
  who,
  what,
  verdict,
  ok,
}: {
  who: string;
  what: string;
  verdict: string;
  ok: boolean;
}) => (
  <li className="story-step flex items-baseline gap-4 border-t border-border py-3">
    <span className="flex-1">
      The {who} {what}
    </span>
    <span
      className={`font-mono text-xs px-2 py-1 ${
        ok ? "bg-[#8ef5d9] text-[#1b1430]" : "bg-[#fdeeec] text-[#b42318]"
      }`}
    >
      {verdict}
    </span>
  </li>
);

const Scene = ({ n, broken }: { n: number; broken?: "now" | "still" }) => (
  <li className="story-step">
    <div
      className={`aspect-video flex items-center justify-center border ${
        broken === "now"
          ? "bg-mark text-mark-ink border-mark"
          : "border-border"
      }`}
    >
      <BrokenBook />
    </div>
    <p className="mt-2 font-mono text-xs text-muted">
      scene {n}
      <br />
      <span className="text-foreground">
        {broken === "now" ? "it breaks" : "still broken"}
      </span>
    </p>
  </li>
);

/** An open book with a torn page: two covers that no longer meet. */
const BrokenBook = () => (
  <svg
    viewBox="0 0 48 32"
    className="w-1/3"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinejoin="round"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M21 8 17 13 21 18 17 23 20 28C14 25 8 25 3 27V7c6-2 12-2 18 1Z" />
    <path d="M29 5 25 10 29 15 25 20 28 25c6-3 12-3 17-1V4c-5-2-11-2-16 1Z" />
  </svg>
);

export const stories: Record<string, Story> = {
  complier: {
    mean: "Publish only after a review.",
    // From examples/two-agents/review-gate.csp in the complier repo.
    code: (
      <>
        <Mark>Deny</Mark>(writer, publish, InReview)
      </>
    ),
    result: (
      <>
        {/* Controllable Chaos, complier's mascot, standing on the first line. */}
        <Image
          src="/projects/complier/mascot.png"
          alt=""
          width={88}
          height={84}
          className="ml-auto mr-4 h-auto w-22"
        />
        <ol className="border-b border-border">
          <Step who="writer" what="tries to publish" verdict="denied" ok={false} />
          <Step who="reviewer" what="approves the draft" verdict="allowed" ok />
          <Step who="writer" what="publishes" verdict="allowed" ok />
        </ol>
      </>
    ),
  },
  throughline: {
    mean: "The book breaks, and stays broken.",
    // From examples/study.thru in the throughline repo.
    code: (
      <>
        The <Mark>#book -&gt; broken</Mark> skids off the desk.
      </>
    ),
    result: (
      <ol className="grid grid-cols-3 gap-3">
        <Scene n={1} broken="now" />
        <Scene n={2} broken="still" />
        <Scene n={3} broken="still" />
      </ol>
    ),
  },
};
