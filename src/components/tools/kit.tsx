"use client";

import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Check, CircleAlert, CircleCheck, CircleX, Link2, LoaderCircle, type LucideIcon } from "lucide-react";

/** Pieces shared by the tool pages, in the homepage's palette and type. */

const iconProps = { size: 14, strokeWidth: 1.75, "aria-hidden": true } as const;

/** The strip under the header: how to use the tool on the left, its actions on the right. */
export function Toolbar({ hint, children }: { hint: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-b border-border px-5 py-2">
      <p className="min-w-0 flex-1 basis-72 text-sm text-muted">{hint}</p>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** The workspace below the toolbar: a main pane and a side pane on desktop, stacked on mobile. */
export function ToolBody({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">{children}</div>;
}

export function MainPane({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-y-auto ${className}`}>{children}</section>
  );
}

export function SidePane({ children }: { children: ReactNode }) {
  return (
    <aside className="flex shrink-0 flex-col border-t border-border lg:min-h-0 lg:w-[28rem] lg:overflow-y-auto lg:border-t-0 lg:border-l xl:w-[32rem]">
      {children}
    </aside>
  );
}

/** A labelled block inside a pane. */
export function Section({
  title,
  aside,
  children,
  className = "",
  ...rest
}: {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  "data-testid"?: string;
}) {
  return (
    <div className={`border-b border-border px-5 py-4 ${className}`} {...rest}>
      <div className="flex min-h-5 items-center justify-between gap-4">
        <h2 className="font-mono text-xs uppercase tracking-wider text-muted">{title}</h2>
        {aside}
      </div>
      <div className="mt-3">{children}</div>
    </div>
  );
}

export const labelClass = "block font-mono text-xs uppercase tracking-wider text-muted";
export const fieldClass =
  "w-full border border-border bg-white/60 px-3 py-2 font-mono text-sm leading-relaxed outline-none transition-colors placeholder:text-muted/60 focus:border-foreground";
export const smallFieldClass =
  "w-full border border-border bg-white/60 px-2 py-1 font-mono text-sm outline-none transition-colors placeholder:text-muted/60 focus:border-foreground";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: LucideIcon;
  pending?: boolean;
  "data-testid"?: string;
};

/** The one action that runs the tool. */
export function PrimaryButton({
  icon: Icon,
  pending,
  shortcut,
  children,
  className = "",
  ...rest
}: ButtonProps & { shortcut?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex h-8 items-center gap-2 bg-foreground px-3 font-mono text-xs text-background transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {pending ? <LoaderCircle {...iconProps} className="animate-spin" /> : Icon && <Icon {...iconProps} />}
      {children}
      {shortcut && <kbd className="hidden font-mono text-[11px] opacity-60 sm:inline">⌘ Enter</kbd>}
    </button>
  );
}

export function SecondaryButton({ icon: Icon, pending, children, className = "", ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex h-8 items-center gap-2 border border-border px-3 font-mono text-xs transition-colors hover:border-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border ${className}`}
    >
      {pending ? <LoaderCircle {...iconProps} className="animate-spin" /> : Icon && <Icon {...iconProps} />}
      {children}
    </button>
  );
}

/** Small text actions: share, add, options. */
export function TextButton({ icon: Icon, children, className = "", ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center gap-1.5 font-mono text-xs text-muted transition-colors hover:text-foreground disabled:opacity-40 ${className}`}
    >
      {Icon && <Icon {...iconProps} />}
      {children}
    </button>
  );
}

/** An example, a mode, or an enabled event. */
export function Chip({
  active = false,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; "data-testid"?: string }) {
  return (
    <button
      type="button"
      {...rest}
      className={`border px-2 py-1 font-mono text-xs transition-colors ${
        active ? "border-foreground text-foreground" : "border-border text-muted hover:border-foreground hover:text-foreground"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Examples<T extends { label: string }>({
  examples,
  onPick,
  active,
  testId,
  titleOf,
}: {
  examples: T[];
  onPick: (example: T) => void;
  active?: string | null;
  testId?: (example: T) => string;
  titleOf?: (example: T) => string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {examples.map((ex) => (
        <Chip
          key={ex.label}
          active={active === ex.label}
          onClick={() => onPick(ex)}
          data-testid={testId?.(ex)}
          title={titleOf?.(ex)}
        >
          {ex.label}
        </Chip>
      ))}
    </div>
  );
}

/** Copies the page's address once the caller has written the state into it. */
export function ShareButton({ prepare, label = "Copy link" }: { prepare: () => string | void; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <TextButton
      icon={copied ? Check : Link2}
      onClick={async () => {
        const url = prepare() || window.location.href;
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // Clipboard can be denied; the address bar has the link either way.
        }
      }}
    >
      {copied ? "Copied" : label}
    </TextButton>
  );
}

/** A one-line answer with its icon. */
export function Verdict({
  tone,
  children,
  detail,
  ...rest
}: {
  tone: "ok" | "bad" | "warn";
  children: ReactNode;
  detail?: ReactNode;
  "data-testid"?: string;
}) {
  const Icon = tone === "ok" ? CircleCheck : tone === "bad" ? CircleX : CircleAlert;
  const color = tone === "ok" ? "text-foreground" : tone === "bad" ? "text-red-700" : "text-amber-700";
  return (
    <div className="flex items-start gap-2" {...rest}>
      <Icon size={18} strokeWidth={1.75} aria-hidden className={`mt-0.5 shrink-0 ${color}`} />
      <div className="min-w-0">
        <p className="font-semibold tracking-tight">{children}</p>
        {detail && <p className="mt-0.5 text-sm text-muted">{detail}</p>}
      </div>
    </div>
  );
}

/** What an output area says before there is anything to show. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="font-mono text-[0.85em]">{children}</code>;
}

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-link underline-offset-4 hover:underline">
      {children}
    </a>
  );
}
