# Fabric → NeoForge 1.21.11 — web UI

Small React 19 + TypeScript + Vite frontend for the converter. It currently runs entirely
locally: preflight and conversion output are a clearly-labelled simulation (`src/api.ts`),
because there is no backend in this repository.

## Run

```powershell
npm.cmd install
npm.cmd run dev      # http://localhost:5173
npm.cmd run build    # typecheck + static bundle in dist/
npm.cmd run preview  # serve the built bundle
```

`npm` is blocked by the PowerShell execution policy on this machine, so use `npm.cmd`.

## Layout

| Path | Purpose |
|---|---|
| `src/App.tsx` | Single page: input form, verdict, findings, stage timeline |
| `src/api.ts` | Input validation + simulated `POST /preflight` stand-in |
| `src/types.ts` | Result/report shapes shared by the UI |
| `src/styles.css` | Deliberately minimal styling |

## State

Frontend only. The Kotlin/Gradle API, worker and pipeline were deleted on 2026-12-09 at the
owner's request; see `PLAN.md` §22 and `STATUS.md`.
