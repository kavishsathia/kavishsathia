import Link from "next/link";
import { Instrument_Serif, Racing_Sans_One } from "next/font/google";
import type { ReactNode } from "react";
import WorkLedger from "@/components/home/WorkLedger";
import { getAllPosts } from "@/lib/blog";
import { projects } from "@/lib/projects";
import { tools } from "@/lib/tools";

// Project typefaces, taken from their logos. Only the open row uses them, so
// they load after the page rather than holding it up.
const racing = Racing_Sans_One({
  variable: "--font-racing",
  subsets: ["latin"],
  weight: "400",
  preload: false,
});

const instrument = Instrument_Serif({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: "400",
  preload: false,
});

const SectionHead = ({ title, note }: { title: string; note?: string }) => (
  <div className="flex items-baseline justify-between gap-6 border-b border-foreground pb-3 font-mono text-xs uppercase tracking-wider">
    <h2>{title}</h2>
    {note && <p className="text-right text-muted">{note}</p>}
  </div>
);

const External = ({ href, children }: { href: string; children: ReactNode }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="hover:underline underline-offset-4"
  >
    {children}
  </a>
);

export default function Home() {
  const posts = getAllPosts();

  return (
    <div
      className={`${racing.variable} ${instrument.variable} home mx-auto min-h-screen max-w-5xl px-6 font-display text-foreground`}
    >
      <header>
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 border-b border-border py-6 font-mono text-xs">
          <p className="font-semibold">KS / 2026</p>
          <nav className="flex flex-wrap gap-x-3 gap-y-2 sm:gap-x-5">
            <a href="#work" className="hover:underline underline-offset-4">
              work
            </a>
            <Link href="/writing" className="hover:underline underline-offset-4">
              writing
            </Link>
            <Link href="/tools" className="hover:underline underline-offset-4">
              tools
            </Link>
            <External href="https://github.com/kavishsathia">github</External>
            <External href="https://linkedin.com/in/kavish-sathia/">
              linkedin
            </External>
            <a
              href="mailto:kavishwer@u.nus.edu"
              className="hover:underline underline-offset-4"
            >
              email
            </a>
          </nav>
        </div>

        <h1 className="mt-20 text-7xl font-semibold leading-[0.9] tracking-[-0.06em] sm:mt-28 sm:text-9xl">
          Kavish
          <br />
          Sathia
        </h1>

        <div className="mt-10 flex flex-col justify-between gap-8 sm:flex-row sm:items-end">
          <p className="max-w-xl text-xl leading-snug tracking-tight sm:text-2xl sm:leading-snug">
            Computer Science at NUS. I&apos;m working toward the{" "}
            <a
              href="https://en.wikipedia.org/wiki/DWIM"
              target="_blank"
              rel="noopener noreferrer"
              className="text-link hover:underline underline-offset-4"
            >
              DWIM compiler
            </a>
            : tools that close the gap between what a human means and what a
            machine does.
          </p>
          <ul className="shrink-0 space-y-1.5 font-mono text-xs text-muted sm:text-right">
            <li>4.94 / 5.0 GPA</li>
            <li>3× Dean&apos;s List</li>
            <li>7× hackathon wins</li>
          </ul>
        </div>
      </header>

      <main>
        <section id="work" className="mt-24 scroll-mt-6">
          <SectionHead
            title="Work"
            note={`${projects.length} entries · latest first`}
          />
          <WorkLedger />
        </section>

        <section className="mt-24">
          <SectionHead title="Tools" note="All run in your browser" />
          <ul>
            {tools.map((tool) => (
              <li key={tool.slug} className="border-b border-border">
                {/* A full page load, not <Link>: some tools need the
                    cross-origin isolation headers set on their own URL. */}
                <a
                  href={`/tools/${tool.slug}`}
                  className="ledger-row grid items-baseline gap-x-6 gap-y-1 py-3 sm:grid-cols-[18rem_1fr]"
                >
                  <span className="font-semibold tracking-tight">
                    {tool.title}
                  </span>
                  <span className="text-muted">{tool.short}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-24">
          <SectionHead title="Writing" />
          <ul>
            {posts.map((post) => (
              <li key={post.slug} className="border-b border-border">
                <Link
                  href={`/writing/${post.slug}`}
                  className="ledger-row flex items-baseline justify-between gap-6 py-4"
                >
                  <span className="font-semibold tracking-tight">
                    {post.title}
                  </span>
                  <time className="font-mono text-xs text-muted">
                    {post.date.slice(0, 7).replace("-", ".")}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="flex justify-end py-16 text-lg text-muted">∎</footer>
    </div>
  );
}
