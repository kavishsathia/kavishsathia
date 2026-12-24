export type Project = {
  slug: string;
  name: string;
  /** Month of the last push, YYYY.MM. The ledger is sorted by this. */
  date: string;
  /** What it is, in one plain sentence. Has to work for people who never click. */
  line: string;
  languages: string;
  href: string;
  linkLabel: string;
};

export const projects: Project[] = [
  {
    slug: "theseus",
    name: "Theseus",
    date: "2026.12",
    line: "Say what software should do. Test that it does.",
    languages: "Lean · Python",
    href: "https://theseushq.com",
    linkLabel: "theseushq.com",
  },
  {
    slug: "complier",
    name: "complier",
    date: "2026.12",
    line: "Give your agents rules, not just instructions.",
    languages: "Rust · TypeScript",
    href: "https://complier.dev",
    linkLabel: "complier.dev",
  },
  {
    slug: "inline",
    name: "inline",
    date: "2026.11",
    line: "Your coding agent's comments, on the lines they're about.",
    languages: "TypeScript",
    href: "https://github.com/kavishsathia/inline",
    linkLabel: "github",
  },
  {
    slug: "needl",
    name: "needl",
    date: "2026.10",
    line: "Assertions for your business, not just your code.",
    languages: "TypeScript",
    href: "https://github.com/kavishsathia/needl",
    linkLabel: "github",
  },
  {
    slug: "lazyloop",
    name: "lazyloop",
    date: "2026.10",
    line: "A terminal dashboard for coding-agent loops you can trust.",
    languages: "Go",
    href: "https://github.com/kavishsathia/lazyloop",
    linkLabel: "github",
  },
  {
    slug: "star",
    name: "Star",
    date: "2026.09",
    line: "A language for writing a library once and using it from many.",
    languages: "Rust",
    href: "https://starlang.dev",
    linkLabel: "starlang.dev",
  },
  {
    slug: "throughline",
    name: "throughline",
    date: "2026.08",
    line: "A build system for AI-generated video.",
    languages: "Python",
    href: "https://github.com/kavishsathia/throughline",
    linkLabel: "github",
  },
  {
    slug: "vroom",
    name: "Vroom",
    date: "2026.04",
    line: "A video call with browser agents, each sharing its screen.",
    languages: "Python · JavaScript",
    href: "https://github.com/kavishsathia/vroom",
    linkLabel: "github",
  },
  {
    slug: "gauntlet",
    name: "Gauntlet",
    date: "2026.02",
    line: "An adversary that tampers with your agent's tool calls.",
    languages: "Python · TypeScript",
    href: "https://github.com/kavishsathia/gauntlet",
    linkLabel: "github",
  },
  {
    slug: "oz",
    name: "Oz",
    date: "2026.01",
    line: "An operating system where you describe the app you want.",
    languages: "TypeScript",
    href: "https://github.com/kavishsathia/oz",
    linkLabel: "github",
  },
  {
    slug: "sworn",
    name: "Sworn",
    date: "2025.12",
    line: "Contracts for AI agents, checked by a separate verifier.",
    languages: "Python",
    href: "https://github.com/kavishsathia/sworn",
    linkLabel: "github",
  },
  {
    slug: "vault",
    name: "Vault",
    date: "2025.08",
    line: "Your preferences, carried from app to app.",
    languages: "Python · TypeScript",
    href: "https://github.com/kavishsathia/vault",
    linkLabel: "github",
  },
];
