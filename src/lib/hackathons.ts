export type Hackathon = {
  name: string;
  /** The placing, as the hackathon named it. */
  placing: string;
  /** What the placing came with. Left out when the hackathon didn't list it. */
  prize?: string;
  /** Month the hackathon ended, YYYY.MM. */
  date: string;
  href: string;
};

/** Latest first. From devpost.com/kavishwer2301 and each hackathon's prize list. */
export const hackathons: Hackathon[] = [
  {
    name: "GitLab AI Hackathon",
    placing: "Most Impactful on GitLab & Google, Grand Prize",
    prize: "$10,000",
    date: "2026.03",
    href: "https://devpost.com/software/gitdefender",
  },
  {
    name: "Elasticsearch Agent Builder Hackathon",
    placing: "2nd Place",
    prize: "$5,000",
    date: "2026.02",
    href: "https://devpost.com/software/gauntlet-wlv7og",
  },
  {
    name: "Hack&Roll 2026",
    placing: "Top 9",
    prize: "AirPods Pro 3",
    date: "2026.01",
    href: "https://devpost.com/software/oz-the-generative-os",
  },
  {
    name: "Google AI Partner Catalyst",
    placing: "Datadog Challenge, 3rd Place",
    prize: "$5,000",
    date: "2025.12",
    href: "https://devpost.com/software/agentic-contract-framework",
  },
  {
    name: "LifeHack 2025",
    placing: "1st Place",
    prize: "$3,000",
    date: "2025.06",
    href: "https://devpost.com/software/ecotrack-ewmr75",
  },
  {
    name: "26th STePS",
    placing: "Second Place",
    prize: "$45",
    date: "2025.04",
    href: "https://uvents.nus.edu.sg/event/26th-steps",
  },
  {
    name: "Hack&Roll 2025",
    placing: "Top 9",
    prize: "AirPods Pro 2",
    date: "2025.01",
    href: "https://devpost.com/software/adhdnotes",
  },
];
