export type Job = {
  place: string;
  role: string;
  /** What the work did, in one plain sentence. */
  line: string;
  dates: string;
};

/** Latest first, by when each ended. */
export const experience: Job[] = [
  {
    place: "NUS",
    role: "Teaching assistant",
    line: "Teaching recursion and how languages are implemented.",
    dates: "2025.08 – now",
  },
  {
    place: "Casca",
    role: "Intern · YC S23",
    line: "Helped banks get loans to small businesses faster.",
    dates: "2025.05 – 2025.09",
  },
  {
    place: "Nex AI",
    role: "Backend engineer",
    line: "Built the pipelines that pull data out of emails.",
    dates: "2023.10 – 2025.07",
  },
  {
    place: "Source Academy",
    role: "Engineer",
    line: "Helped rewrite the tool that steps students through a program.",
    dates: "2025.01 – 2025.05",
  },
];
