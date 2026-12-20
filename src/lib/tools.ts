export type Tool = {
  slug: string;
  title: string;
  /** One plain line: what the tool does. Shown in the tool's header. */
  subtitle: string;
  /** A few words for the homepage row, which already says "in your browser". */
  short: string;
  /** How to use it, in one line. Shown under the tool's header. */
  hint: string;
};

export const tools: Tool[] = [
  {
    slug: "ldlf",
    title: "LDLf",
    subtitle: "Turn a temporal logic formula into an automaton.",
    short: "Turn a temporal logic formula into an automaton.",
    hint: "Edit the formula or pick an example, then press Translate.",
  },
  {
    slug: "ldlf-mt",
    title: "LDLf modulo theories",
    subtitle: "LDLf with integer predicates as atoms, checked by Z3.",
    short: "The same, for formulas about numbers.",
    hint: "Write predicates in braces, like {x > 100}, then press Translate.",
  },
  {
    slug: "dafny",
    title: "Dafny",
    subtitle: "Write a program with a specification and prove it correct.",
    short: "Write a program and prove it correct.",
    hint: "Edit the program. It verifies as you type; errors show inline.",
  },
  {
    slug: "cel",
    title: "CEL verifier",
    subtitle: "Prove facts about CEL expressions and policies for every input.",
    short: "Prove a policy holds for every input.",
    hint: "Pick a check, edit the expression and its variables, then press Verify.",
  },
  {
    slug: "cel/units",
    title: "CEL translation units",
    subtitle: "Map concrete events to CSP events and prove the mapping is a function.",
    short: "Prove every event maps to exactly one name.",
    hint: "Edit the units, press Prove, then Translate the sample events.",
  },
  {
    slug: "csp",
    title: "CSP# trace checker",
    subtitle: "Check whether a CSP# model can produce a trace.",
    short: "Check whether a model could produce a trace.",
    hint: "Edit the model or the trace. It checks as you type.",
  },
];

export function getTool(slug: string): Tool {
  const tool = tools.find((t) => t.slug === slug);
  if (!tool) throw new Error(`unknown tool: ${slug}`);
  return tool;
}
