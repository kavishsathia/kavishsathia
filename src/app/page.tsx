import Link from "next/link";
import {
  Alegreya_Sans,
  Cinzel,
  Cormorant_Garamond,
  Galindo,
  Instrument_Serif,
  JetBrains_Mono,
  Josefin_Sans,
  Manrope,
  Racing_Sans_One,
  Space_Mono,
} from "next/font/google";
import type { ReactNode } from "react";
import WorkLedger from "@/components/home/WorkLedger";
import { getAllPosts } from "@/lib/blog";
import { experience } from "@/lib/experience";
import { hackathons } from "@/lib/hackathons";
import { projects } from "@/lib/projects";
import { tools } from "@/lib/tools";

// Project typefaces, taken from their logos and sites. Only an open row and the name use
// them, so they load after the page rather than holding it up.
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

const spaceMono = Space_Mono({
  variable: "--font-space-mono",
  subsets: ["latin"],
  weight: ["400", "700"],
  preload: false,
});

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  preload: false,
});

const galindo = Galindo({
  variable: "--font-galindo",
  subsets: ["latin"],
  weight: "400",
  preload: false,
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  preload: false,
});

const josefin = Josefin_Sans({
  variable: "--font-josefin",
  subsets: ["latin"],
  preload: false,
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  preload: false,
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: "500",
  preload: false,
});

const alegreya = Alegreya_Sans({
  variable: "--font-alegreya",
  subsets: ["latin"],
  weight: "500",
  preload: false,
});

const projectFonts = [
  racing,
  instrument,
  spaceMono,
  cinzel,
  galindo,
  manrope,
  josefin,
  jetbrains,
  cormorant,
  alegreya,
]
  .map((font) => font.variable)
  .join(" ");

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
      className={`${projectFonts} home mx-auto min-h-screen max-w-5xl px-6 font-display text-foreground`}
    >
      <header>
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 border-b border-border py-6 font-mono text-xs">
          <p className="font-semibold">KS / 2026</p>
          <nav className="flex flex-wrap gap-x-3 gap-y-2 sm:gap-x-5">
            <a href="#work" className="hover:underline underline-offset-4">
              work
            </a>
            <a href="#tools" className="hover:underline underline-offset-4">
              tools
            </a>
            <a href="#writing" className="hover:underline underline-offset-4">
              writing
            </a>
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

        <h1 className="site-name mt-20 sm:mt-28">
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
            <li>4.93 / 5.0 GPA</li>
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

        <section id="research" className="mt-24 scroll-mt-6">
          <SectionHead title="Research" />
          <a
            href="https://complier.dev"
            target="_blank"
            rel="noopener noreferrer"
            className="ledger-row flex items-baseline justify-between gap-6 border-b border-border py-5"
          >
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold tracking-tight">
                Complier: Provable Safety for Interacting AI Agents
              </h3>
              <p>
                Safety rules for agents that interact, proven to hold whatever model
                is behind them.
              </p>
              <p className="font-mono text-xs text-muted">
                Ongoing undergraduate research at NUS, advised by Prof. Martin Henz
              </p>
            </div>
            <p className="shrink-0 font-mono text-xs text-muted">2026 – now</p>
          </a>
        </section>

        <section id="experience" className="mt-24 scroll-mt-6">
          <SectionHead title="Experience" />
          <ul>
            {experience.map((job) => (
              <li
                key={job.place}
                className="grid items-baseline gap-x-6 gap-y-1 border-b border-border py-3 sm:grid-cols-[18rem_1fr_auto]"
              >
                <h3 className="flex items-baseline gap-3">
                  <span className="font-semibold tracking-tight">
                    {job.place}
                  </span>
                  <span className="font-mono text-xs text-muted">
                    {job.role}
                  </span>
                </h3>
                <p>{job.line}</p>
                <p className="font-mono text-xs text-muted">{job.dates}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="open-source" className="mt-24 scroll-mt-6">
          <SectionHead title="Open source" />
          <a
            href="https://lore.kernel.org/io-uring/179799719269.13269.9719641066697871674.b4-ty@b4/T/"
            target="_blank"
            rel="noopener noreferrer"
            className="ledger-row grid items-baseline gap-x-6 gap-y-1 border-b border-border py-3 sm:grid-cols-[18rem_1fr_auto]"
          >
            <h3 className="flex items-baseline gap-3">
              <span className="font-semibold tracking-tight">Linux</span>
              <span className="font-mono text-xs text-muted">Contributor</span>
            </h3>
            <p>Fixed a lost wakeup in io_uring that left a new connection waiting.</p>
            <p className="font-mono text-xs text-muted">2026.12</p>
          </a>
          <a
            href="https://github.com/scylladb/seastar/pulls?q=is%3Apr+author%3Akavishsathia"
            target="_blank"
            rel="noopener noreferrer"
            className="ledger-row grid items-baseline gap-x-6 gap-y-1 border-b border-border py-3 sm:grid-cols-[18rem_1fr_auto]"
          >
            <h3 className="flex items-baseline gap-3">
              <span className="font-semibold tracking-tight">Seastar</span>
              <span className="font-mono text-xs text-muted">Contributor</span>
            </h3>
            <p>Fixed a hang when io_uring fails a submit, and an out-of-bounds file read.</p>
            <p className="font-mono text-xs text-muted">2026.12</p>
          </a>
          <a
            href="https://sqlite.org/bugs/timeline?y=f&u=kavish"
            target="_blank"
            rel="noopener noreferrer"
            className="ledger-row grid items-baseline gap-x-6 gap-y-1 border-b border-border py-3 sm:grid-cols-[18rem_1fr_auto]"
          >
            <h3 className="flex items-baseline gap-3">
              <span className="font-semibold tracking-tight">SQLite</span>
              <span className="font-mono text-xs text-muted">Bug reports</span>
            </h3>
            <p>Found fourteen bugs, thirteen of them with silent wrong answers, all fixed within three days.</p>
            <p className="font-mono text-xs text-muted">2026.12</p>
          </a>
          <a
            href="https://github.com/hhu-stups/prob-issues/issues?q=is%3Aissue+author%3Akavishsathia"
            target="_blank"
            rel="noopener noreferrer"
            className="ledger-row grid items-baseline gap-x-6 gap-y-1 border-b border-border py-3 sm:grid-cols-[18rem_1fr_auto]"
          >
            <h3 className="flex items-baseline gap-3">
              <span className="font-semibold tracking-tight">ProB</span>
              <span className="font-mono text-xs text-muted">Bug reports</span>
            </h3>
            <p>Found five bugs that made the model checker give wrong verdicts, all fixed the same day.</p>
            <p className="font-mono text-xs text-muted">2027.01</p>
          </a>
        </section>

        <section id="hackathons" className="mt-24 scroll-mt-6">
          <SectionHead title="Hackathons and competitions" />
          {/* Columns fit their content and share the spare width evenly. */}
          <ul className="gap-x-6 sm:grid sm:grid-cols-[auto_auto_auto] sm:justify-between">
            {hackathons.map((hackathon) => (
              <li
                key={hackathon.name}
                className="border-b border-border sm:col-span-3 sm:grid sm:grid-cols-subgrid"
              >
                <a
                  href={hackathon.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ledger-row grid items-baseline gap-y-1 py-3 sm:col-span-3 sm:grid-cols-subgrid"
                >
                  <h3 className="font-semibold tracking-tight">
                    {hackathon.name}
                  </h3>
                  <p>
                    {hackathon.placing}
                    {hackathon.prize && (
                      <span className="text-muted"> · {hackathon.prize}</span>
                    )}
                  </p>
                  <p className="font-mono text-xs text-muted">
                    {hackathon.date}
                  </p>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section id="tools" className="mt-24 scroll-mt-6">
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

        <section id="writing" className="mt-24 scroll-mt-6">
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
