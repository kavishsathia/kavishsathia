"use client";

import { useRef, useState } from "react";
import {
  checkEquivalence,
  checkPolicyEquivalence,
  checkPolicyInvariants,
  checkSatisfiable,
  checkValid,
  EngineUnavailableError,
  loadEngine,
  type EngineFailure,
  type LoadPhase,
  type PolicyInvariants,
  type VerificationResult,
  type VerifyOptions,
} from "@/lib/cel/engine";
import { nativeCount } from "@/lib/cel/z3bridge";
import { ShieldCheck, SlidersHorizontal } from "lucide-react";
import {
  Chip,
  Empty,
  Examples,
  ExternalLink,
  MainPane,
  PrimaryButton,
  Section,
  SidePane,
  TextButton,
  ToolBody,
  Toolbar,
  Verdict,
  fieldClass,
  labelClass,
} from "@/components/tools/kit";
import { getTool } from "@/lib/tools";

type Mode = "sat" | "valid" | "equiv" | "policy" | "policy-equiv";

const modes: { id: Mode; label: string; blurb: string }[] = [
  { id: "sat", label: "Satisfiable", blurb: "Can it ever be true?" },
  { id: "valid", label: "Valid", blurb: "Is it true for every input?" },
  { id: "equiv", label: "Equivalent", blurb: "Do A and B agree on every input?" },
  { id: "policy", label: "Policy invariants", blurb: "Do the policy's assume/assert invariants hold?" },
  { id: "policy-equiv", label: "Same policy", blurb: "Do policies A and B decide the same for every input?" },
];

type Example = { label: string; mode: Mode; a: string; b?: string; variables: string };

const examples: Example[] = [
  {
    label: "precedence bug",
    mode: "equiv",
    a: "(is_prod && port == 80) || (is_prod && port == 443)",
    b: "is_prod && port == 80 || port == 443",
    variables: "is_prod:bool\nport:int",
  },
  {
    label: "port range gap",
    mode: "valid",
    a: "!(port > 0 && port < 65536) || (port <= 80 || port >= 1025)",
    variables: "port:int",
  },
  { label: "division by zero", mode: "valid", a: "100 / x < 200", variables: "x:int" },
  { label: "error absorbed", mode: "valid", a: "x == 0 || 100 / x < 200", variables: "x:int" },
  {
    label: "reachable branch",
    mode: "sat",
    a: "role == 'admin' && port > 1024 && !(port in [8080, 8443])",
    variables: "role:string\nport:int",
  },
  {
    label: "strings",
    mode: "equiv",
    a: "name.startsWith('k8s-') && name.size() > 4",
    b: "name.startsWith('k8s-') && name != 'k8s-'",
    variables: "name:string",
  },
  {
    label: "unroll limit",
    mode: "valid",
    a: "tags.all(t, t.size() > 0) || tags.exists(t, t == '')",
    variables: "tags:list<string>",
  },
  {
    label: "policy invariants",
    mode: "policy",
    a: `name: admin_gate
rule:
  match:
    - condition: role == 'admin'
      output: 'true'
    - condition: role == 'ops' && port > 1024
      output: 'true'
    - output: 'false'
verification:
  invariants:
    - id: admin_always_allowed
      assume: role == 'admin'
      assert: rule.result == true
    - id: viewer_never_allowed
      assume: role == 'viewer'
      assert: rule.result == false
    - id: ops_low_ports_blocked
      assume: role == 'ops' && port < 1024
      assert: rule.result == false
    - id: ops_always_allowed
      assume: role == 'ops'
      assert: rule.result == true
`,
    variables: "role:string\nport:int",
  },
];

const DEFAULT = examples[0];

const phaseLabel: Record<LoadPhase | "verifying", string> = {
  z3: "Loading Z3",
  cheerpj: "Starting the JVM",
  jar: "Loading the verifier",
  verifying: "Verifying",
};

const phaseNote: Partial<Record<LoadPhase, string>> = {
  z3: "~17 MB, cached after",
  jar: "~9 MB, cached after",
};

type Shown =
  | { kind: "result"; result: VerificationResult }
  | { kind: "policy"; invariants: PolicyInvariants }
  | { kind: "failure"; failure: EngineFailure }
  | { kind: "error"; message: string };

function toneOf(status: VerificationResult["status"]): "ok" | "bad" | "warn" {
  return status === "VERIFIED" ? "ok" : status === "VIOLATED" ? "bad" : "warn";
}

function headline(mode: Mode, status: VerificationResult["status"]): string {
  if (status === "INCONCLUSIVE") return "Inconclusive";
  const ok = status === "VERIFIED";
  if (mode === "sat") return ok ? "Satisfiable" : "Unsatisfiable";
  if (mode === "valid") return ok ? "Holds for every input" : "Fails for some input";
  return ok ? "Equivalent" : "They differ";
}

let loaded = false;

export default function CelTool() {
  const [mode, setMode] = useState<Mode>(DEFAULT.mode);
  const [exprA, setExprA] = useState(DEFAULT.a);
  const [exprB, setExprB] = useState(DEFAULT.b ?? "");
  const [variables, setVariables] = useState(DEFAULT.variables);
  const [unknowns, setUnknowns] = useState("");
  const [timeoutSec, setTimeoutSec] = useState(10);
  const [unroll, setUnroll] = useState(5);
  const [phase, setPhase] = useState<LoadPhase | "verifying" | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  const [loadedExample, setLoadedExample] = useState<string | null>(DEFAULT.label);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const twoInputs = mode === "equiv" || mode === "policy-equiv";
  const isPolicy = mode === "policy" || mode === "policy-equiv";

  async function run() {
    setShown(null);
    const options: VerifyOptions = {
      variables,
      unknowns,
      timeoutMs: Math.max(1, Math.round(timeoutSec * 1000)),
      unrollLimit: Math.max(0, Math.round(unroll)),
    };
    try {
      if (!loaded) {
        await loadEngine((p) => setPhase(p));
        loaded = true;
      }
      setPhase("verifying");
      if (mode === "policy") {
        const out = await checkPolicyInvariants(exprA, options);
        setShown(out.ok ? { kind: "policy", invariants: out.value.invariants } : { kind: "failure", failure: out.failure });
      } else {
        const out =
          mode === "sat"
            ? await checkSatisfiable(exprA, options)
            : mode === "valid"
              ? await checkValid(exprA, options)
              : mode === "equiv"
                ? await checkEquivalence(exprA, exprB, options)
                : await checkPolicyEquivalence(exprA, exprB, options);
        setShown(out.ok ? { kind: "result", result: out.value } : { kind: "failure", failure: out.failure });
      }
    } catch (e) {
      setShown({
        kind: "error",
        message:
          e instanceof EngineUnavailableError
            ? `couldn't load the verifier — ${e.message}`
            : e instanceof Error
              ? e.message
              : "something went wrong",
      });
    } finally {
      setPhase(null);
    }
  }

  function applyExample(ex: Example) {
    setMode(ex.mode);
    setExprA(ex.a);
    setExprB(ex.b ?? "");
    setVariables(ex.variables);
    setShown(null);
    setLoadedExample(ex.label);
    inputRef.current?.focus();
  }

  const pending = phase !== null;
  const canRun = exprA.trim() !== "" && (!twoInputs || exprB.trim() !== "");
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (canRun && !pending) run();
    }
  };
  const changed = () => setLoadedExample(null);

  return (
    <>
      <Toolbar hint={getTool("cel").hint}>
        {phase && phase !== "verifying" && phaseNote[phase] && (
          <span className="font-mono text-xs text-muted">{phaseNote[phase]}</span>
        )}
        <PrimaryButton
          icon={ShieldCheck}
          pending={pending}
          shortcut
          onClick={run}
          disabled={pending || !canRun}
          data-testid="tool-run"
        >
          {phase ? phaseLabel[phase] : "Verify"}
        </PrimaryButton>
      </Toolbar>

      <ToolBody>
        <MainPane>
          <div className="px-5 py-4">
            <span className={labelClass}>Check</span>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {modes.map((m) => (
                <Chip
                  key={m.id}
                  active={mode === m.id}
                  onClick={() => {
                    setMode(m.id);
                    setShown(null);
                  }}
                >
                  {m.label}
                </Chip>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">{modes.find((m) => m.id === mode)?.blurb}</p>

            <label htmlFor="cel-a" className={`${labelClass} mt-6`}>
              {isPolicy ? (twoInputs ? "Policy A" : "Policy") : twoInputs ? "Expression A" : "Expression"}
            </label>
            <textarea
              id="cel-a"
              ref={inputRef}
              value={exprA}
              onChange={(e) => {
                setExprA(e.target.value);
                changed();
              }}
              onKeyDown={onKey}
              spellCheck={false}
              rows={isPolicy ? 16 : 3}
              className={`mt-2 resize-y ${fieldClass}`}
            />

            {twoInputs && (
              <>
                <label htmlFor="cel-b" className={`${labelClass} mt-4`}>
                  {isPolicy ? "Policy B" : "Expression B"}
                </label>
                <textarea
                  id="cel-b"
                  value={exprB}
                  onChange={(e) => {
                    setExprB(e.target.value);
                    changed();
                  }}
                  onKeyDown={onKey}
                  spellCheck={false}
                  rows={isPolicy ? 16 : 3}
                  className={`mt-2 resize-y ${fieldClass}`}
                />
              </>
            )}

            <label htmlFor="cel-vars" className={`${labelClass} mt-4`}>
              Variables
            </label>
            <textarea
              id="cel-vars"
              value={variables}
              onChange={(e) => {
                setVariables(e.target.value);
                changed();
              }}
              onKeyDown={onKey}
              spellCheck={false}
              rows={2}
              placeholder={"port:int\nrole:string"}
              className={`mt-2 resize-y ${fieldClass}`}
            />
            <p className="mt-1 font-mono text-xs text-muted">
              name:type, one per line. Types: int uint bool string double bytes dyn timestamp duration list&lt;T&gt;
              map&lt;K,V&gt; optional&lt;T&gt;
            </p>

            <div className="mt-5">
              <TextButton icon={SlidersHorizontal} onClick={() => setShowOptions((v) => !v)} aria-expanded={showOptions}>
                {showOptions ? "Hide options" : "Options"}
              </TextButton>
            </div>

            {showOptions && (
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cel-timeout" className="font-mono text-xs text-muted">
                    Timeout (s)
                  </label>
                  <input
                    id="cel-timeout"
                    type="number"
                    min={1}
                    max={120}
                    value={timeoutSec}
                    onChange={(e) => setTimeoutSec(Number(e.target.value))}
                    className={`mt-1 ${fieldClass}`}
                  />
                </div>
                <div>
                  <label htmlFor="cel-unroll" className="font-mono text-xs text-muted">
                    Comprehension unroll limit
                  </label>
                  <input
                    id="cel-unroll"
                    type="number"
                    min={0}
                    max={20}
                    value={unroll}
                    onChange={(e) => setUnroll(Number(e.target.value))}
                    className={`mt-1 ${fieldClass}`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="cel-unknowns" className="font-mono text-xs text-muted">
                    Unknown identifiers, one per line
                  </label>
                  <textarea
                    id="cel-unknowns"
                    value={unknowns}
                    onChange={(e) => setUnknowns(e.target.value)}
                    spellCheck={false}
                    rows={2}
                    placeholder="request.headers"
                    className={`mt-1 resize-y ${fieldClass}`}
                  />
                </div>
              </div>
            )}
          </div>
        </MainPane>

        <SidePane>
          <Section title="Result" data-testid="tool-output">
            {shown === null ? (
              <Empty>{pending ? `${phaseLabel[phase!]}…` : "Press Verify to check the example."}</Empty>
            ) : shown.kind === "result" ? (
              <div>
                <Verdict tone={toneOf(shown.result.status)}>{headline(mode, shown.result.status)}</Verdict>
                {shown.result.message && (
                  <pre className="mt-3 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed">
                    {shown.result.message}
                  </pre>
                )}
              </div>
            ) : shown.kind === "policy" ? (
              <ul className="space-y-4">
                {shown.invariants.length === 0 && <li className="text-sm text-muted">No invariants declared.</li>}
                {shown.invariants.map((inv) => (
                  <li key={inv.id}>
                    <Verdict tone={toneOf(inv.result.status)}>
                      <span className="font-mono text-sm font-normal">{inv.id}</span>
                    </Verdict>
                    {inv.result.message && (
                      <pre className="mt-1 whitespace-pre-wrap break-words pl-[26px] font-mono text-xs leading-relaxed text-muted">
                        {inv.result.message}
                      </pre>
                    )}
                  </li>
                ))}
              </ul>
            ) : shown.kind === "failure" ? (
              <div>
                <Verdict tone="bad">
                  {shown.failure.kind === "compile" ? "Didn't compile" : "The verifier threw an error"}
                </Verdict>
                <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed">
                  {shown.failure.kind === "compile" ? shown.failure.error : shown.failure.rootError}
                </pre>
                {shown.failure.kind === "runtime" && (
                  <details className="mt-2">
                    <summary className="cursor-pointer font-mono text-xs text-muted">Stack trace</summary>
                    <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-muted">
                      {shown.failure.stack}
                    </pre>
                  </details>
                )}
              </div>
            ) : (
              <p className="font-mono text-sm text-red-700">{shown.message}</p>
            )}
          </Section>

          <Section title="Examples">
            <Examples examples={examples} active={loadedExample} onPick={applyExample} />
          </Section>

          <Section title="About" className="border-b-0">
            <p className="text-sm text-muted">
              Runs{" "}
              <ExternalLink href="https://github.com/cel-expr/cel-java/tree/main/verifier">
                cel-java&apos;s verifier
              </ExternalLink>{" "}
              on <ExternalLink href="https://cheerpj.com/">CheerpJ</ExternalLink>, a JVM in WebAssembly, with Z3 4.14.1
              compiled to WebAssembly through {nativeCount} bridged entry points. A hard query can freeze the tab until
              the timeout.{" "}
              <ExternalLink href="https://github.com/kavishsathia/kavishsathia/tree/main/wasm-src/cel">
                How it&apos;s built
              </ExternalLink>
              .
            </p>
          </Section>
        </SidePane>
      </ToolBody>
    </>
  );
}
