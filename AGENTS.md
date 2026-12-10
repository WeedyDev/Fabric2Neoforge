# Agent instructions

Project: Fabric → NeoForge 1.21.11 converter. **Current repo scope: frontend only**
(React 19 + TypeScript + Vite, static). The Kotlin/Gradle backend, worker and pipeline were
removed on 2026-12-09 at the owner's request — see `PLAN.md` §22 and `STATUS.md`.

**Before doing anything:**

1. Read `PLAN.md` completely. It is the source of truth, including locked decisions (§2),
   the pipeline contract (§5), and the milestone list (§17). **§22 overrides §2 where they
   conflict** until §2 is formally revised.
2. Read `STATUS.md` to see where the previous session stopped.
3. Work only the current milestone's acceptance criteria.

**Stack (card-free — do not replace without reading `PLAN.md` §2):**

- Frontend: React 19 + TypeScript + Vite, static build in `dist/`, hosted on GitHub Pages.
- No backend, database, worker or artifact storage is in this repo right now.
- Tooling: Node 26 + npm 11 installed locally. No JVM toolchain.

**Rules:**

- **Ask before changing the machine, creating repositories, or downloading anything from
  the internet.** Do not initialize a git repo, commit, add a remote/push, download files or
  toolchains, or install software without the owner's explicit approval.
  **Never run `git init` here:** the owner creates the repository themselves.
- **Do not add build tooling or dependencies that are not needed for the current task.**
  Keep the dependency list to React, React DOM, Vite, the React plugin, TypeScript and the
  React type packages unless the owner approves more.
- **Never add a payment method to any provider.** If a task appears to require one, stop.
- Do not change locked decisions (§2). To deviate, append to `PLAN.md` §22 and update §2.
- Java is not installed on the owner's laptop and **must not be installed**. Do not install a
  JDK, Gradle, Docker or WSL. If JVM work returns, it runs in GitHub Actions or a Codespace.
- `npm` is blocked by the PowerShell execution policy; use `npm.cmd`/`npx.cmd` or fix it with
  `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`.
- Keep the repo free of secrets. Never commit `node_modules/`, `dist/` or `.env` files.
- Keep the UI honest: never present simulated output as a measured result (PLAN.md §1.2).
- Never execute untrusted mod code outside a sandbox (PLAN.md §14) and keep public jobs
  off by default (`ALLOW_PUBLIC_JOBS=false`) when a backend returns.

**Definition of done for any task:** implementation + typecheck/build green + updated
`STATUS.md`.
