export type Tool = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  /** A few words for the homepage, which already says "in your browser". */
  short: string;
  /**
   * Plain text only — the whole tool row is wrapped in a <Link>, so anchors
   * inside the description would nest and break.
   */
  description: string;
  tags: string[];
};

export const tools: Tool[] = [
  {
    id: "01",
    slug: "ldlf",
    title: "LDLf",
    subtitle: "Linear Dynamic Logic on finite traces, in the browser",
    short: "Turn a temporal logic formula into an automaton.",
    description:
      "Write a formula in Linear Dynamic Logic over finite traces and watch it become a deterministic finite automaton. Runs entirely client-side — the Lydia translator compiled to WebAssembly, no server round-trip, no install.",
    tags: ["WebAssembly", "Automata", "Formal Methods"],
  },
  {
    id: "02",
    slug: "ldlf-mt",
    title: "LDLf modulo theories",
    subtitle: "Temporal logic over predicates, mintermized with Z3",
    short: "The same, for formulas about numbers.",
    description:
      "LDLf where atoms are linear integer predicates instead of opaque letters. Z3 turns the predicate combinations into an alphabet — keeping the satisfiable ones with concrete witnesses, pruning the contradictions — and Lydia builds the automaton. With a minterm debugger and a concrete-trace simulator, all in the browser.",
    tags: ["Z3", "SMT", "Automata", "WebAssembly"],
  },
  {
    id: "03",
    slug: "dafny",
    title: "Dafny",
    subtitle: "The full Dafny verifier, in the browser",
    short: "Write a program and prove it correct.",
    description:
      "Not a port — Dafny 4.11 and Boogie, the same .NET assemblies the CLI runs, executing on the .NET runtime compiled to WebAssembly, with Boogie's z3 subprocess pipe rerouted into Z3 wasm. Write a program with pre/postconditions and loop invariants, and every proof obligation is discharged on your machine.",
    tags: ["Dafny", ".NET wasm", "Z3", "Verification"],
  },
  {
    id: "04",
    slug: "cel",
    title: "CEL verifier",
    subtitle: "Google's formal verifier for Common Expression Language, in the browser",
    short: "Prove a policy holds for every input.",
    description:
      "The cel-java verifier — the Z3-backed framework Google shipped in August 2026 for proving policies correct — running client-side. Not a reimplementation: the same Java classes, on a JVM compiled to WebAssembly, with the JNI binding to Z3 replaced by a bridge generated from Z3's own API headers. Satisfiability, validity, equivalence, and policy invariants over every possible input.",
    tags: ["CEL", "Z3", "JVM on wasm", "Verification"],
  },
  {
    id: "05",
    slug: "csp",
    title: "CSP# trace checker",
    subtitle: "Runtime verification for PAT's process language, in the browser",
    short: "Check whether a model could produce a trace.",
    description:
      "Write a model in CSP# — Hoare's CSP with shared variables, channels, and C#-style program blocks, as understood by the PAT model checker — then paste a trace and see whether the model can produce it. Not a model checker: it runs the language's operational semantics forward along the trace, following every state the nondeterminism allows, and shows the enabled events wherever it stops.",
    tags: ["CSP#", "PAT", "Process algebra", "Runtime verification"],
  },
  {
    id: "06",
    slug: "fpga",
    title: "FPGA simulator",
    subtitle: "Verilog simulation and waveform inspection, in the browser",
    short: "Run Verilog and look at the waveforms.",
    description:
      "Compile Verilog/SystemVerilog with the real Icarus Verilog toolchain running in a bounded Web Worker, execute the testbench locally, and inspect its VCD in a hierarchy-aware digital waveform workspace with cursor values, zoom, pan, and board-output replay.",
    tags: ["FPGA", "Icarus Verilog", "WebAssembly", "VCD"],
  },
  {
    id: "07",
    slug: "chc",
    title: "Constrained Horn clauses",
    subtitle: "Z3's Spacer engine, in the browser",
    short: "Find loop invariants, or a counterexample.",
    description:
      "Write constrained Horn clauses in a Dafny-style math notation, or in CHC-COMP's SMT-LIB, and let Spacer decide them. Satisfiable clauses come back with their model: inductive invariants and procedure summaries, shown as math and re-checked clause by clause. Unsatisfiable ones come back as a derivation of false, flattened into a counterexample where every step is traced to the clause that produced it.",
    tags: ["Z3", "Spacer", "CHC", "Verification"],
  },
  {
    id: "08",
    slug: "pluscal",
    title: "PlusCal & TLC",
    subtitle: "The TLA+ model checker, in the browser",
    short: "Search every state an algorithm can reach.",
    description:
      "Write a PlusCal algorithm or a plain TLA+ spec, name its invariants and temporal properties, and let TLC search every reachable state. Not a port: the TLA+ project's own tla2tools.jar — translator, SANY parser and TLC — with the Community Modules, unmodified, on a JVM compiled to WebAssembly. Violations come back as error traces you can step through against the source; liveness failures as lassos and stutters.",
    tags: ["TLA+", "PlusCal", "TLC", "JVM on wasm"],
  },
  {
    id: "09",
    slug: "cel/units",
    title: "CEL translation units",
    subtitle: "Concrete events to a CSP alphabet, proven disjoint and exhaustive",
    short: "Prove every event maps to exactly one name.",
    description:
      "Define translation units as CEL predicates over one typed event schema, each naming the CSP event it emits, plus a generated fallback for everything else. The cel-java verifier and Z3 prove every pair disjoint under a shared domain assumption, or hand back an event both accept, and check automatically that every in-domain event lands in a unit or the fallback; concrete agent tool calls are translated by CEL's own runtime, with ambiguous and erroring events called out rather than resolved by first match or swallowed by the fallback.",
    tags: ["CEL", "Z3", "CSP", "Verification"],
  },
];

export function getTool(slug: string): Tool | undefined {
  return tools.find((t) => t.slug === slug);
}
