import type {
  Finding,
  PreflightInput,
  PreflightResult,
  Stage,
  Verdict,
} from "./types";

export const MAX_UPLOAD_BYTES = 45 * 1024 * 1024;
export const TARGET = "NeoForge 21.11.x / Minecraft 1.21.11";

export interface RepoRef {
  owner: string;
  repo: string;
}

/** Accepts `https://github.com/owner/repo`, with or without a trailing `.git`. */
export function parseRepoUrl(raw: string): RepoRef | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.hostname !== "github.com") return null;

  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;

  const repo = parts[1].replace(/\.git$/, "");
  if (!parts[0] || !repo) return null;

  return { owner: parts[0], repo };
}

/** Returns a human-readable problem, or `null` when the input looks valid. */
export function validateInput(input: PreflightInput): string | null {
  if (input.mode === "jar") {
    if (!input.jar) return "Choose a .jar file first.";
    if (!input.jar.name.toLowerCase().endsWith(".jar")) {
      return "Only .jar files are accepted.";
    }
    if (input.jar.size > MAX_UPLOAD_BYTES) {
      return "File is larger than the 45 MB upload limit.";
    }
    return null;
  }

  if (!input.repoUrl.trim()) return "Paste a GitHub repository URL first.";
  if (!parseRepoUrl(input.repoUrl)) {
    return "Use a public URL like https://github.com/owner/repo.";
  }
  return null;
}

export function initialStages(): Stage[] {
  return [
    { id: "preflight", label: "Preflight: read metadata, scan dependencies", state: "pending" },
    { id: "generate", label: "Generate NeoForge project skeleton", state: "pending" },
    { id: "migrate", label: "Migrate entrypoints and imports", state: "pending" },
    { id: "build", label: "Gradle build (verification tier T1)", state: "pending" },
    { id: "report", label: "Package source zip, patch and report.json", state: "pending" },
  ];
}

const INFO_FINDINGS: Finding[] = [
  {
    id: "entrypoint",
    severity: "info",
    title: "Entrypoints can be rewritten",
    detail:
      "ModInitializer / ClientModInitializer map to an @Mod constructor with dist checks.",
  },
  {
    id: "license",
    severity: "info",
    title: "License policy passed",
    detail: "The declared license is permissive; conversion stays in scope.",
  },
];

const WARN_FINDINGS: Finding[] = [
  {
    id: "fabric-api",
    severity: "warn",
    title: "Fabric API calls need manual mapping",
    detail:
      "A subset of Fabric API helpers has no NeoForge equivalent; those call sites are reported, not rewritten.",
  },
  {
    id: "registries",
    severity: "warn",
    title: "Registry code targets 1.21.11 names",
    detail:
      "ResourceLocation is now Identifier, and RenderType became RenderTypes in 1.21.11.",
  },
  {
    id: "mixins",
    severity: "warn",
    title: "Mixin refmaps must be rebuilt",
    detail: "Intermediary names are absent from NeoForge, so refmaps are regenerated at build time.",
  },
];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function verdictFor(unresolved: number): Verdict {
  if (unresolved === 0) return "supported";
  if (unresolved <= 2) return "partial";
  return "unsupported";
}

/**
 * Stand-in for `POST /preflight` on the Ktor API (PLAN.md §5). It validates the
 * input the same way and returns a deterministic, clearly-labelled simulation so
 * the UI can be built and reviewed before any backend exists.
 */
export async function runPreflight(input: PreflightInput): Promise<PreflightResult> {
  await new Promise((resolve) => setTimeout(resolve, 600));

  const key = input.mode === "jar" ? (input.jar?.name ?? "") : input.repoUrl;
  const seed = hash(key);

  const findings: Finding[] = [...INFO_FINDINGS];
  findings.push(WARN_FINDINGS[seed % WARN_FINDINGS.length]);

  if (seed % 3 === 0) {
    findings.push(WARN_FINDINGS[(seed + 1) % WARN_FINDINGS.length]);
  }

  const unresolved = findings.filter((f) => f.severity !== "info").length;
  const verdict = verdictFor(unresolved);
  const dependencyCount = 2 + (seed % 5);

  return {
    verdict,
    effortDaysMin: 1 + unresolved,
    effortDaysMax: 3 + unresolved * 2,
    dependencyCount,
    unresolvedCount: unresolved,
    findings,
    simulated: true,
  };
}
