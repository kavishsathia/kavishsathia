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
import {
  check,
  verify,
  loadRuntime,
  initSmtBridge,
  EngineUnavailableError,
  SolverUnavailableError,
  type DafnyDiagnostic,
  type VerifyOutcome,
} from "@/lib/dafny/engine";
import { dafnyLanguage } from "@/lib/dafny/language";
import { ShieldCheck } from "lucide-react";
import { decodeShare, editorTheme, encodeShare } from "@/components/tools/editor";
import {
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
} from "@/components/tools/kit";
import { getTool } from "@/lib/tools";

const DEFAULT_PROGRAM = `method Max(a: int, b: int) returns (m: int)
  ensures m >= a && m >= b
  ensures m == a || m == b
{
  if a >= b { m := a; } else { m := b; }
}`;

const examples = [
  {
    label: "max of two",
    program: DEFAULT_PROGRAM,
  },
  {
    label: "loop invariant",
    program: `method Sum(n: nat) returns (s: nat)
  ensures s == n * (n + 1) / 2
{
  s := 0;
  var i := 0;
  while i < n
    invariant 0 <= i <= n
    invariant s == i * (i + 1) / 2
  {
    i := i + 1;
    s := s + i;
  }
}`,
  },
  {
    label: "binary search",
    program: `method BinarySearch(a: array<int>, key: int) returns (index: int)
  requires forall i, j :: 0 <= i < j < a.Length ==> a[i] <= a[j]
  ensures 0 <= index ==> index < a.Length && a[index] == key
  ensures index < 0 ==> forall k :: 0 <= k < a.Length ==> a[k] != key
{
  var lo, hi := 0, a.Length;
  while lo < hi
    invariant 0 <= lo <= hi <= a.Length
    invariant forall k :: 0 <= k < lo ==> a[k] != key
    invariant forall k :: hi <= k < a.Length ==> a[k] != key
  {
    var mid := (lo + hi) / 2;
    if a[mid] < key {
      lo := mid + 1;
    } else if key < a[mid] {
      hi := mid;
    } else {
      return mid;
    }
  }
  return -1;
}`,
  },
  {
    label: "fibonacci",
    program: `function Fib(n: nat): nat
{
  if n < 2 then n else Fib(n - 1) + Fib(n - 2)
}

method ComputeFib(n: nat) returns (f: nat)
  ensures f == Fib(n)
{
  if n == 0 { return 0; }
  var prev, cur := 0, 1;
  var i := 1;
  while i < n
    invariant 1 <= i <= n
    invariant prev == Fib(i - 1) && cur == Fib(i)
  {
    prev, cur := cur, prev + cur;
    i := i + 1;
  }
  return cur;
}`,
  },
  {
    label: "a bug, found",
    program: `method Abs(x: int) returns (y: int)
  ensures y >= 0 && (y == x || y == -x)
{
  y := x;  // wrong: forgot the negative case
}`,
  },
];

type EngineStatus = "loading-dafny" | "loading-z3" | "ready" | "failed";

function toCmDiagnostics(state: EditorState, diags: DafnyDiagnostic[]): Diagnostic[] {
  const doc = state.doc;
  const out: Diagnostic[] = [];
  for (const d of diags) {
    if (d.line < 1 || d.line > doc.lines) continue;
    const lineInfo = doc.line(d.line);
    const from = Math.min(lineInfo.from + Math.max(0, d.column - 1), lineInfo.to);
    let to = from;
    if (d.endLine >= d.line && d.endLine <= doc.lines) {
      const endInfo = doc.line(d.endLine);
      to = Math.min(endInfo.from + Math.max(0, d.endColumn - 1), endInfo.to);
    }
    if (to <= from) to = Math.min(from + 1, lineInfo.to);
    const related = d.related
      .map((r) => `${r.line}:${r.column} ${r.message}`)
      .join("\n");
    out.push({
      from,
      to,
      severity: d.severity === 1 ? "error" : d.severity === 2 ? "warning" : "info",
      message: related ? `${d.message}\n${related}` : d.message,
      source: d.source || undefined,
    });
  }
  return out;
}

export default function DafnyTool() {
  const editorHost = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const checkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const verifyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const engineStatusRef = useRef<EngineStatus>("loading-dafny");
  const verifyBusyRef = useRef(false);
  const pendingVerifyRef = useRef<string | null>(null);

  const [engineStatus, setEngineStatus] = useState<EngineStatus>("loading-dafny");
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<VerifyOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(examples[0].label);

  /** Push diagnostics into the editor iff the doc still matches `source`. */
  const applyInline = useCallback((source: string, diags: DafnyDiagnostic[]) => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() !== source) return;
    view.dispatch(setDiagnostics(view.state, toCmDiagnostics(view.state, diags)));
  }, []);

  /** Fast pass: parse + resolve only, for squiggles between verify runs. */
  const runCheck = useCallback(
    async (source: string) => {
      if (engineStatusRef.current === "failed") return;
      try {
        const outcome = await check(source);
        applyInline(source, outcome.diagnostics);
      } catch (e) {
        console.warn("[dafny] live check failed", e);
      }
    },
    [applyInline],
  );

  /**
   * The full pipeline, latest-wins: if a run is in flight the newest source
   * waits its turn, and intermediate edits are dropped.
   */
  const runVerify = useCallback(
    async (source: string) => {
      if (engineStatusRef.current === "failed" || source.trim() === "") return;
      if (verifyBusyRef.current) {
        pendingVerifyRef.current = source;
        return;
      }
      verifyBusyRef.current = true;
      setVerifying(true);
      try {
        const outcome = await verify(source);
        setError(null);
        setResult(outcome);
        applyInline(source, outcome.diagnostics);
      } catch (e) {
        setResult(null);
        setError(
          e instanceof SolverUnavailableError
            ? "Couldn't load the Z3 solver. Check your connection and try again."
            : e instanceof EngineUnavailableError
              ? `Engine error: ${e.message}`
              : e instanceof Error
                ? e.message
                : "Something went wrong.",
        );
      } finally {
        verifyBusyRef.current = false;
        setVerifying(false);
        const next = pendingVerifyRef.current;
        pendingVerifyRef.current = null;
        if (next !== null && next !== source) {
          void runVerifyRef.current(next);
        }
      }
    },
    [applyInline],
  );

  const runVerifyRef = useRef(runVerify);
  runVerifyRef.current = runVerify;

  /** Keep the address bar shareable: ?code= mirrors the editor on idle. */
  const syncUrl = useCallback((source: string) => {
    const url = new URL(window.location.href);
    if (source === DEFAULT_PROGRAM || source.trim() === "") {
      url.searchParams.delete("code");
    } else {
      url.searchParams.set("code", encodeShare(source));
    }
    window.history.replaceState(null, "", url);
  }, []);

  /** Debounced live pipeline: quick squiggles, then a full verify on idle. */
  const scheduleLive = useCallback(
    (source: string) => {
      if (checkTimer.current) clearTimeout(checkTimer.current);
      if (verifyTimer.current) clearTimeout(verifyTimer.current);
      checkTimer.current = setTimeout(() => runCheckRef.current(source), 400);
      verifyTimer.current = setTimeout(() => {
        syncUrl(source);
        void runVerifyRef.current(source);
      }, 900);
    },
    [syncUrl],
  );

  const runCheckRef = useRef(runCheck);
  runCheckRef.current = runCheck;
  const scheduleLiveRef = useRef(scheduleLive);
  scheduleLiveRef.current = scheduleLive;


  // Editor setup.
  useEffect(() => {
    if (!editorHost.current || viewRef.current) return;
    const shared = new URLSearchParams(window.location.search).get("code");
    const initialDoc = (shared && decodeShare(shared)) || DEFAULT_PROGRAM;
    if (initialDoc !== DEFAULT_PROGRAM) setTimeout(() => setLoaded(null), 0);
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
          dafnyLanguage(),
          lintGutter(),
          editorTheme,
          keymap.of([
            {
              key: "Mod-Enter",
              run: (v) => {
                void runVerifyRef.current(v.state.doc.toString());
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
              scheduleLiveRef.current(update.state.doc.toString());
            }
          }),
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // Boot everything up front — live verification needs both engines.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadRuntime();
        if (cancelled) return;
        // Squiggles can start while z3 downloads.
        const view = viewRef.current;
        if (view) void runCheckRef.current(view.state.doc.toString());
        engineStatusRef.current = "loading-z3";
        setEngineStatus("loading-z3");
        await initSmtBridge();
        if (cancelled) return;
        engineStatusRef.current = "ready";
        setEngineStatus("ready");
        const v = viewRef.current;
        if (v) void runVerifyRef.current(v.state.doc.toString());
      } catch {
        if (cancelled) return;
        engineStatusRef.current = "failed";
        setEngineStatus("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const prepareLink = useCallback(() => {
    const view = viewRef.current;
    if (view) syncUrl(view.state.doc.toString());
  }, [syncUrl]);

  const loadExample = useCallback((example: { label: string; program: string }) => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: example.program },
    });
    setLoaded(example.label);
    setResult(null);
    setError(null);
    view.focus();
  }, []);

  const loading = engineStatus === "loading-dafny" || engineStatus === "loading-z3";
  const statusText =
    engineStatus === "loading-dafny"
      ? "loading Dafny (~10 MB, cached after)"
      : engineStatus === "loading-z3"
        ? "loading Z3 (~34 MB, cached after)"
        : null;

  const jumpTo = (line: number, column: number) => {
    const view = viewRef.current;
    if (!view || line < 1 || line > view.state.doc.lines) return;
    const pos = view.state.doc.line(line).from + Math.max(0, column - 1);
    view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
    view.focus();
  };

  return (
    <>
      <Toolbar hint={getTool("dafny").hint}>
        {statusText && <span className="font-mono text-xs text-muted">{statusText}</span>}
        <ShareButton prepare={prepareLink} />
        <PrimaryButton
          icon={ShieldCheck}
          pending={loading || verifying}
          shortcut
          disabled={engineStatus !== "ready" || verifying}
          onClick={() => {
            const view = viewRef.current;
            if (view) void runVerifyRef.current(view.state.doc.toString());
          }}
          data-testid="tool-run"
        >
          {verifying ? "Verifying" : loading ? "Loading" : "Verify"}
        </PrimaryButton>
      </Toolbar>

      <ToolBody>
        <MainPane>
          <div className="relative h-[60vh] lg:h-auto lg:flex-1">
            <div ref={editorHost} className="absolute inset-0" />
          </div>
        </MainPane>

        <SidePane>
          <Section title="Result" data-testid="tool-output">
            {result ? (
              <div className="space-y-3">
                {result.ok ? (
                  <Verdict tone="ok">
                    Verified{" "}
                    <span className="font-normal text-muted">
                      · {result.verified} proof obligation{result.verified === 1 ? "" : "s"}
                    </span>
                  </Verdict>
                ) : (
                  <Verdict
                    tone="bad"
                    detail={
                      result.error
                        ? result.error
                        : [
                            result.errors > 0 && `${result.errors} error${result.errors === 1 ? "" : "s"}`,
                            result.timeouts > 0 && `${result.timeouts} timeout${result.timeouts === 1 ? "" : "s"}`,
                            result.inconclusive > 0 && `${result.inconclusive} inconclusive`,
                            result.verified > 0 &&
                              `${result.verified} obligation${result.verified === 1 ? "" : "s"} verified`,
                          ]
                            .filter(Boolean)
                            .join(", ")
                    }
                  >
                    Did not verify
                  </Verdict>
                )}

                {result.diagnostics.length > 0 && (
                  <ul className="divide-y divide-border border-y border-border">
                    {result.diagnostics.map((d, i) => (
                      <li key={i} className="py-2.5">
                        <p className="font-mono text-xs leading-relaxed">
                          <button
                            className="text-link hover:underline underline-offset-4"
                            onClick={() => jumpTo(d.line, d.column)}
                          >
                            {d.line}:{d.column}
                          </button>{" "}
                          <span className={d.severity === 1 ? "" : "text-muted"}>{d.message}</span>
                        </p>
                        {d.related.map((r, j) => (
                          <p key={j} className="mt-1 pl-4 font-mono text-xs leading-relaxed text-muted">
                            {r.line}:{r.column} {r.message}
                          </p>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : error ? (
              <p className="font-mono text-sm text-red-700">{error}</p>
            ) : (
              <Empty>
                {engineStatus === "failed"
                  ? "The verifier failed to load. Check your connection and reload."
                  : engineStatus === "ready"
                    ? "Verifying…"
                    : "Loading the verifier. The example verifies as soon as it's ready."}
              </Empty>
            )}
          </Section>

          <Section title="Examples">
            <Examples examples={examples} active={loaded} onPick={loadExample} />
          </Section>

          <Section title="About" className="border-b-0">
            <p className="text-sm text-muted">
              <ExternalLink href="https://dafny.org">Dafny</ExternalLink> 4.11 and{" "}
              <ExternalLink href="https://github.com/boogie-org/boogie">Boogie</ExternalLink> 3.5.5 on the .NET
              runtime compiled to WebAssembly, with{" "}
              <ExternalLink href="https://github.com/Z3Prover/z3">Z3</ExternalLink> as the solver. Each proof
              obligation gets 15 seconds. Click a line number to jump to it.
            </p>
          </Section>
        </SidePane>
      </ToolBody>
    </>
  );
}
