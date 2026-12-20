"use client";

import { useEffect, useState } from "react";
import mermaid from "mermaid";

mermaid.initialize({
  startOnLoad: false,
  theme: "base",
  themeVariables: {
    primaryColor: "#e5e5e0",
    primaryTextColor: "#1a1a1a",
    primaryBorderColor: "#6b6b6b",
    lineColor: "#6b6b6b",
    secondaryColor: "#fafaf8",
    tertiaryColor: "#fafaf8",
    background: "#fafaf8",
    mainBkg: "#e5e5e0",
    nodeBorder: "#6b6b6b",
    fontFamily: "var(--font-geist-sans)",
    fontSize: "14px",
  },
});

let diagramCounter = 0;

/** Renders a Mermaid state diagram, centred and scrollable when it's wider than its box. */
export default function AutomatonDiagram({ chart }: { chart: string }) {
  const [svg, setSvg] = useState("");

  useEffect(() => {
    let cancelled = false;
    const id = `automaton-${diagramCounter++}`;
    mermaid
      .render(id, chart)
      .then(({ svg }) => {
        if (!cancelled) setSvg(svg);
      })
      .catch(() => {
        if (!cancelled) setSvg("");
      });
    return () => {
      cancelled = true;
    };
  }, [chart]);

  return (
    <div className="w-full overflow-x-auto">
      <div
        data-testid="automaton"
        className="flex min-w-fit justify-center py-4"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}
