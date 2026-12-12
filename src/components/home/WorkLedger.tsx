"use client";

import { useEffect, useSyncExternalStore, type MouseEvent } from "react";
import { projects, type Project } from "@/lib/projects";
import { stories, type Story } from "./stories";

/*
 * The URL hash is the only state: /#complier is complier, open. That makes
 * every row shareable and keeps at most one open.
 */
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("hashchange", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("hashchange", listener);
  };
}

function readOpen(): string | null {
  const slug = window.location.hash.slice(1);
  return Object.hasOwn(stories, slug) ? slug : null;
}

function setOpen(slug: string | null) {
  const { pathname, search } = window.location;
  window.history.replaceState(
    null,
    "",
    `${pathname}${search}${slug ? `#${slug}` : ""}`,
  );
  listeners.forEach((listener) => listener());
}

/**
 * Keeps the clicked row where it is on screen while a row above it collapses.
 * Lets go as soon as the reader scrolls.
 */
function holdInPlace(element: HTMLElement) {
  const top = element.getBoundingClientRect().top;
  const start = performance.now();
  const events = ["wheel", "touchmove", "keydown"] as const;
  let held = true;
  const release = () => {
    held = false;
    events.forEach((e) => window.removeEventListener(e, release));
  };
  events.forEach((e) => window.addEventListener(e, release, { passive: true }));

  const frame = (now: number) => {
    if (!held) return;
    const drift = element.getBoundingClientRect().top - top;
    if (Math.abs(drift) >= 1) window.scrollBy(0, drift);
    if (now - start < 600) requestAnimationFrame(frame);
    else release();
  };
  requestAnimationFrame(frame);
}

const ROW =
  "ledger-row grid w-full grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 py-4 text-left sm:grid-cols-[4rem_8rem_1fr_auto] lg:grid-cols-[4rem_9rem_1fr_auto_1rem]";

function RowCells({ project, sign }: { project: Project; sign: string }) {
  return (
    <>
      <span className="order-2 font-mono text-xs text-muted sm:order-none">
        {project.date}
        <span aria-hidden="true" className="ml-3 text-sm text-link sm:hidden">
          {sign}
        </span>
      </span>
      <span className="story-name order-1 text-lg font-semibold tracking-tight sm:order-none">
        {project.name}
      </span>
      <span className="order-3 col-span-2 sm:order-none sm:col-span-1">
        {project.line}
      </span>
      <span className="hidden font-mono text-xs text-muted lg:block">
        {project.languages}
      </span>
      <span
        aria-hidden="true"
        className="hidden text-right font-mono text-sm text-link sm:block"
      >
        {sign}
      </span>
    </>
  );
}

function StoryRow({
  project,
  story,
  open,
}: {
  project: Project;
  story: Story;
  open: boolean;
}) {
  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    holdInPlace(event.currentTarget);
    setOpen(open ? null : project.slug);
  };

  return (
    <li
      id={project.slug}
      data-theme={project.slug}
      data-open={open || undefined}
      className="scroll-mt-6 border-b border-border"
    >
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${project.slug}-story`}
          onClick={toggle}
          className={ROW}
        >
          <RowCells project={project} sign={open ? "−" : "+"} />
        </button>
      </h3>
      <div
        id={`${project.slug}-story`}
        className="story"
      >
        <div className="-mx-3 min-h-0 overflow-hidden px-3">
          <div className="grid gap-x-16 gap-y-8 pt-6 pb-12 md:grid-cols-2 md:grid-rows-[auto_1fr]">
            <div>
              <p className="story-mean text-balance">
                {story.mean}
              </p>
              {story.code && (
                <p className="mt-6 font-mono text-sm leading-relaxed">
                  {story.code}
                </p>
              )}
            </div>
            <div className="md:col-start-2 md:row-span-2">{story.result}</div>
            <a
              href={project.href}
              target="_blank"
              rel="noopener noreferrer"
              className="justify-self-start self-start font-mono text-sm text-link underline underline-offset-4"
            >
              {project.linkLabel} →
            </a>
          </div>
        </div>
      </div>
    </li>
  );
}

export default function WorkLedger() {
  const open = useSyncExternalStore(subscribe, readOpen, () => null);

  // The theme belongs to the whole page, so it goes on <html>.
  useEffect(() => {
    const root = document.documentElement;
    if (open) root.dataset.pageTheme = open;
    else delete root.dataset.pageTheme;
    return () => {
      delete root.dataset.pageTheme;
    };
  }, [open]);

  return (
    <ul className="[overflow-anchor:none]">
      {projects.map((project) => {
        const story = stories[project.slug];
        return story ? (
          <StoryRow
            key={project.slug}
            project={project}
            story={story}
            open={open === project.slug}
          />
        ) : (
          <li key={project.slug} className="border-b border-border">
            <a
              href={project.href}
              target="_blank"
              rel="noopener noreferrer"
              className={ROW}
            >
              <RowCells project={project} sign="↗" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
