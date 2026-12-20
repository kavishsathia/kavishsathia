"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  checkSatisfiable,
  checkValid,
  compileOnly,
  EngineUnavailableError,
  evaluate,
  loadEngine,
  type LoadPhase,
  type VerifyOptions,
} from "@/lib/cel/engine";
import {
  assumptionOf,
  bindingsFor,
  classify,
  configIssues,
  decodeWorkbench,
  encodeWorkbench,
  evaluationExprs,
  exhaustiveQuery,
  FALLBACK_KEY,
  fallbackDisjointQuery,
  freshKey,
  gapQuery,
  isBoolType,
  pairQuery,
  parseSchema,
  proofFingerprint,
  reachQuery,
  readEmptiness,
  readValidity,
  translationFingerprint,
  type Classification,
  type ConcreteEvent,
  type ProofVerdict,
  type Unit,
  type Workbench,
} from "@/lib/cel/units";
import { unitExamples, workbenchFrom } from "@/lib/cel/unitExamples";
import { ArrowRight, ArrowRightLeft, Plus, ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import {
  Chip,
  Code,
  MainPane,
  PrimaryButton,
  SecondaryButton,
  Section,
  ShareButton,
  SidePane,
  TextButton,
  ToolBody,
  Toolbar,
  fieldClass,
  labelClass,
  smallFieldClass,
} from "@/components/tools/kit";
import { getTool } from "@/lib/tools";

type Phase = LoadPhase | "proving" | "translating";

const phaseLabel: Record<Phase, string> = {
  z3: "Loading Z3",
  cheerpj: "Starting the JVM",
  jar: "Loading the verifier",
  proving: "Proving",
  translating: "Translating",
};

type Query = { query: string; verdict: ProofVerdict | null };

/**
 * The fallback's three questions. Runs on its own, debounced after every
 * relevant edit once the verifier is up, and as part of "prove".
 */
type CoverageRun = {
  fp: string;
  units: Unit[];
  fallback: string;
  /** Compile/type errors, per unit key; `""` for the assumption. */
  errors: Record<string, string>;
  domain: Query;
  /** isSatisfiable(A && fallback): does the fallback ever fire? */
  gap: Query;
  /** isSatisfiable(A && fallback && union): fallback against every explicit unit. */
  disjoint: Query;
  /** isAlwaysTrue(!A || union || fallback): is the translation total on the domain? */
  exhaustive: Query;
  done: boolean;
  fatal?: string;
};

type EngineState = "idle" | "loading" | "ready" | "failed";

/** Quiet period after an edit before coverage is re-checked. */
const COVERAGE_DEBOUNCE_MS = 700;

type ProofRun = {
  fp: string;
  units: Unit[];
  /** Compile/type errors, per unit key; `""` for the assumption. */
  errors: Record<string, string>;
  domain: Query;
  reach: Record<string, Query>;
  pairs: Record<string, Query>;
  done: boolean;
  /** Set when the engine itself couldn't run; nothing in this run is a result. */
  fatal?: string;
};

type TranslationRow = { event: ConcreteEvent; result: Classification | { kind: "engine-error"; error: string } };
type TranslationRun = {
  fp: string;
  rows: TranslationRow[];
  units: Unit[];
  fallback: string;
  done: boolean;
  fatal?: string;
};

const pairKey = (a: Unit, b: Unit) => `${a.key}|${b.key}`;

const DEFAULT = unitExamples[0];

let engineLoaded = false;

function describeEngineError(e: unknown): string {
  if (e instanceof EngineUnavailableError) return `couldn't load the verifier — ${e.message}`;
  return e instanceof Error ? e.message : String(e);
}

function optionsFor(w: Workbench): VerifyOptions {
  return {
    variables: w.schema,
    unknowns: "",
    timeoutMs: Math.max(1, Math.round(w.timeoutSec * 1000)),
    unrollLimit: Math.max(0, Math.round(w.unroll)),
  };
}

/** Glyph + word for a cell; monochrome except overlaps and errors. */
function pairLook(
  v: ProofVerdict | null,
  diagonal: boolean,
  fallback = false,
): { glyph: string; word: string; tone: string } {
  if (v === null) return { glyph: "·", word: "pending", tone: "text-muted" };
  if (v.kind === "error") return { glyph: "!", word: "error", tone: "text-red-700" };
  if (v.kind === "not-proven") return { glyph: "?", word: "not proven", tone: "text-amber-700" };
  if (diagonal && fallback) {
    // An unreachable fallback isn't a bug: the explicit units already cover the domain.
    return v.kind === "refuted"
      ? { glyph: "◆", word: "reachable", tone: "text-foreground" }
      : { glyph: "∅", word: "unreachable", tone: "text-foreground" };
  }
  if (diagonal) {
    return v.kind === "refuted"
      ? { glyph: "◆", word: "reachable", tone: "text-foreground" }
      : { glyph: "∅", word: "vacuous", tone: "text-amber-700" };
  }
  return v.kind === "proved"
    ? { glyph: "⊥", word: "disjoint", tone: "text-foreground" }
    : { glyph: "∩", word: "overlap", tone: "text-red-700" };
}

export default function UnitsTool() {
  const [initial] = useState<Workbench>(() => workbenchFrom(DEFAULT));
  const [w, setW] = useState<Workbench>(initial);
  /** The example last loaded, highlighted until the workbench is edited. */
  const [loaded, setLoaded] = useState<{ id: string; w: Workbench } | null>({ id: DEFAULT.id, w: initial });
  const [phase, setPhase] = useState<Phase | null>(null);
  const [proof, setProof] = useState<ProofRun | null>(null);
  const [translation, setTranslation] = useState<TranslationRun | null>(null);
  const [coverage, setCoverage] = useState<CoverageRun | null>(null);
  const [engine, setEngine] = useState<EngineState>(() => (engineLoaded ? "ready" : "idle"));
  const [engineError, setEngineError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  const busy = useRef(false);
  /** Latest workbench, for the debounced coverage run. */
  const wRef = useRef(w);
  /** Bumped to start or cancel a coverage run; a run only publishes while it holds the latest value. */
  const coverageGen = useRef(0);
  /** Fingerprint the latest coverage run was started for. */
  const coverageFor = useRef<string | null>(null);

  useEffect(() => {
    wRef.current = w;
  }, [w]);

  useEffect(() => {
    const shared = new URLSearchParams(window.location.search).get("w");
    const decoded = shared ? decodeWorkbench(shared) : null;
    if (decoded) setW(decoded);
  }, []);

  const { fields, errors: schemaErrors } = useMemo(() => parseSchema(w.schema), [w.schema]);
  const issues = useMemo(() => configIssues(w), [w]);
  const blocking = issues.filter((i) => i.severity === "error");
  const proofFp = proofFingerprint(w);
  const translationFp = translationFingerprint(w);
  const proofStale = proof !== null && proof.fp !== proofFp;
  const translationStale = translation !== null && translation.fp !== translationFp;

  const update = (patch: Partial<Workbench>) => setW((prev) => ({ ...prev, ...patch }));
  const updateUnit = (key: string, patch: Partial<Unit>) =>
    setW((prev) => ({ ...prev, units: prev.units.map((u) => (u.key === key ? { ...u, ...patch } : u)) }));
  const updateEvent = (key: string, field: string, literal: string) =>
    setW((prev) => ({
      ...prev,
      events: prev.events.map((e) => (e.key === key ? { ...e, values: { ...e.values, [field]: literal } } : e)),
    }));

  async function ensureEngine() {
    if (!engineLoaded) {
      setEngine("loading");
      setEngineError(null);
      try {
        await loadEngine((p) => setPhase(p));
      } catch (e) {
        setEngine("failed");
        setEngineError(describeEngineError(e));
        throw e;
      }
      engineLoaded = true;
    }
    setEngine("ready");
  }

  /** Starts the verifier without waiting for a click, so coverage can be checked as soon as it's up. */
  function bootEngine() {
    if (busy.current) return;
    busy.current = true;
    ensureEngine()
      .catch(() => {})
      .finally(() => {
        setPhase(null);
        busy.current = false;
      });
  }

  useEffect(() => {
    bootEngine();
    // Once, on mount; loadEngine is idempotent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * The fallback's coverage questions for one snapshot: compile everything,
   * then is the domain non-empty, does the fallback fire, is it disjoint
   * from the explicit units, and is the translation total. A newer run (or an
   * edit) bumps the generation; this one then stops asking and never
   * publishes again, so an old result can't land on edited input.
   */
  async function runCoverage(snapshot: Workbench) {
    const gen = ++coverageGen.current;
    const live = () => gen === coverageGen.current;
    const fp = proofFingerprint(snapshot);
    coverageFor.current = fp;
    const units = snapshot.units;
    const assumption = assumptionOf(snapshot);
    const options = optionsFor(snapshot);
    const run: CoverageRun = {
      fp,
      units,
      fallback: snapshot.fallback,
      errors: {},
      domain: { query: assumption, verdict: null },
      gap: { query: gapQuery(assumption, units), verdict: null },
      disjoint: { query: fallbackDisjointQuery(assumption, units), verdict: null },
      exhaustive: { query: exhaustiveQuery(assumption, units), verdict: null },
      done: false,
    };
    const queries = [run.gap, run.disjoint, run.exhaustive];
    const publish = () => {
      if (live()) setCoverage({ ...run, errors: { ...run.errors } });
    };
    publish();
    try {
      const sources: [string, string][] = [["", assumption], ...units.map((u) => [u.key, u.predicate] as [string, string])];
      for (const [key, src] of sources) {
        const c = await compileOnly(src, snapshot.schema);
        if (!live()) return;
        if (!c.ok) run.errors[key] = c.failure.kind === "compile" ? c.failure.error : c.failure.rootError;
        else if (!isBoolType(c.value.type)) run.errors[key] = `has type ${c.value.type}, not bool`;
      }
      const bad = Object.keys(run.errors);
      if (bad.length > 0) {
        const detail = bad
          .map((k) => `${k === "" ? "assumption" : units.find((u) => u.key === k)?.name}: ${run.errors[k]}`)
          .join("\n");
        if (run.errors[""] !== undefined) run.domain.verdict = { kind: "error", detail: run.errors[""] };
        for (const q of queries) q.verdict = { kind: "error", detail };
        return;
      }
      run.domain.verdict = readEmptiness(await checkSatisfiable(assumption, options));
      if (!live()) return;
      publish();
      if (run.domain.verdict.kind === "proved") {
        for (const q of queries) {
          q.verdict = { kind: "not-proven", detail: "not asked: the assumption is unsatisfiable, so any answer would be vacuous" };
        }
        return;
      }
      run.gap.verdict = readEmptiness(await checkSatisfiable(run.gap.query, options));
      if (!live()) return;
      publish();
      run.exhaustive.verdict = readValidity(await checkValid(run.exhaustive.query, options));
      if (!live()) return;
      publish();
      run.disjoint.verdict = readEmptiness(await checkSatisfiable(run.disjoint.query, options));
    } catch (e) {
      run.fatal = describeEngineError(e);
    } finally {
      run.done = true;
      publish();
    }
  }

  // Re-check coverage automatically: debounced after relevant edits, and as
  // soon as the verifier is up. Any edit cancels the run in flight; the
  // timer reads the latest workbench through wRef.
  useEffect(() => {
    if (coverageFor.current === proofFp) return;
    coverageGen.current++;
    coverageFor.current = null;
    if (engine !== "ready" || blocking.length > 0) return;
    const t = setTimeout(() => {
      // "prove" may have started this exact run meanwhile.
      if (coverageFor.current !== proofFingerprint(wRef.current)) void runCoverage(wRef.current);
    }, COVERAGE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [engine, proofFp, blocking.length]);

  async function prove() {
    if (busy.current || blocking.length > 0) return;
    busy.current = true;
    const snapshot = w;
    const units = snapshot.units;
    const assumption = assumptionOf(snapshot);
    const options = optionsFor(snapshot);
    const run: ProofRun = {
      fp: proofFingerprint(snapshot),
      units,
      errors: {},
      domain: { query: assumption, verdict: null },
      reach: Object.fromEntries(units.map((u) => [u.key, { query: reachQuery(assumption, u), verdict: null }])),
      pairs: {},
      done: false,
    };
    for (let i = 0; i < units.length; i++) {
      for (let j = i + 1; j < units.length; j++) {
        run.pairs[pairKey(units[i], units[j])] = { query: pairQuery(assumption, units[i], units[j]), verdict: null };
      }
    }
    const publish = () => setProof({ ...run, reach: { ...run.reach }, pairs: { ...run.pairs }, errors: { ...run.errors } });
    setSelected(null);
    publish();
    try {
      await ensureEngine();
      setPhase("proving");
      // Coverage rides along (its queries interleave with the pairs below), unless it's already current.
      if (coverageFor.current !== run.fp) void runCoverage(snapshot);

      // Every source must compile against the shared schema and be a bool.
      const sources: [string, string][] = [["", assumption], ...units.map((u) => [u.key, u.predicate] as [string, string])];
      for (const [key, src] of sources) {
        const c = await compileOnly(src, snapshot.schema);
        if (!c.ok) run.errors[key] = c.failure.kind === "compile" ? c.failure.error : c.failure.rootError;
        else if (!isBoolType(c.value.type)) run.errors[key] = `has type ${c.value.type}, not bool`;
      }
      if (run.errors[""] !== undefined) {
        run.domain.verdict = { kind: "error", detail: run.errors[""] };
        for (const q of [...Object.values(run.reach), ...Object.values(run.pairs)]) {
          q.verdict = { kind: "error", detail: "the assumption doesn't compile" };
        }
        return;
      }
      for (const u of units) {
        if (run.errors[u.key] !== undefined) run.reach[u.key].verdict = { kind: "error", detail: run.errors[u.key] };
      }
      for (let i = 0; i < units.length; i++) {
        for (let j = i + 1; j < units.length; j++) {
          const bad = [units[i], units[j]].filter((u) => run.errors[u.key] !== undefined);
          if (bad.length) {
            run.pairs[pairKey(units[i], units[j])].verdict = {
              kind: "error",
              detail: bad.map((u) => `${u.name}: ${run.errors[u.key]}`).join("\n"),
            };
          }
        }
      }
      publish();

      run.domain.verdict = readEmptiness(await checkSatisfiable(assumption, options));
      publish();
      for (const u of units) {
        if (run.reach[u.key].verdict) continue;
        run.reach[u.key].verdict = readEmptiness(await checkSatisfiable(run.reach[u.key].query, options));
        publish();
      }
      for (const q of Object.values(run.pairs)) {
        if (q.verdict) continue;
        q.verdict = readEmptiness(await checkSatisfiable(q.query, options));
        publish();
      }
    } catch (e) {
      run.fatal = describeEngineError(e);
    } finally {
      run.done = true;
      publish();
      setPhase(null);
      busy.current = false;
    }
  }

  async function translate() {
    if (busy.current || blocking.length > 0) return;
    busy.current = true;
    const snapshot = w;
    const run: TranslationRun = {
      fp: translationFingerprint(snapshot),
      rows: [],
      units: snapshot.units,
      fallback: snapshot.fallback,
      done: false,
    };
    setTranslation({ ...run });
    try {
      await ensureEngine();
      setPhase("translating");
      const exprs = evaluationExprs(assumptionOf(snapshot), snapshot.units);
      for (const ev of snapshot.events) {
        const bindings = bindingsFor(fields, ev);
        const reserved = bindings.find((b) => /[\u001e\u001f]/.test(b.literal));
        let result: TranslationRow["result"];
        if (reserved) {
          result = { kind: "input-error", errors: [{ field: reserved.name, error: "reserved control character" }] };
        } else {
          const out = await evaluate(snapshot.schema, bindings, exprs);
          result = out.ok
            ? classify(out.value, snapshot.units)
            : { kind: "engine-error", error: out.failure.kind === "compile" ? out.failure.error : out.failure.rootError };
        }
        run.rows.push({ event: ev, result });
        setTranslation({ ...run, rows: [...run.rows] });
      }
    } catch (e) {
      run.fatal = describeEngineError(e);
    } finally {
      run.done = true;
      setTranslation({ ...run, rows: [...run.rows] });
      setPhase(null);
      busy.current = false;
    }
  }

  function loadWitness(witness: Record<string, string>) {
    const values: Record<string, string> = {};
    for (const f of fields) values[f.name] = witness[f.name] ?? "";
    setW((prev) => ({ ...prev, events: [...prev.events, { key: freshKey("e"), values }] }));
  }

  function applyExample(id: string) {
    const ex = unitExamples.find((e) => e.id === id);
    if (!ex) return;
    const next = workbenchFrom(ex);
    setW(next);
    setLoaded({ id: ex.id, w: next });
    setProof(null);
    setTranslation(null);
    setCoverage(null);
    setSelected(null);
  }

  function prepareShare() {
    const url = new URL(window.location.href);
    url.searchParams.set("w", encodeWorkbench(w));
    window.history.replaceState(null, "", url);
    return url.toString();
  }

  const pending = phase !== null;
  const fieldNames = fields.map((f) => f.name);

  return (
    <>
      <Toolbar hint={getTool("cel/units").hint}>
        <ShareButton prepare={prepareShare} />
        <SecondaryButton
          icon={ArrowRightLeft}
          pending={phase === "translating"}
          data-testid="units-translate"
          onClick={translate}
          disabled={pending || blocking.length > 0 || w.events.length === 0}
        >
          {phase === "translating" ? "Translating" : "Translate events"}
        </SecondaryButton>
        <PrimaryButton
          icon={ShieldCheck}
          pending={pending && phase !== "translating"}
          data-testid="units-prove"
          onClick={prove}
          disabled={pending || blocking.length > 0}
        >
          {phase && phase !== "translating" ? phaseLabel[phase] : "Prove"}
        </PrimaryButton>
      </Toolbar>

      <ToolBody>
        <MainPane>
          <div className="grid grid-cols-1 border-b border-border sm:grid-cols-2">
            <div className="border-b border-border px-5 py-4 sm:border-r sm:border-b-0">
              <label htmlFor="units-schema" className={labelClass}>
                Event schema
              </label>
              <textarea
                id="units-schema"
                data-testid="units-schema"
                value={w.schema}
                onChange={(e) => update({ schema: e.target.value })}
                spellCheck={false}
                rows={4}
                className={`mt-2 resize-y ${fieldClass}`}
              />
              <p className="mt-1 text-xs text-muted">
                <span className="font-mono">name:type</span>, one per line: the fields every event has.
              </p>
            </div>
            <div className="px-5 py-4">
              <label htmlFor="units-assumption" className={labelClass}>
                Domain assumption
              </label>
              <textarea
                id="units-assumption"
                data-testid="units-assumption"
                value={w.assumption}
                onChange={(e) => update({ assumption: e.target.value })}
                spellCheck={false}
                rows={4}
                placeholder="true"
                className={`mt-2 resize-y ${fieldClass}`}
              />
              <p className="mt-1 text-xs text-muted">A CEL condition every event in scope meets. Every proof assumes it.</p>
            </div>
          </div>

          <div className="border-b border-border px-5 py-4">
            <div className="flex items-center justify-between">
              <span className={labelClass}>Translation units</span>
              <TextButton
                icon={Plus}
                data-testid="units-add"
                onClick={() =>
                  setW((prev) => ({
                    ...prev,
                    units: [
                      ...prev.units,
                      { key: freshKey("u"), name: `unit_${prev.units.length + 1}`, predicate: "", symbol: "" },
                    ],
                  }))
                }
              >
                Add unit
              </TextButton>
            </div>
            <p className="mt-1 text-xs text-muted">Each unit: a name, the CSP event it emits, and the CEL condition that picks its events.</p>
            <ul className="mt-3 divide-y divide-border border-y border-border">
              {w.units.map((u, i) => {
                const own = issues.filter((x) => x.unit === u.key);
                return (
                  <li key={u.key} data-testid={`unit-${i}`} className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-5 shrink-0 font-mono text-xs text-muted">{i + 1}</span>
                      <input
                        aria-label="unit name"
                        value={u.name}
                        onChange={(e) => updateUnit(u.key, { name: e.target.value })}
                        spellCheck={false}
                        className={`${smallFieldClass} min-w-[8rem] flex-1`}
                      />
                      <ArrowRight size={14} strokeWidth={1.75} aria-hidden className="shrink-0 text-muted" />
                      <input
                        aria-label="CSP event"
                        value={u.symbol}
                        onChange={(e) => updateUnit(u.key, { symbol: e.target.value })}
                        spellCheck={false}
                        placeholder="csp.event"
                        className={`${smallFieldClass} min-w-[8rem] flex-1`}
                      />
                      <TextButton
                        icon={X}
                        aria-label={`remove ${u.name}`}
                        title="Remove unit"
                        onClick={() => setW((prev) => ({ ...prev, units: prev.units.filter((x) => x.key !== u.key) }))}
                      />
                    </div>
                    <div className="mt-2 pl-7 pr-6">
                      <textarea
                        aria-label={`predicate of ${u.name}`}
                        value={u.predicate}
                        onChange={(e) => updateUnit(u.key, { predicate: e.target.value })}
                        spellCheck={false}
                        rows={1}
                        placeholder="tool == 'read_file'"
                        className={`resize-y [field-sizing:content] ${fieldClass} py-1.5`}
                      />
                      {own.map((x) => (
                        <p key={x.message} className="mt-1 font-mono text-xs text-red-700">
                          {x.message}
                        </p>
                      ))}
                    </div>
                  </li>
                );
              })}
              <li data-testid="unit-fallback" className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-5 shrink-0 font-mono text-xs text-muted">{w.units.length + 1}</span>
                  <span className="min-w-[8rem] flex-1 px-2 py-1 font-mono text-sm text-muted">otherwise</span>
                  <ArrowRight size={14} strokeWidth={1.75} aria-hidden className="shrink-0 text-muted" />
                  <input
                    aria-label="fallback CSP event"
                    value={w.fallback}
                    onChange={(e) => update({ fallback: e.target.value })}
                    spellCheck={false}
                    placeholder="other"
                    className={`${smallFieldClass} min-w-[8rem] flex-1`}
                  />
                  <span className="w-[14px] shrink-0" />
                </div>
                <p className="mt-2 break-words pl-7 pr-6 font-mono text-xs text-muted">
                  Generated: !({w.units.map((u) => u.name || "?").join(" || ") || "false"}). Catches in-domain events no
                  unit matches; ambiguous events and errors never land here.
                </p>
                {issues
                  .filter((x) => x.unit === FALLBACK_KEY)
                  .map((x) => (
                    <p key={x.message} className="mt-1 pl-7 font-mono text-xs text-red-700">
                      {x.message}
                    </p>
                  ))}
              </li>
            </ul>

            {issues.filter((x) => x.unit === undefined).length > 0 && (
              <ul data-testid="units-issues" className="mt-3 space-y-1">
                {issues
                  .filter((x) => x.unit === undefined)
                  .map((x) => (
                    <li
                      key={x.message}
                      className={`font-mono text-xs ${x.severity === "error" ? "text-red-700" : "text-amber-700"}`}
                    >
                      {x.severity === "error" ? "error" : "warning"}: {x.message}
                    </li>
                  ))}
              </ul>
            )}
            {blocking.length > 0 && (
              <p className="mt-3 font-mono text-xs text-red-700">Fix the errors above to prove or translate.</p>
            )}
          </div>

          <div className="border-b border-border px-5 py-4">
            <div className="flex items-center justify-between">
              <span className={labelClass}>Sample events</span>
              <TextButton
                icon={Plus}
                data-testid="events-add"
                onClick={() =>
                  setW((prev) => ({
                    ...prev,
                    events: [
                      ...prev.events,
                      { key: freshKey("e"), values: Object.fromEntries(fields.map((f) => [f.name, ""])) },
                    ],
                  }))
                }
              >
                Add event
              </TextButton>
            </div>
            <p className="mt-1 text-xs text-muted">
              One CEL literal per field, like <span className="font-mono">&apos;read_file&apos;</span>,{" "}
              <span className="font-mono">42</span> or <span className="font-mono">[&apos;pii&apos;]</span>. Press
              Translate events to map them.
            </p>
            {schemaErrors.length > 0 && <p className="mt-2 font-mono text-xs text-red-700">Fix the schema to edit events.</p>}
            <ul className="mt-3 space-y-2">
              {w.events.map((ev, i) => (
                <li key={ev.key} data-testid={`event-${i}`} className="flex flex-wrap items-end gap-2">
                  <span className="w-5 shrink-0 pb-1.5 font-mono text-xs text-muted">e{i + 1}</span>
                  {fields.map((f) => (
                    <label key={f.name} className="min-w-[7rem] flex-1">
                      <span className="font-mono text-[11px] text-muted">
                        {f.name}:{f.type}
                      </span>
                      <input
                        value={ev.values[f.name] ?? ""}
                        onChange={(e) => updateEvent(ev.key, f.name, e.target.value)}
                        spellCheck={false}
                        className={smallFieldClass}
                      />
                    </label>
                  ))}
                  <TextButton
                    icon={X}
                    aria-label={`remove event ${i + 1}`}
                    title="Remove event"
                    className="pb-2"
                    onClick={() => setW((prev) => ({ ...prev, events: prev.events.filter((x) => x.key !== ev.key) }))}
                  />
                </li>
              ))}
            </ul>
          </div>

          <div className="px-5 py-4">
            <TextButton icon={SlidersHorizontal} onClick={() => setShowOptions((v) => !v)} aria-expanded={showOptions}>
              {showOptions ? "Hide options" : "Options"}
            </TextButton>
            {showOptions && (
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="font-mono text-xs text-muted">
                  Timeout per query (s)
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={w.timeoutSec}
                    onChange={(e) => update({ timeoutSec: Number(e.target.value) })}
                    className={`mt-1 ${smallFieldClass}`}
                  />
                </label>
                <label className="font-mono text-xs text-muted">
                  Comprehension unroll limit
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={w.unroll}
                    onChange={(e) => update({ unroll: Number(e.target.value) })}
                    className={`mt-1 ${smallFieldClass}`}
                  />
                </label>
              </div>
            )}
          </div>
        </MainPane>

        <SidePane>
          <ProofPanel
            proof={proof}
            coverage={coverage && coverage.fp === proof?.fp ? coverage : null}
            stale={proofStale}
            selected={selected}
            onSelect={setSelected}
            onLoadWitness={loadWitness}
            fields={fieldNames}
            phase={phase}
          />
          <CoveragePanel
            coverage={coverage}
            stale={coverage !== null && coverage.fp !== proofFp}
            blocked={blocking.length > 0}
            engine={engine}
            engineError={engineError}
            onRetry={bootEngine}
            proof={proof && !proofStale && proof.done && !proof.fatal ? proof : null}
            selected={selected}
            onSelect={setSelected}
            onLoadWitness={loadWitness}
            fields={fieldNames}
          />
          <TranslationPanel translation={translation} stale={translationStale} fields={fieldNames} />

          <Section title="Examples">
            <div className="flex flex-wrap gap-2">
              {unitExamples.map((ex) => (
                <Chip
                  key={ex.id}
                  data-testid={`units-example-${ex.id}`}
                  title={ex.blurb}
                  active={loaded?.id === ex.id && loaded.w === w}
                  onClick={() => applyExample(ex.id)}
                >
                  {ex.label}
                </Chip>
              ))}
            </div>
          </Section>

          <Section title="How it works" className="border-b-0">
            <div className="space-y-2 text-sm text-muted">
              <p>
                <span className="font-medium text-foreground">Prove</span> asks, for each pair of units P and Q,
                whether <Code>(A) &amp;&amp; (P) &amp;&amp; (Q)</Code> can be true, A being the domain assumption. If
                not, no event maps to both; if so, you get an example event. Anything the solver can&apos;t settle shows
                as not proven. The diagonal flags units no event can reach.
              </p>
              <p>
                <span className="font-medium text-foreground">Coverage</span> runs after every edit. The fallback is{" "}
                <Code>!(P1 || … || Pn)</Code>; the check asks whether the units leave gaps and whether every in-domain
                event lands in a unit or the fallback. A predicate that errors (say <Code>1000 / amount</Code> at 0)
                is neither true nor false, so it shows up as a counterexample.
              </p>
              <p>
                <span className="font-medium text-foreground">Translate events</span> evaluates each sample event
                with CEL&apos;s runtime. Events outside the assumption aren&apos;t translated.
              </p>
              <p>
                All pairs disjoint and coverage exhaustive means every in-domain event maps to exactly one CSP event.
                Checked by Google&apos;s cel-java verifier and Z3.
              </p>
            </div>
          </Section>
        </SidePane>
      </ToolBody>
    </>
  );
}

const FB = "(otherwise)";

const showWitness = (w: Record<string, string> | undefined) =>
  w && Object.keys(w).length > 0
    ? `{${Object.entries(w)
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ")}}`
    : "an event";

type CoverageKey = "gap" | "exhaustive" | "disjoint";

/** One coverage answer in words; `glyph`/`tone` follow the matrix. */
function coverageLook(key: CoverageKey, v: ProofVerdict | null, fallback: string, domainNonEmpty: boolean) {
  if (v === null) return { glyph: "·", word: "pending", tone: "text-muted" };
  if (v.kind === "error") return { glyph: "!", word: "error — nothing proven", tone: "text-red-700" };
  if (v.kind === "not-proven") return { glyph: "?", word: "not proven", tone: "text-amber-700" };
  if (key === "gap") {
    return v.kind === "proved"
      ? { glyph: "∅", word: `cover the domain — ${fallback} never fires`, tone: "text-foreground" }
      : { glyph: "◆", word: `leave gaps — e.g. ${showWitness(v.witness)} goes to ${fallback}`, tone: "text-foreground" };
  }
  if (key === "exhaustive") {
    if (v.kind === "refuted") {
      return {
        glyph: "✕",
        word: `not exhaustive — on ${showWitness(v.witness)} neither a unit nor the fallback is true (a CEL error); the runtime reports it as an error`,
        tone: "text-red-700",
      };
    }
    return domainNonEmpty
      ? { glyph: "✓", word: "exhaustive — every in-domain event is matched by a unit or the fallback", tone: "text-foreground" }
      : { glyph: "✓", word: "exhaustive, but the domain wasn't shown non-empty", tone: "text-amber-700" };
  }
  return v.kind === "proved"
    ? { glyph: "⊥", word: "disjoint (by construction; checked)", tone: "text-foreground" }
    : { glyph: "∩", word: "overlap", tone: "text-red-700" };
}

function CoveragePanel({
  coverage,
  stale,
  blocked,
  engine,
  engineError,
  onRetry,
  proof,
  selected,
  onSelect,
  onLoadWitness,
  fields,
}: {
  coverage: CoverageRun | null;
  stale: boolean;
  blocked: boolean;
  engine: EngineState;
  engineError: string | null;
  onRetry: () => void;
  /** A finished, current pairwise run, if there is one. */
  proof: ProofRun | null;
  selected: string | null;
  onSelect: (k: string | null) => void;
  onLoadWitness: (w: Record<string, string>) => void;
  fields: string[];
}) {
  const c = coverage;
  const domainEmpty = c?.domain.verdict?.kind === "proved";
  const domainNonEmpty = c?.domain.verdict?.kind === "refuted";

  let status: { text: string; tone: string } | null = null;
  if (blocked) status = { text: "fix the errors in the inputs — nothing checked", tone: "text-red-700" };
  else if (engine === "failed") status = { text: `${engineError ?? "couldn't load the verifier"} — nothing proven`, tone: "text-red-700" };
  else if (engine !== "ready") status = { text: "loading the verifier — coverage is checked as soon as it's up", tone: "text-muted" };
  else if (c === null) status = { text: "checking shortly…", tone: "text-muted" };
  else if (stale) status = { text: "edited — re-checking automatically", tone: "text-amber-700" };
  else if (c.fatal) status = { text: `${c.fatal} — nothing proven`, tone: "text-red-700" };
  else if (!c.done) status = { text: "checking…", tone: "text-muted" };

  const rows: { key: CoverageKey; label: string; q: Query; method: "isSatisfiable" | "isAlwaysTrue" }[] = c
    ? [
        { key: "gap", label: "explicit units alone", q: c.gap, method: "isSatisfiable" },
        { key: "exhaustive", label: `with otherwise ↦ ${c.fallback}`, q: c.exhaustive, method: "isAlwaysTrue" },
        { key: "disjoint", label: "otherwise vs the units", q: c.disjoint, method: "isSatisfiable" },
      ]
    : [];

  let summary: string | null = null;
  if (c && c.done && !stale && !c.fatal && c.exhaustive.verdict?.kind === "proved" && domainNonEmpty) {
    const pairs = proof ? Object.values(proof.pairs) : null;
    if (pairs === null) {
      summary = "the translation is total on the domain; whether the explicit units overlap is the separate disjointness proof below";
    } else if (pairs.every((q) => q.verdict?.kind === "proved") && Object.keys(proof!.errors).length === 0) {
      summary = "total and unambiguous: every in-domain event is translated to exactly one CSP event";
    } else {
      summary = "total, but not every pair of units is proven disjoint — an in-domain event can still be ambiguous";
    }
  }

  const open = rows.find((r) => selected === `cov:${r.key}`);
  const fallbackName = c?.fallback ?? "";

  return (
    <div className="border-b border-border px-5 py-4" data-testid="units-coverage">
      <div className="flex min-h-5 items-center justify-between gap-4">
        <h2 className="font-mono text-xs uppercase tracking-wider text-muted">Coverage</h2>
        <span className="font-mono text-xs text-muted">checked after each edit</span>
      </div>
      {status && (
        <p data-testid="units-coverage-status" className={`mt-3 font-mono text-xs ${status.tone}`}>
          {status.text}
          {engine === "failed" && !blocked && (
            <button onClick={onRetry} className="ml-2 underline hover:text-foreground">
              retry
            </button>
          )}
        </p>
      )}
      {c && (
        <div className={`mt-3 ${stale ? "opacity-50" : ""}`}>
          {domainEmpty && (
            <p data-testid="units-coverage-vacuous" className="mb-2 font-mono text-xs text-amber-700">
              the assumption is unsatisfiable — any coverage claim would be vacuous; nothing useful is proven
            </p>
          )}
          <ul className="space-y-1.5">
            {rows.map((r) => {
              const look = coverageLook(r.key, r.q.verdict, fallbackName, domainNonEmpty);
              return (
                <li key={r.key}>
                  <button
                    data-testid={`coverage-${r.key}`}
                    data-verdict={r.q.verdict?.kind ?? "pending"}
                    onClick={() => onSelect(selected === `cov:${r.key}` ? null : `cov:${r.key}`)}
                    className={`text-left font-mono text-xs ${selected === `cov:${r.key}` ? "underline" : ""}`}
                  >
                    <span className="text-muted">{r.label}: </span>
                    <span className={look.tone}>
                      {look.glyph} {look.word}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {summary && (
            <p data-testid="units-coverage-summary" className="mt-3 font-mono text-xs">
              {summary}
            </p>
          )}
          {open && (
            <QueryDetail
              title={open.label}
              q={open.q}
              diagonal={false}
              method={open.method}
              words={coverageLook(open.key, open.q.verdict, fallbackName, domainNonEmpty)}
              fields={fields}
              onLoadWitness={onLoadWitness}
            />
          )}
        </div>
      )}
    </div>
  );
}

function ProofPanel({
  proof,
  coverage,
  stale,
  selected,
  onSelect,
  onLoadWitness,
  fields,
  phase,
}: {
  proof: ProofRun | null;
  /** The coverage run for the same inputs, if any: it supplies the fallback's row. */
  coverage: CoverageRun | null;
  stale: boolean;
  selected: string | null;
  onSelect: (k: string | null) => void;
  onLoadWitness: (w: Record<string, string>) => void;
  fields: string[];
  phase: Phase | null;
}) {
  const units = proof?.units ?? [];
  const cell = (i: number, j: number): Query | undefined => {
    if (!proof) return undefined;
    if (i === j) return proof.reach[units[i].key];
    const [a, b] = i < j ? [units[i], units[j]] : [units[j], units[i]];
    return proof.pairs[pairKey(a, b)];
  };
  const cellKey = (i: number, j: number) => (i === j ? `r:${units[i].key}` : `p:${Math.min(i, j)}:${Math.max(i, j)}`);
  const pairs = proof ? Object.values(proof.pairs) : [];
  const count = (k: ProofVerdict["kind"]) => pairs.filter((q) => q.verdict?.kind === k).length;
  const vacuous = proof ? units.filter((u) => proof.reach[u.key]?.verdict?.kind === "proved") : [];
  const domainEmpty = proof?.domain.verdict?.kind === "proved";

  let summary: string | null = null;
  if (proof && proof.done && !stale) {
    const errors = count("error") + Object.keys(proof.errors).length;
    if (proof.fatal) summary = "verifier unavailable — nothing was proven";
    else if (proof.errors[""] !== undefined) summary = "the assumption doesn't compile — nothing was proven";
    else if (domainEmpty) summary = "the assumption is unsatisfiable: every pair is vacuously disjoint, which proves nothing";
    else if (errors > 0) summary = `not proven: ${errors} error(s)`;
    else if (pairs.length === 0) summary = "one unit: nothing to compare";
    else if (count("proved") === pairs.length) {
      summary = `all ${pairs.length} pairs proven disjoint under the assumption`;
    } else {
      summary = `${count("refuted")} overlapping, ${count("not-proven")} not proven, ${count("proved")} of ${pairs.length} pairs proven disjoint`;
    }
  }

  const fbDisjoint = coverage?.disjoint ?? null;
  const fbGap = coverage?.gap ?? null;

  let detail: { title: string; q: Query; diagonal: boolean; fallback?: boolean } | null = null;
  if (proof && selected) {
    if (selected === "domain") detail = { title: "domain assumption", q: proof.domain, diagonal: true };
    if (selected === "f:disjoint" && fbDisjoint) {
      detail = { title: "otherwise ∧ (any unit)", q: fbDisjoint, diagonal: false };
    }
    if (selected === "f:gap" && fbGap) detail = { title: "otherwise alone", q: fbGap, diagonal: true, fallback: true };
    for (let i = 0; i < units.length && !detail; i++) {
      for (let j = i; j < units.length && !detail; j++) {
        if (cellKey(i, j) === selected) {
          detail = {
            title: i === j ? `${units[i].name} alone` : `${units[i].name} ∧ ${units[j].name}`,
            q: cell(i, j)!,
            diagonal: i === j,
          };
        }
      }
    }
  }

  return (
    <div className="border-b border-border px-5 py-4" data-testid="units-proof">
      <div className="flex min-h-5 items-center justify-between gap-4">
        <h2 className="font-mono text-xs uppercase tracking-wider text-muted">Disjointness</h2>
        {phase && <span className="font-mono text-xs text-muted">{phaseLabel[phase]}</span>}
      </div>
      {proof === null ? (
        <p className="mt-3 text-sm text-muted">Press Prove to check every pair of units.</p>
      ) : (
        <div className={`mt-3 ${stale ? "opacity-50" : ""}`}>
          {stale && (
            <p data-testid="units-proof-stale" className="mb-2 font-mono text-xs text-amber-700">
              edited since this run — these results are stale; prove again
            </p>
          )}
          {summary && (
            <p data-testid="units-proof-summary" className="mb-3 font-mono text-xs">
              {summary}
            </p>
          )}
          {vacuous.length > 0 && !stale && (
            <p className="mb-3 font-mono text-xs text-amber-700">
              vacuous (no event in the domain reaches it): {vacuous.map((u) => u.name).join(", ")}
            </p>
          )}
          {proof.domain.verdict && (
            <button
              onClick={() => onSelect("domain")}
              className="mb-2 font-mono text-xs text-muted hover:text-foreground"
            >
              domain:{" "}
              {proof.domain.verdict.kind === "refuted"
                ? "non-empty"
                : proof.domain.verdict.kind === "proved"
                  ? "EMPTY"
                  : proof.domain.verdict.kind}
            </button>
          )}
          <div className="overflow-x-auto">
            <table data-testid="units-matrix" className="font-mono text-xs border-collapse">
              <thead>
                <tr>
                  <th />
                  {units.map((u, j) => (
                    <th key={u.key} className="px-1 pb-1 text-muted font-normal" title={u.name}>
                      {j + 1}
                    </th>
                  ))}
                  <th className="px-1 pb-1 text-muted font-normal" title="otherwise (generated fallback)">
                    {units.length + 1}
                  </th>
                </tr>
              </thead>
              <tbody>
                {units.map((u, i) => (
                  <tr key={u.key}>
                    <th className="pr-2 text-left text-muted font-normal whitespace-nowrap">
                      {i + 1} {u.name}
                    </th>
                    {units.map((v, j) => {
                      const look = pairLook(cell(i, j)?.verdict ?? null, i === j);
                      const k = cellKey(i, j);
                      return (
                        <td key={v.key} className="p-0">
                          <button
                            data-testid={`cell-${u.name}-${v.name}`}
                            data-verdict={look.word}
                            title={`${i === j ? u.name : `${u.name} ∧ ${v.name}`}: ${look.word}`}
                            onClick={() => onSelect(selected === k ? null : k)}
                            className={`w-7 h-7 border ${selected === k ? "border-foreground" : "border-border"} ${look.tone} ${i === j ? "bg-black/[0.03]" : ""}`}
                          >
                            {look.glyph}
                          </button>
                        </td>
                      );
                    })}
                    <FallbackCell
                      testId={`cell-${u.name}-${FB}`}
                      title={`${u.name} ∧ otherwise`}
                      q={fbDisjoint}
                      selKey="f:disjoint"
                      selected={selected}
                      onSelect={onSelect}
                    />
                  </tr>
                ))}
                <tr>
                  <th className="pr-2 text-left text-muted font-normal whitespace-nowrap">
                    {units.length + 1} otherwise
                  </th>
                  {units.map((v) => (
                    <FallbackCell
                      key={v.key}
                      testId={`cell-${FB}-${v.name}`}
                      title={`otherwise ∧ ${v.name}`}
                      q={fbDisjoint}
                      selKey="f:disjoint"
                      selected={selected}
                      onSelect={onSelect}
                    />
                  ))}
                  <FallbackCell
                    testId={`cell-${FB}-${FB}`}
                    title="otherwise alone"
                    q={fbGap}
                    selKey="f:gap"
                    selected={selected}
                    onSelect={onSelect}
                    diagonal
                  />
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 font-mono text-[11px] text-muted">
            ⊥ disjoint (proved) · ∩ overlap (witness) · ? not proven · ! error · diagonal: ◆ reachable, ∅ vacuous ·
            otherwise: the generated fallback, checked against all units in one query (from the coverage check)
          </p>
          {detail && (
            <QueryDetail {...detail} method="isSatisfiable" fields={fields} onLoadWitness={onLoadWitness} />
          )}
          {proof.fatal && <p className="mt-3 font-mono text-xs text-red-700">{proof.fatal}</p>}
        </div>
      )}
    </div>
  );
}

function FallbackCell({
  testId,
  title,
  q,
  selKey,
  selected,
  onSelect,
  diagonal = false,
}: {
  testId: string;
  title: string;
  q: Query | null;
  selKey: string;
  selected: string | null;
  onSelect: (k: string | null) => void;
  diagonal?: boolean;
}) {
  const look = pairLook(q?.verdict ?? null, diagonal, true);
  return (
    <td className="p-0">
      <button
        data-testid={testId}
        data-verdict={look.word}
        title={`${title}: ${look.word}`}
        disabled={q === null}
        onClick={() => onSelect(selected === selKey ? null : selKey)}
        className={`w-7 h-7 border border-dashed ${selected === selKey ? "border-foreground" : "border-border"} ${look.tone} ${diagonal ? "bg-black/[0.03]" : ""}`}
      >
        {look.glyph}
      </button>
    </td>
  );
}

function QueryDetail({
  title,
  q,
  diagonal,
  fallback = false,
  method,
  words,
  fields,
  onLoadWitness,
}: {
  title: string;
  q: Query;
  diagonal: boolean;
  fallback?: boolean;
  method: "isSatisfiable" | "isAlwaysTrue";
  /** Overrides the cell wording, for the coverage questions. */
  words?: { glyph: string; word: string; tone: string };
  fields: string[];
  onLoadWitness: (w: Record<string, string>) => void;
}) {
  const v = q.verdict;
  const look = words ?? pairLook(v, diagonal, fallback);
  const witness = v && (v.kind === "refuted" || v.kind === "not-proven") ? v.witness : undefined;
  return (
    <div data-testid="units-detail" className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="font-mono text-xs">{title}</span>
        <span className={`font-mono text-xs ${look.tone}`}>
          {look.glyph} {look.word}
        </span>
      </div>
      <span className="mt-3 block font-mono text-[11px] tracking-wider text-muted">{method}</span>
      <pre className="mt-1 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">{q.query}</pre>
      {v && (
        <>
          <span className="mt-3 block font-mono text-[11px] tracking-wider text-muted">VERIFIER SAID</span>
          <pre className="mt-1 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">{v.detail}</pre>
        </>
      )}
      {witness && Object.keys(witness).length > 0 && (
        <button
          data-testid="units-load-witness"
          onClick={() => onLoadWitness(witness)}
          className="mt-3 font-mono text-xs border border-border px-2 py-1 text-muted hover:border-muted hover:text-foreground"
        >
          add {method === "isAlwaysTrue" ? "counterexample" : "witness"} as a concrete event
        </button>
      )}
      {witness && Object.keys(witness).length > 0 && fields.some((f) => !(f in witness)) && (
        <p className="mt-2 font-mono text-xs text-muted">
          free in the witness (the query doesn&apos;t constrain them; fill in any value):{" "}
          {fields.filter((f) => !(f in witness)).join(", ")}
        </p>
      )}
    </div>
  );
}

function TranslationPanel({
  translation,
  stale,
  fields,
}: {
  translation: TranslationRun | null;
  stale: boolean;
  fields: string[];
}) {
  const rows = translation?.rows ?? [];
  const trace: string[] = [];
  let traceBroken: string | null = null;
  rows.forEach((r, i) => {
    if (r.result.kind === "mapped") trace.push(r.result.unit.symbol);
    else if (r.result.kind === "fallback") trace.push(translation!.fallback);
    else if (traceBroken === null) {
      traceBroken = `e${i + 1} is ${
        r.result.kind === "ambiguous" ? "ambiguous" : r.result.kind === "outside-domain" ? "outside the domain" : "an error"
      }`;
    }
  });

  return (
    <div className="border-b border-border px-5 py-4" data-testid="units-translation">
      <h2 className="font-mono text-xs uppercase tracking-wider text-muted">Translation</h2>
      {translation === null ? (
        <p className="mt-3 text-sm text-muted">Press Translate events to map the sample events.</p>
      ) : (
        <div className={`mt-3 ${stale ? "opacity-50" : ""}`}>
          {stale && (
            <p data-testid="units-translation-stale" className="mb-2 font-mono text-xs text-amber-700">
              edited since this run — stale; translate again
            </p>
          )}
          <ol className="space-y-3">
            {rows.map((r, i) => (
              <li key={r.event.key} data-testid={`translation-${i}`} className="font-mono text-xs">
                <div className="text-muted break-words">
                  e{i + 1} {"{"}
                  {fields.map((f) => `${f}: ${r.event.values[f] ?? ""}`).join(", ")}
                  {"}"}
                </div>
                <div className="mt-0.5">
                  <ClassificationLine c={r.result} fallback={translation.fallback} />
                </div>
              </li>
            ))}
          </ol>
          {translation.fatal && <p className="mt-3 font-mono text-xs text-red-700">{translation.fatal}</p>}
          {translation.done && !translation.fatal && rows.length > 0 && (
            <p data-testid="units-trace" className="mt-4 font-mono text-xs break-words">
              {traceBroken ? `no CSP trace: ${traceBroken}` : `CSP trace ⟨${trace.join(", ")}⟩`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function ClassificationLine({ c, fallback }: { c: TranslationRow["result"]; fallback: string }) {
  const domain = (inDomain: boolean) =>
    inDomain ? null : <span className="text-amber-700"> · outside the assumption — not covered by the proofs</span>;
  switch (c.kind) {
    case "engine-error":
      return <span className="text-red-700">! verifier error: {c.error}</span>;
    case "input-error":
      return (
        <span className="text-red-700">
          ! bad input: {c.errors.map((e) => `${e.field}: ${e.error}`).join("; ")}
        </span>
      );
    case "assumption-error":
      return <span className="text-red-700">! assumption: {c.error}</span>;
    case "unit-error":
      return (
        <span className="text-red-700">
          ! {c.errors.map((e) => `${e.unit.name}: ${e.error}`).join("; ")}
          {c.matches.length > 0 && <span className="text-muted"> (also matched: {c.matches.map((u) => u.name).join(", ")})</span>}
          {domain(c.inDomain)}
        </span>
      );
    case "fallback-error":
      return <span className="text-red-700">! fallback disagrees with the units: {c.error}</span>;
    case "outside-domain":
      return (
        <span className="text-amber-700">
          ⊘ outside the assumption — not translated
          {c.matches.length > 0 && <span className="text-muted"> (would match: {c.matches.map((u) => u.name).join(", ")})</span>}
        </span>
      );
    case "fallback":
      return (
        <span>
          <span className="text-muted">→ no unit matches → otherwise →</span>{" "}
          <strong className="font-semibold">{fallback}</strong>
        </span>
      );
    case "mapped":
      return (
        <span>
          → {c.unit.name} → <strong className="font-semibold">{c.unit.symbol}</strong>
        </span>
      );
    case "ambiguous":
      return (
        <span className="text-red-700">
          ∩ ambiguous: {c.matches.map((u) => `${u.name} → ${u.symbol}`).join(", ")} (not sent to the fallback)
        </span>
      );
  }
}
