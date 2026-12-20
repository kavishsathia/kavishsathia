"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Workflow } from "lucide-react";
import AutomatonDiagram from "@/components/tools/AutomatonDiagram";
import {
  Code,
  Empty,
  Examples,
  ExternalLink,
  MainPane,
  PrimaryButton,
  Section,
  SidePane,
  ToolBody,
  Toolbar,
  fieldClass,
  labelClass,
} from "@/components/tools/kit";
import { EngineUnavailableError, preload, toMermaid, translate, type Automaton } from "@/lib/ldlf/engine";
import { enumerateTraces, formatTrace } from "@/lib/ldlf/traces";
import { getTool } from "@/lib/tools";

const MAX_REPEAT = 2;

const examples = [
  { label: "a then eventually b", formula: "<true*;a;true*;b>end" },
  { label: "eventually b", formula: "<true*;b>end" },
  { label: "always a", formula: "[true*;!a]ff" },
  { label: "even length", formula: "<(true;true)*>end" },
  { label: "request then response", formula: "<true*;(!request + true*;response)>end" },
];

export default function LdlfTool() {
  const [formula, setFormula] = useState(examples[0].formula);
  const [loaded, setLoaded] = useState<string | null>(examples[0].label);
  const [automaton, setAutomaton] = useState<Automaton | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const traces = useMemo(
    () => (automaton ? enumerateTraces(automaton, { maxRepeat: MAX_REPEAT }) : null),
    [automaton],
  );

  async function run(source: string) {
    setPending(true);
    setError(null);
    try {
      setAutomaton(await translate(source));
    } catch (e) {
      setAutomaton(null);
      setError(
        e instanceof EngineUnavailableError
          ? "Couldn't load the WebAssembly engine. Check your connection and try again."
          : e instanceof Error
            ? e.message
            : "Something went wrong.",
      );
    } finally {
      setPending(false);
    }
  }

  // The engine is small, so the loaded example is translated straight away.
  useEffect(() => {
    preload();
    void run(examples[0].formula);
    // Once, on mount.
  }, []);

  return (
    <>
      <Toolbar hint={getTool("ldlf").hint}>
        <PrimaryButton
          icon={Workflow}
          pending={pending}
          shortcut
          onClick={() => run(formula)}
          disabled={pending || formula.trim() === ""}
          data-testid="tool-run"
        >
          {pending ? "Translating" : "Translate"}
        </PrimaryButton>
      </Toolbar>

      <ToolBody>
        <MainPane>
          <div className="shrink-0 border-b border-border px-5 py-4">
            <label htmlFor="formula" className={labelClass}>
              Formula
            </label>
            <textarea
              id="formula"
              ref={inputRef}
              value={formula}
              onChange={(e) => {
                setFormula(e.target.value);
                setLoaded(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void run(formula);
                }
              }}
              spellCheck={false}
              rows={2}
              className={`mt-2 resize-y ${fieldClass}`}
            />
          </div>

          <div className="flex min-h-72 flex-[1_0_auto] flex-col px-5 py-4">
            <span className={labelClass}>Automaton</span>
            <div className="flex flex-1 items-center justify-center" data-testid="tool-output">
              {automaton ? (
                <AutomatonDiagram chart={toMermaid(automaton)} />
              ) : error ? (
                <p className="max-w-md text-center font-mono text-sm text-red-700">{error}</p>
              ) : (
                <Empty>{pending ? "Translating…" : "Press Translate to build the automaton."}</Empty>
              )}
            </div>
          </div>
        </MainPane>

        <SidePane>
          <Section
            title="Accepted traces"
            aside={traces && <span className="font-mono text-xs text-muted">loops up to {MAX_REPEAT}×</span>}
          >
            {!traces ? (
              <Empty>The shortest traces the automaton accepts show here.</Empty>
            ) : traces.traces.length === 0 ? (
              <p className="text-sm">Unsatisfiable: no trace is accepted.</p>
            ) : (
              <>
                <ul className="max-h-72 divide-y divide-border overflow-y-auto border-y border-border">
                  {traces.traces.map((trace, i) => (
                    <li key={i} className="overflow-x-auto whitespace-nowrap py-1.5 font-mono text-xs">
                      {formatTrace(trace)}
                    </li>
                  ))}
                  {traces.truncated && <li className="py-1.5 font-mono text-xs text-muted">…</li>}
                </ul>
                <p className="mt-2 text-xs text-muted">
                  Shortest first. Each step is the edge condition taken; <Code>ε</Code> is the empty trace.
                </p>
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
                void run(ex.formula);
                inputRef.current?.focus();
              }}
            />
          </Section>

          <Section title="Syntax" className="border-b-0">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="font-medium">Formulas</dt>
                <dd className="text-muted">
                  <Code>tt</Code> <Code>ff</Code> <Code>end</Code> <Code>last</Code>, <Code>&lt;ρ&gt;φ</Code> (some
                  path), <Code>[ρ]φ</Code> (every path), joined with <Code>!</Code> <Code>&amp;</Code> <Code>|</Code>{" "}
                  <Code>-&gt;</Code> <Code>&lt;-&gt;</Code>.
                </dd>
              </div>
              <div>
                <dt className="font-medium">Paths</dt>
                <dd className="text-muted">
                  Steps like <Code>a</Code>, <Code>!a &amp; b</Code> or <Code>true</Code>, joined with <Code>;</Code>{" "}
                  (then), <Code>+</Code> (or), <Code>*</Code> (repeat) and <Code>φ?</Code> (test).
                </dd>
              </div>
              <div>
                <dt className="font-medium">Note</dt>
                <dd className="text-muted">
                  A bare proposition is a step, so &ldquo;eventually b&rdquo; is <Code>&lt;true*;b&gt;end</Code>.
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted">
              Runs <ExternalLink href="https://github.com/whitemech/lydia">Lydia</ExternalLink>, compiled to
              WebAssembly.
            </p>
          </Section>
        </SidePane>
      </ToolBody>
    </>
  );
}
