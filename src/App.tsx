import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  MAX_UPLOAD_BYTES,
  TARGET,
  initialStages,
  runPreflight,
  validateInput,
} from "./api";
import type { PreflightResult, StageState } from "./types";

const STEP_MS = 700;

function stateOf(index: number, runStep: number): StageState {
  if (runStep < 0) return "pending";
  if (index < runStep) return "done";
  if (index === runStep) return "running";
  return "pending";
}

export default function App() {
  const [mode, setMode] = useState<"jar" | "repo">("repo");
  const [file, setFile] = useState<File | null>(null);
  const [repoUrl, setRepoUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PreflightResult | null>(null);
  const [runStep, setRunStep] = useState(-1);

  const stages = initialStages();
  const running = runStep >= 0 && runStep < stages.length;
  const finished = runStep >= stages.length;

  useEffect(() => {
    if (runStep < 0 || runStep >= stages.length) return;
    const timer = setTimeout(() => setRunStep((step) => step + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [runStep, stages.length]);

  function switchMode(next: "jar" | "repo") {
    setMode(next);
    setError(null);
    setResult(null);
    setRunStep(-1);
  }

  async function handlePreflight(event: FormEvent) {
    event.preventDefault();
    const input = { mode, jar: file, repoUrl };
    const problem = validateInput(input);
    if (problem) {
      setError(problem);
      return;
    }

    setError(null);
    setResult(null);
    setRunStep(-1);
    setBusy(true);
    try {
      setResult(await runPreflight(input));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <header>
        <h1>Fabric → NeoForge</h1>
        <p className="muted">Target: {TARGET}</p>
      </header>

      <p className="notice">
        No backend is running yet. Preflight and conversion results below are a local
        simulation used to build and review the interface.
      </p>

      <form className="panel" onSubmit={handlePreflight}>
        <fieldset>
          <legend>Input</legend>

          <label>
            <input
              type="radio"
              name="mode"
              checked={mode === "repo"}
              onChange={() => switchMode("repo")}
            />
            GitHub repository (recommended)
          </label>

          <label>
            <input
              type="radio"
              name="mode"
              checked={mode === "jar"}
              onChange={() => switchMode("jar")}
            />
            Uploaded jar
          </label>

          {mode === "repo" ? (
            <p>
              <label htmlFor="repo-url">Repository URL</label>
              <br />
              <input
                id="repo-url"
                type="url"
                size={48}
                placeholder="https://github.com/owner/repo"
                value={repoUrl}
                onChange={(event) => setRepoUrl(event.target.value)}
              />
            </p>
          ) : (
            <p>
              <label htmlFor="jar-file">Jar file</label>
              <br />
              <input
                id="jar-file"
                type="file"
                accept=".jar"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
              <br />
              <small className="muted">
                Max {Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB.
                {file ? ` Selected: ${file.name}` : ""}
              </small>
            </p>
          )}
        </fieldset>

        <p>
          <button type="submit" disabled={busy}>
            {busy ? "Checking…" : "Run preflight"}
          </button>
        </p>

        {error ? <p className="error" role="alert">{error}</p> : null}
      </form>

      {result ? (
        <section className="panel">
          <h2>Preflight verdict</h2>
          <p>
            <strong className={`verdict verdict-${result.verdict}`}>{result.verdict}</strong>{" "}
            <span className="muted">
              ({result.unresolvedCount} unresolved, {result.dependencyCount} dependencies)
            </span>
          </p>
          <p>
            Estimated effort: {result.effortDaysMin}–{result.effortDaysMax} days.
          </p>

          <h3>Findings</h3>
          <ul className="findings">
            {result.findings.map((finding) => (
              <li key={finding.id}>
                <span className={`severity severity-${finding.severity}`}>
                  {finding.severity}
                </span>{" "}
                <strong>{finding.title}</strong>
                <br />
                {finding.detail}
              </li>
            ))}
          </ul>

          <h3>Conversion</h3>
          <p>
            <button
              type="button"
              disabled={running}
              onClick={() => setRunStep(0)}
            >
              {finished ? "Run again" : running ? "Running…" : "Run conversion"}
            </button>
          </p>

          <ol className="stages">
            {stages.map((stage, index) => {
              const state = stateOf(index, runStep);
              return (
                <li key={stage.id} className={`stage stage-${state}`}>
                  <code>[{state}]</code> {stage.label}
                </li>
              );
            })}
          </ol>

          {finished ? (
            <p>
              Tier reached: <strong>T1</strong> (compiles) — simulated, not measured. Source
              zip, patch and <code>report.json</code> would download here.
            </p>
          ) : null}
        </section>
      ) : null}

      <footer className="muted">
        <p>
          Honest scope: this is an automated porting assistant with a compatibility report,
          not a universal converter.
        </p>
      </footer>
    </main>
  );
}
