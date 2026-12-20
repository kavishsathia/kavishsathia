"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EditorState } from "@codemirror/state";
import {
  EditorView,
  keymap,
  lineNumbers,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { bracketMatching, indentOnInput, indentUnit } from "@codemirror/language";
import { lintGutter, setDiagnostics, type Diagnostic } from "@codemirror/lint";
import { cspLanguage } from "@/lib/csp/language";
import { checkSyntax, checkTrace, type CheckResult } from "@/lib/csp/verify";
import type { Loc } from "@/lib/csp/ast";
import { ListChecks } from "lucide-react";
import { decodeShare, editorTheme, encodeShare } from "@/components/tools/editor";
import {
  Chip,
  Code,
  Empty,
  Examples,
  ExternalLink,
  MainPane,
  PrimaryButton,
  Section,
  ShareButton,
  SidePane,
  ToolBody,
  Toolbar,
  Verdict,
  fieldClass,
  labelClass,
} from "@/components/tools/kit";
import { getTool } from "@/lib/tools";

type Example = { label: string; model: string; proc: string; trace: string };

const DINING = `// PAT's dining philosophers, verbatim from the tutorial.
#define N 5;

Phil(i) = get.i.(i+1)%N -> get.i.i -> eat.i -> put.i.(i+1)%N -> put.i.i -> Phil(i);
Fork(x) = get.x.x -> put.x.x -> Fork(x) [] get.(x-1)%N.x -> put.(x-1)%N.x -> Fork(x);

College() = ||x:{0..N-1}@(Phil(x)||Fork(x));

#assert College() deadlockfree;`;

const examples: Example[] = [
  {
    label: "dining philosophers",
    model: DINING,
    proc: "College()",
    trace: "get.0.1, get.0.0, eat.0, put.0.1, put.0.0, get.1.2",
  },
  {
    label: "the deadlock",
    model: DINING,
    proc: "College()",
    trace: "get.0.1, get.1.2, get.2.3, get.3.4, get.4.0",
  },
  {
    label: "a fork taken twice",
    model: DINING,
    proc: "College()",
    trace: "get.0.1, get.4.0, get.0.0",
  },
  {
    label: "internal choice",
    model: `// The machine picks the drink; the environment cannot force it.
VM() = coin -> (tea -> VM() <> coffee -> VM());

// The trace checker follows every branch the model could have taken,
// so both coffee and tea are accepted after a coin.
#assert VM() deadlockfree;`,
    proc: "VM()",
    trace: "coin, coffee, coin, tea, coin",
  },
  {
    label: "shared variables",
    model: `// Events carry programs that update global state atomically.
var count = 0;

Inc() = inc{count = count + 1;} -> Inc();
Dec() = [count > 0] dec{count = count - 1;} -> Dec();

// [count > 0] is a guard: dec is only enabled while it holds.
System() = Inc() ||| Dec();

#assert System() |= [] (count >= 0);`,
    proc: "System()",
    trace: "inc, inc, dec, dec, dec",
  },
  {
    label: "synchronous channel",
    model: `// A channel of size 0 is a handshake: the send and the matching
// receive happen together, shown in the trace as c.value.
channel c 0;

Sender() = c!5 -> c!7 -> Sender();
Receiver() = c?x -> got.x -> Receiver();

System() = Sender() ||| Receiver();`,
    proc: "System()",
    trace: "c.5, got.5, c.7, got.7, c.5",
  },
  {
    label: "buffered channel",
    model: `// A channel with buffer size 2: sends and receives are separate
// events, c!v and c?v, and the sender blocks when the buffer is full.
channel c 2;

Producer(i) = c!i -> Producer(i + 1);
Consumer() = c?x -> use.x -> Consumer();

System() = Producer(1) ||| Consumer();`,
    proc: "System()",
    trace: "c!1, c!2, c?1, use.1, c!3, c?2, c?3",
  },
  {
    label: "interrupt",
    model: `// P interrupt Q runs P until Q's first visible event fires,
// then control passes to Q for good.
Routine() = tick -> Routine();
Handler() = handle -> Skip;

System() = (Routine() interrupt exception -> Handler()); done -> Skip;`,
    proc: "System()",
    trace: "tick, tick, exception, handle, done, terminate",
  },
  {
    label: "alphabetised parallel",
    model: `// || synchronises on events in both alphabets; ||| does not.
// 'work' is in both alphabets below, so it is a barrier.
Left() = a -> work -> Left();
Right() = b -> work -> Right();

Lockstep() = Left() || Right();

// Data operations (events with programs) never synchronise, and
// neither do they count towards an alphabet.
var n = 0;
Counter() = work{n = n + 1;} -> Counter();
Counted() = Lockstep() || Counter();`,
    proc: "Counted()",
    trace: "a, b, work, work, a",
  },
];

function toDiagnostic(state: EditorState, message: string, loc?: Loc): Diagnostic[] {
  if (!loc) return [];
  const len = state.doc.length;
  const from = Math.min(loc.pos, len);
  const to = Math.min(Math.max(loc.end, from + 1), len);
  return [{ from, to: to > from ? to : Math.min(from + 1, len), severity: "error", message }];
}

const DEFAULT = examples[0];

export default function CspTool() {
  const editorHost = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const traceRef = useRef<HTMLTextAreaElement>(null);

  const [trace, setTrace] = useState(DEFAULT.trace);
  const [proc, setProc] = useState(DEFAULT.proc);
  const [procTouched, setProcTouched] = useState(false);
  const [processes, setProcesses] = useState<string[]>([]);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loaded, setLoaded] = useState<string | null>(DEFAULT.label);

  // Mirrors of the inputs for the debounced checker, which runs outside render.
  const traceState = useRef(trace);
  const procState = useRef(proc);
  const procTouchedRef = useRef(procTouched);
  useEffect(() => {
    traceState.current = trace;
    procState.current = proc;
    procTouchedRef.current = procTouched;
  }, [trace, proc, procTouched]);

  /** Parse, push squiggles, pick a default process, then check the trace. */
  const run = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    const source = view.state.doc.toString();

    const syntax = checkSyntax(source);
    setProcesses(syntax.processes);
    let p = procState.current;
    if (!procTouchedRef.current && syntax.suggested && (!p || !syntax.processes.some((x) => x.split("(")[0] === p.split("(")[0]))) {
      p = syntax.suggested;
      setProc(p);
    }

    const r = checkTrace(source, p, traceState.current);
    setResult(r);
    const diags = syntax.error
      ? toDiagnostic(view.state, syntax.error.message, syntax.error.loc)
      : r.error
        ? toDiagnostic(view.state, r.error.message, r.error.loc)
        : [];
    view.dispatch(setDiagnostics(view.state, diags));
  }, []);

  const syncUrl = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    const url = new URL(window.location.href);
    const source = view.state.doc.toString();
    const isDefault = source === DEFAULT.model && traceState.current === DEFAULT.trace && procState.current === DEFAULT.proc;
    if (isDefault) {
      url.searchParams.delete("m");
      url.searchParams.delete("t");
      url.searchParams.delete("p");
    } else {
      url.searchParams.set("m", encodeShare(source));
      url.searchParams.set("t", encodeShare(traceState.current));
      url.searchParams.set("p", encodeShare(procState.current));
    }
    window.history.replaceState(null, "", url);
  }, []);

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      run();
      syncUrl();
    }, 250);
  }, [run, syncUrl]);

  // Editor setup.
  useEffect(() => {
    if (!editorHost.current || viewRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const m = params.get("m");
    const initialDoc = (m && decodeShare(m)) || DEFAULT.model;
    const view = new EditorView({
      parent: editorHost.current,
      state: EditorState.create({
        doc: initialDoc,
        extensions: [
          lineNumbers(),
          history(),
          drawSelection(),
          indentUnit.of("  "),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          cspLanguage(),
          lintGutter(),
          editorTheme,
          keymap.of([
            {
              key: "Mod-Enter",
              run: () => {
                run();
                return true;
              },
            },
            indentWithTab,
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              setLoaded(null);
              schedule();
            }
          }),
        ],
      }),
    });
    viewRef.current = view;
    // Restore a shared trace/process from the URL, then run the first check.
    setTimeout(() => {
      const t = params.get("t");
      const p = params.get("p");
      const dt = t ? decodeShare(t) : null;
      const dp = p ? decodeShare(p) : null;
      if (m || dt !== null) setLoaded(null);
      if (dt !== null) setTrace(dt);
      if (dp !== null) {
        setProc(dp);
        setProcTouched(true);
      }
      run();
    }, 0);
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [run, schedule]);

  // Re-check when the trace or process changes.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    schedule();
  }, [trace, proc, schedule]);

  const loadExample = useCallback((ex: Example) => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: ex.model } });
    setTrace(ex.trace);
    setProc(ex.proc);
    setProcTouched(false);
    setLoaded(ex.label);
  }, []);

  /** Extend the accepted prefix of the trace with an enabled event. */
  const appendEvent = useCallback(
    (name: string) => {
      if (!result) return;
      const prefix = result.steps.filter((s) => s.ok).map((s) => s.event);
      setTrace([...prefix, name].join(", "));
      traceRef.current?.focus();
    },
    [result],
  );

  const jumpTo = useCallback((loc: Loc) => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ selection: { anchor: Math.min(loc.pos, view.state.doc.length) }, scrollIntoView: true });
    view.focus();
  }, []);

  const failed = result?.steps.find((s) => !s.ok);
  const hasVars = result?.states.some((s) => s.vars.length > 0 || s.chans.length > 0);

  return (
    <>
      <Toolbar hint={getTool("csp").hint}>
        <ShareButton prepare={syncUrl} />
        <PrimaryButton icon={ListChecks} shortcut onClick={run} data-testid="tool-run">
          Check
        </PrimaryButton>
      </Toolbar>

      <ToolBody>
        <MainPane>
          <div className="relative h-[45vh] lg:h-auto lg:flex-1">
            <div ref={editorHost} className="absolute inset-0" />
          </div>
        </MainPane>

        <SidePane>
          <Section title="Trace">
            <textarea
              ref={traceRef}
              aria-label="trace"
              value={trace}
              onChange={(e) => {
                setTrace(e.target.value);
                setLoaded(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  run();
                }
              }}
              spellCheck={false}
              rows={3}
              placeholder="get.0.1, get.0.0, eat.0"
              className={`resize-y ${fieldClass}`}
            />
            <div className="mt-3 flex items-center gap-3">
              <label htmlFor="proc" className={`${labelClass} shrink-0`}>
                Process
              </label>
              <input
                id="proc"
                list="proc-list"
                value={proc}
                onChange={(e) => {
                  setProc(e.target.value);
                  setProcTouched(true);
                }}
                spellCheck={false}
                className={`min-w-0 flex-1 ${fieldClass} py-1.5`}
              />
              <datalist id="proc-list">
                {processes.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          </Section>

          <Section title="Result" data-testid="tool-output">
            {!result ? (
              <Empty>Checking…</Empty>
            ) : result.error ? (
              <div className="space-y-3">
                <Verdict tone="bad">Error</Verdict>
                <p className="font-mono text-xs leading-relaxed">
                  {result.error.loc && (
                    <>
                      <button
                        className="text-link hover:underline underline-offset-4"
                        onClick={() => jumpTo(result.error!.loc!)}
                      >
                        {result.error.loc.line}:{result.error.loc.col}
                      </button>{" "}
                    </>
                  )}
                  {result.error.message}
                </p>
                {result.steps.length > 0 && <StepList steps={result.steps} />}
              </div>
            ) : (
              <div className="space-y-4">
                {result.accepted ? (
                  <Verdict
                    tone="ok"
                    detail={[
                      `${result.steps.length} event${result.steps.length === 1 ? "" : "s"}`,
                      result.configs > 1 && `${result.configs} possible states`,
                      result.terminated && "terminated",
                      result.deadlocked && "now deadlocked",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  >
                    Accepted
                  </Verdict>
                ) : (
                  <Verdict
                    tone="bad"
                    detail={
                      <>
                        <span className="font-mono text-foreground">{failed?.event}</span> is not possible after{" "}
                        {failed?.index === 0
                          ? "the start"
                          : `${failed?.index} event${failed?.index === 1 ? "" : "s"}`}
                        .
                      </>
                    }
                  >
                    Rejected
                  </Verdict>
                )}

                {result.steps.length > 0 && <StepList steps={result.steps} />}

                <div>
                  <span className={labelClass}>{result.accepted ? "Possible next" : "Possible instead"}</span>
                  {result.enabled.length === 0 ? (
                    <p className="mt-2 text-sm text-muted">
                      {result.terminated ? "Nothing: the process has terminated." : "Nothing: deadlock."}
                    </p>
                  ) : (
                    <>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {result.enabled.map((e) => (
                          <Chip key={e} onClick={() => appendEvent(e)} title="Add to the trace">
                            {e}
                          </Chip>
                        ))}
                      </div>
                      <p className="mt-1.5 text-xs text-muted">Click an event to add it to the trace.</p>
                    </>
                  )}
                </div>

                {hasVars && (
                  <div>
                    <span className={labelClass}>
                      {result.accepted ? "State" : "State before"}
                      {result.states.length > 1 && (
                        <span className="normal-case tracking-normal"> · {result.states.length} possibilities</span>
                      )}
                    </span>
                    <div className="mt-2 space-y-1">
                      {result.states.map((s, i) => (
                        <p key={i} className="font-mono text-xs leading-relaxed">
                          {s.vars.map((v) => `${v.name} = ${v.value}`).join(", ")}
                          {s.chans.length > 0 && s.vars.length > 0 && "; "}
                          {s.chans.map((c) => `${c.name}: [${c.items}]`).join(", ")}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Section>

          <Section title="Examples">
            <Examples examples={examples} active={loaded} onPick={loadExample} />
          </Section>

          <Section title="About" className="border-b-0">
            <div className="space-y-2 text-sm text-muted">
              <p>
                CSP# is the modelling language of{" "}
                <ExternalLink href="https://pat.comp.nus.edu.sg/">PAT</ExternalLink>: CSP with shared variables,
                channels and program blocks on events. This runs its{" "}
                <ExternalLink href="https://pat.comp.nus.edu.sg/resources/public/pdf/PATManual.pdf">
                  operational semantics
                </ExternalLink>{" "}
                along one trace, following every state the model could be in.
              </p>
              <p>
                Traces use PAT&apos;s format: events separated by commas, <Code>e(5)</Code> for five repeats,{" "}
                <Code>c.v</Code> for a channel handshake, <Code>c!v</Code> and <Code>c?v</Code> for buffered sends and
                receives, and <Code>terminate</Code>. Hidden steps are never written.
              </p>
              <p>
                Not supported: <Code>#import</Code> of C# libraries, user-defined types and unbounded replication.
              </p>
            </div>
          </Section>
        </SidePane>
      </ToolBody>
    </>
  );
}

function StepList({ steps }: { steps: CheckResult["steps"] }) {
  return (
    <ol className="divide-y divide-border border-y border-border">
      {steps.map((s) => (
        <li key={s.index} className="py-1.5 flex items-baseline gap-3 font-mono text-xs">
          <span className="text-muted w-6 shrink-0 text-right">{s.index + 1}</span>
          <span className={s.ok ? "" : "text-muted line-through"}>{s.event}</span>
          <span className="text-muted ml-auto shrink-0">
            {s.ok ? (s.configs > 1 ? `${s.configs} states` : "") : "not possible"}
          </span>
        </li>
      ))}
    </ol>
  );
}
