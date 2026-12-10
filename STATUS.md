# Progress ledger

Append-only. Newest entry on top. One entry per work session.

## Current state

- **Milestone:** F1 — frontend shell (**done locally**; `npm.cmd run build` green)
- **Plan status:** `PLAN.md` §2 annotated and §22 updated on 2026-12-09 for the
  frontend-only pivot; JVM milestones are paused.
- **Repo state:** **no git repository at the project root.** The owner creates it; agents
  must not run `git init`, commit, add a remote or push. The empty `.git` in the home
  directory is unrelated and must not be used.
- **Stack:** React 19 + TypeScript + Vite, static bundle in `dist/`. Previously a Kotlin/Ktor
  API, Kotlin worker and Gradle pipeline — all removed on 2026-12-09 (§22).
- **Toolchain:** Node 26.6.0 + npm 11.18.0, installed. Use `npm.cmd` (PowerShell execution
  policy). No JDK/Gradle/Docker installed and none may be installed.
- **Next action:** owner creates the GitHub repo. Then decide (a) whether to add a Pages
  deploy workflow for `dist/`, and (b) whether the backend returns per `PLAN.md` §22.

## What the repo now contains (F1)

- Vite + React 19 + TypeScript single-page app at the repo root; dependencies limited to
  React, React DOM, Vite, `@vitejs/plugin-react`, TypeScript and the React type packages.
- `src/App.tsx`: jar-or-repo input form, verdict panel, findings list, five-stage conversion
  timeline (preflight → generate → migrate → build → report).
- `src/api.ts`: input validation (`.jar` extension, 45 MB cap, `https://github.com/owner/repo`)
  plus a deterministic **simulated** `POST /preflight` stand-in, labelled as simulated in the
  UI. No network calls.
- `src/types.ts`: result/report shapes; `src/styles.css`: deliberately minimal styling.
- `npm.cmd run build` = `tsc --noEmit && vite build`; output verified with `vite preview`
  and a local HTTP fetch of the built `index.html`.

Not present: any backend endpoint, database, storage, worker, artifact download, real
`report.json`, GitHub Pages workflow, or tests beyond the typecheck.

## Open questions / decisions pending

- Repo lives inside OneDrive (`C:\Users\Will_\OneDrive\Documents\Coding\react`). Moving to a
  non-synced path is still recommended before `node_modules/`/`dist/` grow (PLAN.md §13.4).
- Tool license choice for the project itself (PLAN.md §15).
- Whether the backend is reintroduced at all, and if so whether Render still signs up
  without a card (PLAN.md §20 item 1).
- The simulated preflight must be replaced by `POST /preflight` before any result is
  described as measured (PLAN.md §1.2).

## Session log

### 2026-12-09 — frontend-only pivot (JVM stack deleted)

- Owner instructed: read `AGENTS.md`, delete all Gradle/Java work, and build a small,
  barely-styled React frontend. Owner also instructed that **the repository is created by
  the owner, not the agent**; this is recorded in `AGENTS.md`, `PLAN.md` §2/§22 and here.
- Deleted `api/`, `common/`, `pipeline/`, `worker/`, `corpus/`, `build.gradle.kts`,
  `settings.gradle.kts`, `gradle.properties` and `.github/workflows/ci.yml`. No git history
  existed, so the deletion is permanent by design.
- Added the Vite/React app (`index.html`, `vite.config.ts`, `tsconfig.json`, `package.json`,
  `src/`), a `README.md`, and rewrote `.gitignore` for Node/`dist`.
- `npm.cmd install` (React + minimal dev toolchain, no extra packages), `npm.cmd run build`
  passed, and the built page was served with `vite preview` and fetched successfully.
- Rewrote `docs/verify.md` as a stub: no §20 item applies until a backend exists.
- Replaced the JVM-flavoured `AGENTS.md` rules with frontend rules (minimal dependencies,
  no `git init`, no payment method, no JVM install).
- Not done: GitHub Pages workflow, real API wiring, UI tests.

### 2026-12-09 — M0a implementation (no local JVM)

- Owner stopped a JDK/Gradle download and asked that neither be installed. The downloaded
  tool zips and `C:\Users\Will_\Coding\tools` were removed; `java`/`gradle` remain absent and
  `JAVA_HOME` is empty.
- Temporarily initialized a git repo at the project root, then removed it (including the
  two local commits) when the owner said not to create repos without asking. No remote, no
  push, and no checkout of the project is in git now.
- Finished the M0a slice in source: scanner, entrypoint migrator, project generator,
  pipeline orchestration, worker CLI, placeholder API, fixture, unit/integration tests, CI.
  (All of this was deleted on 2026-12-09 — see the top entry.)
- Added `docs/verify.md` with every §20 item still **unverified**.
- Split M0 into M0a (entrypoint-only, CI-verified) and M0b (item/block/mixin/payload +
  `runServer`) in PLAN.md §17/§22.
- Hardened against MDK references (1.21.4-mdg template): added mandatory
  `modLoader`/`loaderVersion` to the generated `neoforge.mods.toml`, added the NeoForged
  Maven repo to `pluginManagement`, made `ConversionOptions.toolchain` actually drive
  generation/reporting, and wrapped `gradle` in `cmd /c` on Windows.
- Added tests for the dedicated-server entrypoint and for datagen/method-reference
  entrypoints; datagen/unsupported forms are now reported even when no sources exist.
- Nothing JVM-related was executed; Gradle/Kotlin/test results are unverified.

### 2026-12-09 — planning (card-free revision)

- Owner ruled out any credit card, which eliminated GCP/Cloud Run, Oracle, Fly, and
  Cloudflare R2.
- Replaced infra with a card-free stack: Render free (API), GitHub Actions (worker),
  Supabase (DB + storage), GHCR (images), Pages (web), Codespaces (dev).
- Kept Kotlin + Ktor + JVM pipeline; in-process JavaParser/TinyRemapper/Vineflower.
- Added signed Supabase uploads, Actions caching, and a public-jobs-off-by-default policy.
- Rewrote `PLAN.md`, `AGENTS.md`, `STATUS.md`.
- Next: start M0 (Gradle scaffold + preflight against the synthetic fixture).
