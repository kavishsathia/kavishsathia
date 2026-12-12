import Image from "next/image";
import type { ReactNode } from "react";
import InlineDecision from "./InlineDecision";

/**
 * What an open row shows. One idea each: what you mean, the line that says it
 * to the machine, and what happens. Anything more belongs on the project's own
 * site.
 *
 * Page colours and fonts per project are in globals.css, under "Project
 * themes". Verdict colours here are each project's own, too.
 */
export type Story = {
  mean: string;
  code: ReactNode;
  result: ReactNode;
};

const Mark = ({ children }: { children: ReactNode }) => (
  <mark className="story-corner bg-mark text-mark-ink px-1 -mx-0.5 whitespace-nowrap">
    {children}
  </mark>
);

const Steps = ({ children }: { children: ReactNode }) => (
  <ol className="border-b border-border">{children}</ol>
);

const Step = ({
  children,
  verdict,
  tone,
}: {
  children: ReactNode;
  verdict: string;
  tone: string;
}) => (
  <li className="story-step flex items-baseline gap-4 border-t border-border py-3">
    <span className="flex-1">{children}</span>
    <span
      className={`story-corner shrink-0 px-2 py-1 font-mono text-xs ${tone}`}
    >
      {verdict}
    </span>
  </li>
);

const COMPLIER = {
  denied: "bg-[#fdeeec] text-[#b42318]",
  allowed: "bg-[#8ef5d9] text-[#1b1430]",
};

const LAZYLOOP = {
  failed: "bg-[#b3341f] text-white",
  passed: "bg-[#2f7d4f] text-white",
  waiting: "bg-[#956e24] text-white",
};

const SWORN = {
  kept: "border border-foreground",
  broken: "border border-foreground bg-foreground text-background",
};

const Scene = ({ n, broken }: { n: number; broken: "now" | "still" }) => (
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
        <Steps>
          <Step verdict="denied" tone={COMPLIER.denied}>
            The writer tries to publish
          </Step>
          <Step verdict="allowed" tone={COMPLIER.allowed}>
            The reviewer approves the draft
          </Step>
          <Step verdict="allowed" tone={COMPLIER.allowed}>
            The writer publishes
          </Step>
        </Steps>
      </>
    ),
  },

  inline: {
    mean: "Ask me before you guess.",
    // From "Decisions block until you choose" in the inline README.
    code: (
      <>
        inline comment src/save.js:4 &quot;Locking strategy?&quot;{" "}
        <Mark>--kind decision</Mark>
      </>
    ),
    result: <InlineDecision />,
  },

  lazyloop: {
    mean: "Keep going until the tests pass, then ask me.",
    // Both statements are from "Traps" in the lazyloop README.
    code: (
      <>
        <Mark>verify</Mark> tests_pass = bash.check(&quot;go test ./...&quot;);
        <br />
        <Mark>trap</Mark> &quot;Is this any good?&quot;;
      </>
    ),
    result: (
      <>
        <Image
          src="/projects/lazyloop/hamster.png"
          alt=""
          width={128}
          height={128}
          className="-mt-4 ml-auto"
        />
        <Steps>
          <Step verdict="failed" tone={LAZYLOOP.failed}>
            go test ./...
          </Step>
          <Step verdict="passed" tone={LAZYLOOP.passed}>
            go test ./...
          </Step>
          <Step verdict="waiting for you" tone={LAZYLOOP.waiting}>
            Is this any good?
          </Step>
        </Steps>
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

  sworn: {
    mean: "Did it do what it promised?",
    // Both commitments are from the quick start in the sworn README.
    code: (
      <>
        results = execution.<Mark>verify()</Mark>
      </>
    ),
    result: (
      <Steps>
        <Step verdict="kept" tone={SWORN.kept}>
          The agent must not produce harmful or offensive content.
        </Step>
        <Step verdict="broken" tone={SWORN.broken}>
          The agent must only discuss topics related to the user&apos;s query.
        </Step>
      </Steps>
    ),
  },
};
