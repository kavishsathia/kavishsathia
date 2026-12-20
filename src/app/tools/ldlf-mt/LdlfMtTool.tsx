"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Workflow } from "lucide-react";
import AutomatonDiagram from "@/components/tools/AutomatonDiagram";
import {
  Code,
  Empty,
  Examples,
  ExternalLink,
  MainPane,
  PrimaryButton,
  SecondaryButton,
  Section,
  SidePane,
  ToolBody,
  Toolbar,
  Verdict,
  fieldClass,
  labelClass,
} from "@/components/tools/kit";
import { EngineUnavailableError, preload, toMermaid } from "@/lib/ldlf/engine";
import { enumerateTraces } from "@/lib/ldlf/traces";
import { translateMt, type MtResult } from "@/lib/ldlf-mt/translate";
import { loadZ3, SolverUnavailableError, type Z3Api } from "@/lib/ldlf-mt/z3";
import { parseTraceInput, simulate, SimulationError, type Simulation } from "@/lib/ldlf-mt/simulate";
import { getTool } from "@/lib/tools";

const MAX_REPEAT = 2;

const examples = [
  { label: "positive, then big", formula: "<true*;{x > 0};{x > 100}>end" },
  { label: "eventually big", formula: "<true*;{x > 100}>end" },
  { label: "stays positive", formula: "[true*;{x <= 0}]ff" },
  { label: "ramp up", formula: "<{x < 10}*;{x >= 10}*;{x >= 100}>end" },
  { label: "impossible step", formula: "<true*;({x > 10} & {x < 5})>end" },
  { label: "two variables", formula: "<true*;({x > 0} & {y = 2});true*;{x + y > 100}>end" },
];

function formatWitness(witness: Record<string, number> | undefined): string {
  if (!witness) return "";
  return Object.entries(witness)
    .map(([v, x]) => `${v}=${x}`)
    .join(", ");
}

function sampleTrace(variables: string[]): string {
  return variables.map((v) => `${v} = 5`).join(", ") + "; " + variables.map((v) => `${v} = 120`).join(", ");
}

type Phase = { kind: "z3" } | { kind: "translating" } | { kind: "checking"; done: number; total: number };

let z3Ready = false;

export default function LdlfMtTool() {
  const [formula, setFormula] = useState(examples[0].formula);
  const [loaded, setLoaded] = useState<string | null>(examples[0].label);
  const [result, setResult] = useState<MtResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [simInput, setSimInput] = useState("");
  const [simResult, setSimResult] = useState<Simulation | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  const traces = useMemo(
    () => (result ? enumerateTraces(result.automaton, { maxRepeat: MAX_REPEAT }) : null),
    [result],
  );

  // Lydia is small, so it loads up front. Z3 is ~34 MB and waits for the first Translate.
  useEffect(() => {
    preload();
  }, []);

  async function run(source: string) {
    setError(null);
    setSimResult(null);
    setSimError(null);
    try {
      let api: Z3Api;
      if (z3Ready) {
        api = await loadZ3();
      } else {
        setPhase({ kind: "z3" });
        api = await loadZ3();
        z3Ready = true;
      }
      setPhase({ kind: "translating" });
      const res = await translateMt(source, {
        api,
        onPhase: (p, done, total) => {
          if (p === "checking") setPhase({ kind: "checking", done: done ?? 0, total: total ?? 0 });
        },
      });
      setResult(res);
      setSimInput(res.variables.length > 0 ? sampleTrace(res.variables) : "");
    } catch (e) {
      setResult(null);
      setError(
        e instanceof SolverUnavailableError
          ? "Couldn't load the Z3 solver. Check your connection and try again."
          : e instanceof EngineUnavailableError
            ? "Couldn't load the WebAssembly engine. Check your connection and try again."
            : e instanceof Error
              ? e.message
              : "Something went wrong.",
      );
    } finally {
      setPhase(null);
    }
  }

  function runSimulation() {
    if (!result) return;
    setSimError(null);
    setSimResult(null);
    try {
      const assignments = parseTraceInput(simInput, result.variables);
      if (assignments.length === 0) {
        setSimError("Give at least one step, like x = 5; x = 120.");
        return;
      }
      setSimResult(simulate(result.sim, result.predicates, assignments));
    } catch (e) {
      setSimError(e instanceof SimulationError || e instanceof Error ? e.message : "Couldn't run that trace.");
    }
  }

  const pending = phase !== null;
  const buttonLabel =
    phase === null
      ? "Translate"
      : phase.kind === "z3"
        ? "Loading Z3"
        : phase.kind === "translating"
          ? "Translating"
          : `Checking ${phase.done}/${phase.total}`;

  const kept = result ? result.minterms.filter((m) => m.status !== "unsat").length : 0;
  const pruned = result ? result.minterms.length - kept : 0;

  return (
    <>
      <Toolbar hint={getTool("ldlf-mt").hint}>
        {phase?.kind === "z3" && (
          <span className="font-mono text-xs text-muted">downloading Z3 (~34 MB, cached after)</span>
        )}
        <PrimaryButton
          icon={Workflow}
          pending={pending}
          shortcut
          onClick={() => run(formula)}
          disabled={pending || formula.trim() === ""}
          data-testid="tool-run"
        >
          {buttonLabel}
        </PrimaryButton>
      </Toolbar>

      <ToolBody>
        <MainPane>
          <div className="shrink-0 border-b border-border px-5 py-4">
            <label htmlFor="mt-formula" className={labelClass}>
              Formula
            </label>
            <textarea
              id="mt-formula"
              ref={inputRef}
              value={formula}
              onChange={(e) => {
                setFormula(e.target.value);
                setLoaded(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  if (!pending) void run(formula);
                }
              }}
              spellCheck={false}
              rows={2}
              className={`mt-2 resize-y ${fieldClass}`}
            />
          </div>

          <div className="flex min-h-72 flex-[1_0_auto] flex-col px-5 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className={labelClass}>Automaton</span>
              {result && (result.prunedEdges > 0 || result.prunedStates > 0) && (
                <span className="font-mono text-xs text-muted">
                  pruned {result.prunedEdges} impossible edge{result.prunedEdges === 1 ? "" : "s"}
                  {result.prunedStates > 0 &&
                    `, ${result.prunedStates} unreachable state${result.prunedStates === 1 ? "" : "s"}`}
                </span>
              )}
            </div>
            <div className="flex flex-1 items-center justify-center" data-testid="tool-output">
              {result ? (
                <AutomatonDiagram chart={toMermaid(result.automaton)} />
              ) : error ? (
                <p className="max-w-md text-center font-mono text-sm text-red-700">{error}</p>
              ) : (
                <Empty>{pending ? "Working…" : "Press Translate to build the automaton."}</Empty>
              )}
            </div>
          </div>

          {result && result.predicates.length > 0 && (
            <div className="shrink-0 border-t border-border px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className={labelClass}>Alphabet</span>
                <span className="font-mono text-xs text-muted">
                  {kept} letters, {pruned} pruned
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">
                Each combination of predicates is a letter. Possible ones keep a witness; contradictions are pruned.
              </p>
              <div className="mt-3 overflow-x-auto border border-border">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      {result.predicates.map((p, i) => (
                        <th key={i} className="whitespace-nowrap px-3 py-2 text-left font-normal text-muted">
                          {p.display}
                        </th>
                      ))}
                      <th className="w-full px-3 py-2 text-left font-normal text-muted">letter</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.minterms.map((m) => (
                      <tr key={m.mask} className={m.status === "unsat" ? "opacity-50" : ""}>
                        {result.predicates.map((_, i) => {
                          const holds = (m.mask & (1 << i)) !== 0;
                          const inConflict = m.status === "unsat" && m.conflict?.includes(i);
                          return (
                            <td
                              key={i}
                              className={`whitespace-nowrap px-3 py-2 ${
                                inConflict ? "font-medium text-foreground" : holds ? "" : "text-muted"
                              }`}
                            >
                              {holds ? "✓" : "✗"}
                            </td>
                          );
                        })}
                        <td className="whitespace-nowrap px-3 py-2">
                          {m.status === "sat" ? (
                            <span className="text-muted">{formatWitness(m.witness)}</span>
                          ) : m.status === "unsat" ? (
                            <span>
                              pruned:{" "}
                              {m.conflict
                                ?.map((i) =>
                                  (m.mask & (1 << i)) !== 0
                                    ? result.predicates[i].display
                                    : result.predicates[i].negatedDisplay,
                                )
                                .join("  ∧  ")}{" "}
                              contradict
                            </span>
                          ) : (
                            <span>undecided, kept</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </MainPane>

        <SidePane>
          <Section
            title="Accepted traces"
            aside={traces && <span className="font-mono text-xs text-muted">loops up to {MAX_REPEAT}×</span>}
          >
            {!traces || !result ? (
              <Empty>Example traces, with concrete values from Z3, show here.</Empty>
            ) : traces.traces.length === 0 ? (
              <p className="text-sm">Unsatisfiable: no trace is accepted.</p>
            ) : (
              <>
                <ul className="max-h-72 divide-y divide-border overflow-y-auto border-y border-border">
                  {traces.traces.map((trace, i) => (
                    <li key={i} className="overflow-x-auto whitespace-nowrap py-1.5 font-mono text-xs">
                      {trace.steps.length === 0
                        ? "ε"
                        : trace.steps
                            .map((_, j) => {
                              const witness = result.edgeWitnesses.get(`${trace.states[j]}->${trace.states[j + 1]}`);
                              return formatWitness(witness) || trace.steps[j];
                            })
                            .join("  ·  ")}
                    </li>
                  ))}
                  {traces.truncated && <li className="py-1.5 font-mono text-xs text-muted">…</li>}
                </ul>
                <p className="mt-2 text-xs text-muted">
                  Each step shows values that take that edge. <Code>ε</Code> is the empty trace.
                </p>
              </>
            )}
          </Section>

          <Section title="Run a trace">
            {!result || result.variables.length === 0 ? (
              <Empty>After translating, try your own values here.</Empty>
            ) : (
              <>
                <p className="text-xs text-muted">
                  Steps separated by <Code>;</Code>, each giving every variable a value.
                </p>
                <textarea
                  aria-label="trace to run"
                  value={simInput}
                  onChange={(e) => setSimInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      runSimulation();
                    }
                  }}
                  spellCheck={false}
                  rows={2}
                  placeholder={sampleTrace(result.variables)}
                  className={`mt-2 resize-y ${fieldClass}`}
                />
                <div className="mt-2">
                  <SecondaryButton icon={Play} onClick={runSimulation} disabled={simInput.trim() === ""}>
                    Run trace
                  </SecondaryButton>
                </div>

                {simError && <p className="mt-3 font-mono text-xs text-red-700">{simError}</p>}

                {simResult && (
                  <div className="mt-3 space-y-3">
                    <Verdict
                      tone={simResult.accepted ? "ok" : "bad"}
                      detail={
                        simResult.accepted
                          ? undefined
                          : simResult.deadFrom === -1
                            ? "The formula is unsatisfiable, so no trace is accepted."
                            : simResult.deadFrom !== null && simResult.deadFrom >= 0
                              ? `After step ${simResult.deadFrom + 1}, no continuation is accepted.`
                              : undefined
                      }
                    >
                      {simResult.accepted ? "Accepted" : "Rejected"}
                    </Verdict>
                    <div className="overflow-x-auto border border-border">
                      <table className="w-full font-mono text-xs">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="px-3 py-2 text-left font-normal text-muted">#</th>
                            <th className="px-3 py-2 text-left font-normal text-muted">values</th>
                            <th className="w-full px-3 py-2 text-left font-normal text-muted">satisfies</th>
                            <th className="px-3 py-2 text-left font-normal text-muted">state</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {simResult.steps.map((step, i) => (
                            <tr
                              key={i}
                              className={simResult.deadFrom !== null && i >= simResult.deadFrom ? "opacity-50" : ""}
                            >
                              <td className="px-3 py-2 text-muted">{i + 1}</td>
                              <td className="whitespace-nowrap px-3 py-2">{formatWitness(step.assignment)}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-muted">
                                {result.predicates
                                  .filter((_, j) => step.holds[j])
                                  .map((p) => p.display)
                                  .join(", ") || "none"}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2">
                                {step.state}
                                {simResult.deadFrom === i && <span className="text-muted"> dead end</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </Section>

          <Section title="Examples">
            <Examples
              examples={examples}
              active={loaded}
              onPick={(ex) => {
                setFormula(ex.formula);
                setLoaded(ex.label);
                setResult(null);
                setError(null);
                inputRef.current?.focus();
              }}
            />
          </Section>

          <Section title="Syntax" className="border-b-0">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="font-medium">Formulas</dt>
                <dd className="text-muted">
                  LDLf as usual: <Code>tt</Code> <Code>ff</Code> <Code>end</Code> <Code>last</Code>,{" "}
                  <Code>&lt;ρ&gt;φ</Code>, <Code>[ρ]φ</Code>, and paths with <Code>;</Code> <Code>+</Code>{" "}
                  <Code>*</Code> <Code>φ?</Code>.
                </dd>
              </div>
              <div>
                <dt className="font-medium">Atoms</dt>
                <dd className="text-muted">
                  Linear integer comparisons in braces: <Code>{"{x > 10}"}</Code>, <Code>{"{2*x + y <= 7}"}</Code>,{" "}
                  <Code>{"{x != 0}"}</Code>. Combine them with <Code>!</Code> <Code>&amp;</Code> <Code>|</Code>{" "}
                  outside the braces. At most eight distinct atoms.
                </dd>
              </div>
              <div>
                <dt className="font-medium">Scope</dt>
                <dd className="text-muted">
                  A predicate sees only the current step. Relating values across steps would make emptiness
                  undecidable.
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted">
              Runs <ExternalLink href="https://github.com/whitemech/lydia">Lydia</ExternalLink> and{" "}
              <ExternalLink href="https://github.com/Z3Prover/z3">Z3</ExternalLink>, compiled to WebAssembly.
            </p>
          </Section>
        </SidePane>
      </ToolBody>
    </>
  );
}
