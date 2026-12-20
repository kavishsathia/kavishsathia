import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { getTool } from "@/lib/tools";

/**
 * The frame every tool page shares: a header with the way back, the tool's
 * name and what it does, then the tool itself filling the rest of the
 * viewport. Tools put a <Toolbar> and a <ToolBody> inside it.
 */
export default function ToolShell({
  slug,
  related,
  children,
}: {
  slug: string;
  /** Another tool worth linking from the header. */
  related?: string;
  children: ReactNode;
}) {
  const tool = getTool(slug);
  const other = related ? getTool(related) : null;

  return (
    <div className="tool flex min-h-dvh flex-col bg-background font-display text-foreground lg:h-dvh">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-foreground px-5 py-3">
        <Link
          href="/#tools"
          className="inline-flex shrink-0 items-center gap-1.5 font-mono text-xs text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft size={14} strokeWidth={1.75} aria-hidden />
          Tools
        </Link>
        <span aria-hidden className="h-4 w-px shrink-0 bg-border" />
        <h1 className="shrink-0 text-lg font-semibold tracking-tight">{tool.title}</h1>
        <p className="order-last basis-full text-sm text-muted md:order-none md:min-w-0 md:flex-1 md:basis-auto md:truncate md:text-base">
          {tool.subtitle}
        </p>
        {other && (
          <Link
            href={`/tools/${other.slug}`}
            className="ml-auto inline-flex shrink-0 items-center gap-1.5 font-mono text-xs text-muted transition-colors hover:text-foreground"
          >
            {other.title}
            <ArrowRight size={14} strokeWidth={1.75} aria-hidden />
          </Link>
        )}
      </header>
      {children}
    </div>
  );
}
