export type Verdict = "supported" | "partial" | "unsupported";

export type Severity = "info" | "warn" | "error";

export interface Finding {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
}

export interface PreflightResult {
  verdict: Verdict;
  effortDaysMin: number;
  effortDaysMax: number;
  dependencyCount: number;
  unresolvedCount: number;
  findings: Finding[];
  /** True while the repo has no real analysis backend. */
  simulated: boolean;
}

export type StageState = "pending" | "running" | "done" | "failed";

export interface Stage {
  id: string;
  label: string;
  state: StageState;
  note?: string;
}

export interface PreflightInput {
  mode: "jar" | "repo";
  jar: File | null;
  repoUrl: string;
}
