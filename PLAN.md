# Fabric ⇄ NeoForge 1.21.11 Converter — Implementation Plan

**Status:** Approved plan, implementation not started (M0 is the next action)
**Created:** 2026-12-09
**Target:** Minecraft **1.21.11**, **NeoForge 21.11.x**
**Source format:** Fabric mod for 1.21.11 — uploaded `.jar` **or** GitHub repo URL
**Hard constraint:** **$0 and no credit card anywhere** in the stack.

This document is the single source of truth. A fresh session should be able to start
work from here without the original conversation. Read §0 and §21 first if you are
resuming.

---

## 0. TL;DR

Build a web app that ports Minecraft 1.21.11 mods **in both directions**: **Fabric → NeoForge**
and **NeoForge → Fabric**. Input is a `.jar` or GitHub repo; output is a Gradle project for
the other loader that is **compiled and behaviourally verified against the original build**.

Card-free stack:

- Frontend: React 19 + Vite + TypeScript → **GitHub Pages**.
- API: **Kotlin + Ktor** → **Render free web service** (Docker, no card, sleeps when idle).
- Worker: **Kotlin CLI** → **GitHub Actions** on a public repo (standard runner, no card).
- DB + storage: **Supabase free** (Postgres + Storage, no card).
- Worker image: **GHCR public** (free for public packages, no card).
- Dev environment: **Codespaces** for JVM work; local Node 26 only for the frontend.
- Cost target: **$0/month, no payment method required at any step**.

**Honest scope:** "any Fabric mod" cannot be guaranteed. The product is an automated
porting assistant with a compatibility report and a measured confidence score — not a
magic universal converter. See §1.3 and §19.

---

## 1. Product definition

### 1.1 User flow

1. User picks a **direction** (Fabric → NeoForge, the default, or NeoForge → Fabric) and
   drops a `.jar` or pastes a GitHub URL.
2. **Preflight** (≈30 s, free): validates input, detects blockers, returns a verdict
   (`supported` / `partial` / `unsupported`), effort estimate, and a dependency audit.
3. User optionally runs a **conversion** (queued job; gated by `ALLOW_PUBLIC_JOBS`, §14).
4. Live progress: stage timeline, polled logs, per-file diff with rule provenance.
5. Delivery: source zip, patch, `report.json`, `REPORT.md`, build logs, parity screenshots.
6. All artifacts expire after 24 h by default (configurable up to 7 days).

### 1.2 Definition of "converted" (verification tiers)

| Tier | Name | Meaning |
|------|------|---------|
| T0 | Parsed | Input opened, metadata read, source recovered |
| T1 | Compiles | `gradlew build` succeeds |
| T2 | Packaged | Jar builds; loader metadata validates (`neoforge.mods.toml` or `fabric.mod.json`); ATs applied |
| T3 | Server boots | Dedicated server loads mod, runs 60 s, clean `/stop`, no exceptions |
| T4 | Tested | Server GameTests pass (if mod ships any) |
| T5 | Runtime parity | Differential harness: content, NBT, and visual parity vs the original build |

Confidence score (0–100) is derived from: tier reached, unresolved item count/severity,
mixin risk score, dependency gaps, and parity deltas. **Never report a tier that was not
actually measured.** The UI must show "verified at T3" explicitly, not "works".

### 1.3 Explicit non-goals (v1)

- Guaranteed runtime equivalence for arbitrary mods.
- Kotlin/Scala mods (detected, rejected with a reason).
- Native libraries / LWJGL replacements / shader packs.
- Replacing Fabric-only dependencies (Trinkets, Polymer, Cardinal Components, etc.).
- Modpacks, public artifact gallery, redistribution of converted mods.
- Round-trip fidelity: A→B→A is best-effort and never byte-identical; the report shows what
  the return trip lost instead of claiming a lossless port.
- Client-side render-mod parity beyond the screenshot tolerance harness.

---

## 2. Locked decisions

| Decision | Choice | Rationale |
|---|---|---|
| Inputs | **Jar and repo** | Jar covers everything published; repo lane avoids decompilation loss |
| Direction | **Bidirectional (1.21.11 ⇄ 1.21.11)** — Fabric → NeoForge *and* NeoForge → Fabric | Owner request 2026-12-09; one direction-agnostic pipeline with a mirrored rule catalog (§5.6, §6) |
| Done criterion | **Full runtime parity (T5)** | Requested by owner; implemented as differential harness (§9) |
| Frontend host | **GitHub Pages** | Free, static SPA, no card; repo must be public (or GitHub Pro) |
| Backend | **Kotlin + Ktor** on **Render free** | Only card-free JVM PaaS found; ~1 s cold start, 512 MB is enough for a thin API |
| Worker | **Kotlin CLI** on **GitHub Actions** | Card-free JVM compute; 4 vCPU/16 GB public runners; 6 h/job cap |
| Database | **Supabase Postgres** | Free, no card; 500 MB; pauses after 7 days idle |
| Artifacts | **Supabase Storage** | Free, no card; 1 GB, 50 MB/file, 5 GB egress |
| Worker image | **GHCR public** | Free for public packages, no card |
| Auth | None for analyses; conversions gated | Anonymous reads are cheap; builds are gated by `ALLOW_PUBLIC_JOBS` (see §14) |
| AST engine | **JavaParser** (in-process) | Runs on the worker JVM; no npm parser |
| Plan of record | **This file** | Any deviation must be recorded in §22 |
| Repo scope (2026-12-09) | **Frontend only** — React 19 + TS + Vite | Owner asked for the JVM code to be removed; see §22 |
| Git repository | **Owner creates it**; agents never run `git init` | Owner request 2026-12-09 |

> **2026-12-09 revision (see §22):** the JVM stack is gone from the repository. `api`,
> `common`, `pipeline`, `worker`, `corpus`, the Gradle build files and `ci.yml` were deleted
> at the owner's request. The repo is now a static React frontend with a simulated preflight.
> The rows above describe the target architecture: they are **deferred, not implemented**.
> `ALLOW_PUBLIC_JOBS`, the sandbox and the storage rules still bind any future backend.


### 2.1 Card-free hosting reality (verified 2026-12-09)

Every mainstream platform that could run this workload was checked for a card requirement:

| Platform | Card required? | Verdict |
|---|---|---|
| Google Cloud Run / Cloud Run Jobs | **Yes** (billing account) | **Rejected** |
| Oracle Cloud Always Free | **Yes** (account verification) | **Rejected** |
| Fly.io | **Yes**; no free tier for new orgs | **Rejected** |
| Cloudflare R2 | **Yes** (payment method to enable, even on free allowance) | **Rejected** |
| Vercel / Netlify functions | No | Rejected: 60 s execution cap, cannot run Gradle |
| Railway | Trial credit only | Rejected |
| **Render free web service** | **No** (per Render's own 2026 guide) | **Chosen for the API** |
| **GitHub Actions, public repo** | **No** | **Chosen for the worker** |
| **Supabase free** | **No** | **Chosen for DB + storage** |
| **GitHub Pages / GHCR public / Codespaces** | **No** | **Chosen for web, images, dev** |
| Cloudflare Workers / D1 | No | Fallback API only if Render demands a card (would force a TS API) |

**"Absolutely free" means $0 billed with no payment method on file.** That constraint is
what forces GitHub Actions to be the compute layer.

**Fallback if Render requires a card at signup:** move the API to Cloudflare Workers
(TypeScript, no card, no sleep) and keep the JVM worker in Actions. Record the change in
§22 before implementing it.

---

## 3. Verified platform facts (do not re-derive)

Checked 2026-12-09 against Neoforged news, the 1.21.11 MDK repo, and provider docs.

- **NeoForge 21.11** targets MC **1.21.11**; first beta `21.11.0-beta` published 2025-12-09.
  Resolve the latest stable `21.11.x` from Maven metadata at job time — do not hardcode.
- **ModDevGradle `2.0.149`**, **Gradle 9.2.1**, **Java 21**, **Parchment** for 1.21.11.
  Template: `NeoForgeMDKs/MDK-1.21.11-ModDevGradle`.
- **1.21.11 renamed `ResourceLocation` → `Identifier`** in Mojang official names.
- **Fabric discontinued Yarn** and adopted Mojang official names, so source-level names
  now largely match. Mapping work is mostly jar-lane only.
- 1.21.11 is the **last `1.21.x`** before year-based versions (26.1+); it is a stable target.
- 1.21.11 changes to account for: `RenderType` → **`RenderTypes`**, `BakedQuad` no longer
  `int[]` (explicit vertex data, `BakedColors`, `bakedNormals`, `ModelBaker.PartCache`),
  **JSpecify** nullability (`org.jspecify.annotations.Nullable`, `@NullMarked`), model JSON
  `light_emission` replaces `block_light`/`sky_light`.
- Porting primer: `github.com/neoforged/.github/blob/main/primers/1.21.11/index.md`.
- Minecraft is still **obfuscated** in 1.21.11 → jar lane must remap intermediary → official.
- **Render free:** 512 MB, 0.1 CPU (shared), 750 instance-hours/month per workspace, sleeps
  after 15 min idle (~1 min wake), 500 build minutes/month, free Docker deploys.
- **GitHub Actions public repos:** standard runners free and unlimited (no minute cap),
  4 vCPU / 16 GB on public repos, 6 h per job, 20 concurrent jobs, 10 GB cache per repo.
- **Supabase free:** 500 MB Postgres, 1 GB storage, 50 MB max file, 5 GB egress, 2 projects,
  project pauses after 7 days without a database request, **no card**.
- **GitHub Pages / GHCR public:** free, no card. GHCR is free for public packages.
- **Codespaces:** 120 core-hours (60 h on 2-core) and 15 GB storage/month free, no card.
- **Supabase direct DB connections are IPv6-only**; Render needs the **Supavisor pooler
  (IPv4, port 6543)**. Use the pooled connection string.

---

## 4. Architecture

```mermaid
flowchart LR
  B[React on GitHub Pages] -->|1. request signed upload| A[Ktor API on Render free]
  A -->|2. signed upload URL| B
  B -->|3. PUT jar| S[(Supabase Storage)]
  A -->|4. repository_dispatch jobId| G[GitHub Actions]
  G -->|5. download input| S
  G -->|6. run worker in --network none container| W[Kotlin worker]
  W -->|7. compile / verify / package| W
  W -->|8. status + artifacts| D[(Supabase Postgres + Storage)]
  A -->|9. poll jobs, sign download URLs| D
  A -->|10. status JSON| B
```

The pipeline is direction-agnostic. `direction` (`fabric-to-neoforge` | `neoforge-to-fabric`)
is a required job field that selects the skeleton template (ModDevGradle vs Fabric Loom),
the rule catalog (§6) and the compatibility shim (§5.7). Stage contract, queue, sandbox,
cache key and report format are shared by both directions.

### 4.1 Trust boundaries

| Zone | Contents | Trust level |
|---|---|---|
| Browser | public SPA, no secrets | untrusted |
| API | quota-limited, never executes mod code | trusted code, untrusted input (blob never passes through it) |
| Actions runner | runs arbitrary Gradle builds | untrusted workload; isolated container, no secrets, no egress |
| Data | Postgres, Storage | trusted, least-privilege credentials |

The API **must never** extract, decompile, or build an uploaded mod. The browser uploads
directly to Supabase Storage with a signed URL; the API only records the object key and
dispatches the job.

### 4.2 Components

- `apps/web` — React SPA (local Node 26, npm workspaces).
- `api/` — Ktor module: REST, quota, signed upload/download URLs, job dispatch, status.
- `worker/` — Kotlin CLI, one job per Actions run.
- `pipeline/` — Kotlin library: all conversion stages (in-process remap/decompile/AST).
- `rules/` — versioned rule catalog + golden tests.
- `shim/` — `fabric-compat` Java sources copied into output projects.
- `common/` — shared DTOs (kotlinx.serialization).
- `corpus/` — pinned test mods (synthetic + real OSS) with expected outcomes.
- `.github/workflows/` — `image.yml`, `convert.yml`, `deploy-api.yml` (if needed),
  `pages.yml`, `keepalive.yml`, `cleanup.yml`, `corpus.yml`.

---

## 5. Conversion pipeline

### 5.1 State machine

```
queued → dispatched → running(preflight → normalizing → generating → migrating → compiling → verifying → packaging) → done
                        ↘ failed / rejected / cancelled (from any state)
```

The API inserts `queued`, dispatches, and the workflow flips the row to `dispatched`/`running`.
Each stage writes a `job_steps` row and a log chunk. Jobs are idempotent by
`(input_sha256, target, pipeline_version)`; a cache hit short-circuits to `packaging` with a
`cached` flag in the report.

### 5.2 Stage contract table

| Stage | In | Out | Tools | Failure policy |
|---|---|---|---|---|
| Preflight | bytes/repo URL | verdict, metadata, blockers | `fabric.mod.json` parser, ClamAV, SPDX, zip guards | `rejected` with reason (no compute spent) |
| Normalize | jar or repo | Mojmap source tree + normalized jar | Loom (repo lane), TinyRemapper (`MixinExtension`), Vineflower | `failed` if remap/decompile incomplete → report |
| Generate | source tree | NeoForge project skeleton | MDK 1.21.11 templates, mapping-io | `failed` on template mismatch |
| Migrate | project | rewritten sources | JavaParser + rule catalog + shim | continue; collect unresolved items |
| Compile | project | jar or diagnostics | `gradlew build --offline`, javac | loop (§8); cap 5 rounds |
| Verify | jar | tier + metrics | NeoForge GameTest, headless client, diff tools | degrade tier, never fake pass |
| Package | everything | zip + report + patch | zip, diff | — |

### 5.3 Preflight (≈30 s, no build)

Checks, each producing a machine-readable finding:

- Upload: ≤45 MB (Supabase hard cap is 50 MB), valid zip, ≤20k entries, ≤500 MB
  uncompressed, no zip-slip, no `..`.
- Contains `fabric.mod.json`; parse `id`, `version`, `environment`, `entrypoints`,
  `mixins`, `accessWidener`, `depends`, `recommends`, `breaks`, `jars`.
- Source MC version from `depends.minecraft` / `breaks`; reject if not 1.21.x-compatible.
- Detect nested jars (`jars`), Kotlin (`fabric-language-kotlin`), Scala, native libs,
  `fabric-loader` version, mixin count, AW `mutable` entries.
- Dependency audit: map each `depends` to a NeoForge equivalent; unknown Fabric-only
  dependency → blocker or warning with severity.
- License: read declared license, SPDX-normalize, record; if `UNKNOWN`, force private mode.
- ClamAV scan.
- Emit verdict + blockers + estimated minutes + expected max tier.

### 5.4 Normalize

**Repo lane (preferred):** shallow clone at a pinned commit, run Loom `build` in the
sandbox → Fabric jar. If the build fails, fall back to jar lane but flag "built from
decompiled source" in confidence.

**Jar lane:** take uploaded jar → remap `intermediary → official (Mojmap)` with
TinyRemapper, remapping mixin targets via `MixinExtension`; decompile with Vineflower
(readable flags, consistent indentation). Record per-class decompile failures — any
failure caps the expected tier.

If source is already official-named (1.21.11 Fabric sources), skip renaming but keep
identical downstream stages.

### 5.5 Generate skeleton

From `NeoForgeMDKs/MDK-1.21.11-ModDevGradle`:

- `settings.gradle`, `build.gradle` (`net.neoforged.moddev` `2.0.149`), `gradle.properties`
  (`minecraft_version=1.21.11`, `neo_version=<resolved 21.11.x>`, Parchment).
- `gradle/wrapper` pinned to Gradle 9.2.1 (commit the wrapper, do not fetch at job time).
- `src/main/templates/META-INF/neoforge.mods.toml` generated from `fabric.mod.json`:
  `modId`, `version`, `displayName`, `description`, `license`, `issueTrackerURL`, `logoFile`,
  `authors`, `dependencies` (NeoForge + Minecraft + converted `depends`).
  Use the MDK's exact `modLoader`/`loaderVersion` template values — do not invent them.
- Mixin configs: keep filenames, register in the toml `[[mixins]]` block, merge multiple
  Fabric configs, drop `refmap` keys (see §20 verify item).
- Access widener → `src/main/resources/META-INF/accesstransformer.cfg`; enable in Gradle
  with validation on. `mutable` entries have no AT equivalent → unresolved item.
- Resources: `assets/<modid>/**`, `data/<modid>/**` paths are unchanged; keep them.
- `pack.mcmeta` pack format for 1.21.11 — take from MDK, not guessed.

### 5.6 Migrate (codemods)

Deterministic, AST-based rewrites only (no regex on Java). Every change is attributed to a
rule ID and recorded with (file, range, rule, before/after hash) so the UI can show
provenance and the report can explain itself. JavaParser runs in-process on the worker JVM;
no external AST service and no npm parser.

The engine is shared by both directions. Every rule declares its `direction` and is never
applied across it, so `fabric-to-neoforge` and `neoforge-to-fabric` catalogs evolve
independently while the stage order below stays identical.

Order matters:

1. Structural (entrypoints, class shape, constructors).
2. Registration (registries, creative tabs, data components).
3. Events and lifecycle.
4. Networking.
5. Client-only / environment.
6. Metadata and resources (already covered in Generate; re-check here).
7. Version-specific API ports (`RenderTypes`, `BakedQuad`, JSpecify).

### 5.7 Compatibility shims

**Fabric → NeoForge:** a small, internally written, license-clean `fabric-compat` module
vendored into each output project, providing thin adapters over NeoForge for the Fabric API
surface actually used:

- Loader metadata helpers (`isModLoaded`, `getModContainer`, version queries).
- Event adapters for lifecycle/ticks/server events.
- Registry helper sugar over `DeferredRegister`.
- Networking helpers over `RegisterPayloadHandlersEvent`.
- `Identifier` convenience factories (1.21.11 target already uses `Identifier`).

**NeoForge → Fabric:** the mirror image, a `neoforge-compat` module over Fabric API. The
reverse lane is the harder one — NeoForge exposes surface Fabric has no equivalent for
(data attachments, capabilities, `DeferredRegister` semantics, event buses) — so ship only
what the corpus proves and report the rest as unresolved rather than inventing behaviour.

Rules only emit shim calls when the shim exists and is tested. A shim must never attempt to
reimplement rendering or datagen wholesale.

### 5.8 Compile-fix loop

See §8.

### 5.9 Package

`out/<modid>-<version>-<target-loader>/` containing project, `PATCH.diff` (vs decompiled
source), `REPORT.md`, `report.json`, `logs/`, plus a zip. License notice and attribution
included. Nothing is published publicly by default.

---

## 6. Rule catalog

Rules live in `rules/rules/<source>-<target>/<rule-id>.yaml`, versioned, with fixtures in
`rules/fixtures/<rule-id>/{input.java,expected.java}`.

Example shape:

```yaml
id: fabric-entrypoint-main
version: 2
applies_to: { source: "1.21.11", target: "1.21.11", loader: "neoforge-21.11" }
match: |
  class $C implements net.fabricmc.api.ModInitializer {
    public void onInitialize() { $body$; }
  }
rewrite: |
  @net.neoforged.fml.common.Mod("$MODID")
  class $C {
    public $C(net.neoforged.bus.api.IEventBus modBus, net.neoforged.fml.ModContainer container) {
      $body$;
    }
  }
confidence: high
notes: Registration calls are further rewritten by fabric-registry-* rules.
```

Starter catalog (all must have golden tests before shipping):

| Rule ID | Fabric construct | NeoForge target | Confidence |
|---|---|---|---|
| `meta-json-to-toml` | `fabric.mod.json` | `neoforge.mods.toml` | high |
| `entrypoint-main` | `ModInitializer` | `@Mod` ctor + mod bus | high |
| `entrypoint-client` | `ClientModInitializer` | `@Mod(dist=CLIENT)` / subscriber | high |
| `entrypoint-server` | `DedicatedServerModInitializer` | `@Mod(dist=DEDICATED_SERVER)` | high |
| `entrypoint-datagen` | `DataGeneratorEntrypoint` | `DataGenerator` via `GatherDataEvent` | medium |
| `env-dist` | `EnvType`, `@Environment` | `Dist`, `FMLEnvironment` | high |
| `loader-metadata` | `FabricLoader` queries | `ModList` | high |
| `registry-register` | `Registry.register` | `DeferredRegister` | medium |
| `registry-itemgroup` | `ItemGroupEvents` | `BuildCreativeModeTabContentsEvent` | high |
| `event-lifecycle` | `ServerLifecycleEvents` | `ServerStartedEvent`/`ServerStoppingEvent` | high |
| `event-tick` | `*TickEvents` | `TickEvent.*` subscribers | medium |
| `event-player` | player join/leave events | `PlayerEvent.*` | medium |
| `networking-payload` | `PayloadTypeRegistry` | `RegisterPayloadHandlersEvent` | medium |
| `networking-handler` | `ServerPlayNetworking` | `payloadRegistrar.playToServer` | medium |
| `keybind` | `KeyBindingHelper` | `RegisterKeyMappingsEvent` | high |
| `command` | `CommandRegistrationCallback` | `RegisterCommandsEvent` | high |
| `aw-to-at` | `.accesswidener` | `accesstransformer.cfg` | high |
| `mixin-config-merge` | `mixins` in fabric.mod.json | `[[mixins]]` in toml | high |
| `nullable-jspecify` | `javax.annotation.Nullable` | `org.jspecify.annotations.Nullable` | high |
| `rendertype-renames` | `RenderType.*` | `RenderTypes.*` | medium |
| `bakedquad-refactor` | `int[]` vertex access | explicit vertex fields | low |
| `data-components` | Fabric component helpers | `DataComponentMap` patches | low |
| `resource-paths` | assets/data layout | unchanged (verify) | high |
| `dependency-blockers` | Fabric-only deps | blocked/flagged | n/a |

**Reverse lane.** The same table runs mirrored for `neoforge-to-fabric`, under
`rules/rules/neoforge-fabric/`. Seed rules:

| Rule ID | NeoForge construct | Fabric target | Confidence |
|---|---|---|---|
| `meta-toml-to-json` | `neoforge.mods.toml` | `fabric.mod.json` | high |
| `entrypoint-reverse` | `@Mod` ctor + mod bus | `ModInitializer` | high |
| `deferred-register-to-registry` | `DeferredRegister` | `Registry.register` | medium |
| `event-bus-to-callbacks` | `IEventBus` subscribers | `*Events` callbacks | medium |
| `capability-to-container` | capabilities | inventory/`Component` lookups | low |
| `at-to-aw` | `accesstransformer.cfg` | `.accesswidener` | high |
| `jspecify-nullable-reverse` | `org.jspecify` nullability | `javax.annotation.Nullable` | high |

Expect the reverse lane to reach a lower tier more often: NeoForge-only concepts (data
attachments, capabilities, event buses) have no Fabric equivalent, so they are reported as
unresolved blockers rather than silently dropped.

Rules are **data-driven per (source, target)** so a future 26.1 target is a new folder,
not a refactor.

---

## 7. Compatibility shims

Applies to `fabric-compat` (Fabric → NeoForge) and its mirror `neoforge-compat`
(NeoForge → Fabric), both under `dev.f2n.compat`.

- Package: `dev.f2n.compat` (rename at repo init).
- Public API is tiny, documented, and stable; every method has a unit test.
- Never uses reflection into Minecraft internals.
- Emitted into the output project only if used; unused code is stripped to keep diffs clean.
- Licensed permissively; attribution included in output `NOTICE`.
- Tracked by a manifest so the report can list exactly which shim calls were injected.
- `neoforge-compat` ships under the same policy and only covers surface the reverse corpus
  proves; capability/data-attachment gaps are reported, never emulated by reflection.

---

## 8. Compile-fix loop

1. Run `./gradlew build --offline`; parse javac diagnostics into a normalized structure
   (file, line, symbol, kind). Gradle is a subprocess; JavaParser runs in-process.
2. Classify:

| Class | Example | Handler |
|---|---|---|
| `MISSING_SYMBOL` | `cannot find symbol: method foo()` | signature lookup → rule/LLM |
| `TYPE_MISMATCH` | `incompatible types` | mapping drift lookup |
| `ARITY` | `method cannot be applied to given types` | signature delta |
| `ABSTRACT` | `does not override abstract method` | event interface upgrade |
| `ACCESS` | `is not public` | AT generation |
| `DUPLICATE` | duplicate class | shim/collision resolution |
| `MIXIN_AP` | annotation processor failure | mixin target remap |
| `GRADLE` | configuration errors | template fix, no LLM |

3. Deterministic fixers first (rule re-apply, AT add, import fix, shim selection).
4. **Vanilla-usage oracle** — the differentiator:
   - Prebuilt index of decompiled vanilla call sites for 1.21.10 and 1.21.11 (Mojmap).
   - For an unresolved symbol, find the same call site in 1.21.10 vanilla and its 1.21.11
     counterpart; attach both snippets to the repair context.
   - Mirrors NeoForge's own documented migration workflow.
5. LLM fallback (only if deterministic fixers fail):
   - Input: file excerpt, exact diagnostic, symbol signatures, oracle snippets, rule entry.
   - Output: unified diff; applied strictly; rejected if the build worsens.
   - Caps: 3 rounds/file, global token budget per job, full prompt/response persisted for eval.
   - Provider-agnostic gateway; keys only in worker secrets (see §14).
6. Stop at 5 rounds or no improvement; mark remaining diagnostics as unresolved items.

---

## 9. Parity harness (T5)

Ground truth is the **original Fabric build**, run through the same harness on the same
Actions runner.

### 9.1 Scenarios (`pipeline/parity/scenarios/*.yaml`)

```yaml
id: join-and-place
timeout_s: 420
steps:
  - start_server
  - start_client(quickPlayMultiplayer="localhost:25565")
  - wait_world
  - screenshot("spawn")
  - command("give @s <mod_item> 1")
  - place_block_from_hotbar
  - use_item
  - command("data get block <coords>")
  - screenshot("interaction")
  - stop_client
  - stop_server
```

Determinism: superflat, seed 0, `doDaylightCycle false`, `time set noon`, clear weather,
`randomTickSpeed 0`, fixed `options.txt` (FOV 70, render distance 6, GUI scale 2,
`pauseOnLostFocus:false`), fixed JVM flags.

### 9.2 Probes

| Probe | Method | Pass |
|---|---|---|
| Content | Probe mod (one class, generated per loader) dumps registry keys, lang keys, model/recipe file lists on server start; exits | set diff empty |
| Server | `runServer`, 60 s, `/stop` | no `ERROR`, clean exit |
| GameTest | `runGameTestServer` if tests exist | all pass |
| Client | `xvfb-run` + Mesa llvmpipe, vanilla client, `--quickPlayMultiplayer`, input via `xdotool` | world reached, no crash |
| Visual | screenshot at identical coords/time | SSIM ≥ 0.98 (advisory ≥ 0.95) |
| World state | `/data get` before/after scripted action | NBT diff empty |
| Logs | compare exception/stacktrace counts | no new exception classes |

### 9.3 Environment

- Runs on the Actions runner (`ubuntu-latest`, 4 vCPU/16 GB, 14 GB SSD).
- Xvfb, Mesa llvmpipe, ImageMagick, `xdotool`, `ffmpeg` are installed in the worker image.
- `LIBGL_ALWAYS_SOFTWARE=1`, `MESA_GL_VERSION_OVERRIDE=4.5`.
- Client and server are separate processes inside the same `--network none` container,
  talking over the container's loopback (`127.0.0.1`): Docker's `none` network provides
  `lo` but no external route. Verify in M4.
- Minecraft assets are restored from the Actions cache (`~/.minecraft`, client jar,
  libraries) — never downloaded per run.
- Full parity job target: **≤ 30 min**, hard cap 45 min.

### 9.4 Reporting

`parity.json`: per-scenario pass/fail, SSIM values, NBT diffs, registry diffs, artifacts.
UI renders a gallery with side-by-side Fabric/NeoForge screenshots and heatmap overlay.
Visual probes are marked **advisory** until the corpus shows <5% flake across 3 runs.

---

## 10. Data model (Supabase Postgres)

```sql
create table jobs (
  id                 uuid primary key,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  status             text not null,          -- queued|dispatched|running|done|failed|rejected|cancelled
  stage              text,                   -- preflight|normalizing|generating|migrating|compiling|verifying|packaging
  mode               text not null,          -- analysis|build|parity
  source_kind        text not null,          -- jar|repo
  source_url         text,
  input_key          text,                   -- Storage object key
  input_sha256       text,
  input_bytes        bigint,
  mc_source          text not null default '1.21.11',
  mc_target          text not null default '1.21.11',
  loader_target      text not null default 'neoforge-21.11',
  pipeline_version   text not null,
  tier               text,                   -- T0..T5
  verdict            text,                   -- supported|partial|unsupported
  confidence         smallint,
  report             jsonb,
  error              text,
  quota_key          text,
  run_id             bigint,                 -- GitHub Actions run id
  heartbeat_at       timestamptz,
  attempt            int not null default 0,
  cache_hit          boolean not null default false
);

create table job_steps (
  job_id     uuid references jobs(id) on delete cascade,
  seq        int  not null,
  name       text not null,
  status     text not null,
  started_at timestamptz,
  ended_at   timestamptz,
  log_key    text,
  primary key (job_id, seq)
);

create table artifacts (
  job_id     uuid references jobs(id) on delete cascade,
  kind       text not null,      -- project_zip|patch|report_json|report_md|log|screenshot|parity
  object_key text not null,
  bytes      bigint not null,
  sha256     text not null,
  expires_at timestamptz not null
);

create index jobs_queue_idx on jobs (status, created_at);
```

- Connection from the API uses the **Supavisor pooler** (IPv4, port 6543).
- A scheduled `cleanup.yml` deletes expired Storage objects and expired `jobs` rows.
- Storage buckets are private; all access is through signed URLs generated by the API.

---

## 11. API contract

Base: `https://<api-host>/v1`. JSON only; no cookies; CORS allowlist = the Pages origin.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/limits` | remaining quota for caller |
| `POST` | `/uploads` | `{ filename, bytes }` → `{ objectKey, uploadUrl, token, expiresAt }` (Supabase signed upload) |
| `POST` | `/analyses` | `{ objectKey }` or `{ repoUrl }` → `{ jobId }` |
| `POST` | `/conversions` | `{ jobId }` (upgrade an analysis) or new input → `{ jobId }` |
| `GET` | `/jobs/{id}` | status, stage, tier, verdict, confidence |
| `GET` | `/jobs/{id}/steps?after=<seq>` | incremental step log (poll every 2 s) |
| `GET` | `/jobs/{id}/artifacts` | `[{ kind, url, bytes, expiresAt }]` (signed, 24 h) |
| `POST` | `/jobs/{id}/cancel` | cancel; also cancels the Actions run if `run_id` is set |
| `GET` | `/healthz` | liveness + DB ping (also used by keepalive) |

- Errors: RFC 7807 problem+json.
- Job IDs: 128-bit random; unknowable, no listing endpoint.
- Quotas (env-configurable): 5 analyses/h/IP, 2 builds/24h/IP, global monthly cap.
- Anonymous only in v1; no PII stored. IPs hashed with a rotating salt for rate limiting.
- `GET /healthz` triggers a trivial DB query so Supabase does not pause after 7 days idle.

**Upload flow:** the browser asks `/uploads` for a signed upload URL, PUTs the jar directly
to Supabase Storage, then posts the object key to `/analyses`. The API verifies
size/sha256 via a Storage HEAD request. The blob never passes through Render (keeps the
512 MB instance safe and avoids request-size limits).

---

## 12. Frontend

React 19 + TypeScript + Vite, TanStack Query, Tailwind + shadcn/ui, Monaco diff, hash router.

Routes:

| Route | Content |
|---|---|
| `/` | Dropzone + repo input, preflight result, CTA to convert, quota banner |
| `/jobs/:id` | Step timeline, polled log, cancel, downloads when done |
| `/jobs/:id/report` | Tier/confidence, unresolved items by severity, rule provenance, licensing |
| `/jobs/:id/parity` | Fabric vs NeoForge screenshots, SSIM, heatmaps, NBT/registry diffs |
| `/docs` | How it works, supported surface, limitations, license policy |
| `/about` | Contact, takedown process, source link |

UX requirements:

- Show a **"waking server"** state when the first API call exceeds ~3 s (Render cold start);
  retry automatically with backoff and a progress message.
- Preflight result should appear in <5 s after the upload completes.
- Every automated change is explainable: hover a diff hunk → rule ID + explanation.
- Unresolved items link to the exact file/line in the diff.
- Mobile usable; Lighthouse ≥ 90 on the landing page.
- No secrets; `VITE_API_URL` injected at build; Pages `base` and `404.html` fallback configured.

---

## 13. Infrastructure (card-free)

### 13.1 Deployments

| Unit | Target | Config |
|---|---|---|
| Web | GitHub Pages via Actions | `base: '/<repo>/'`, `index.html` copied to `404.html` |
| API | Render free web service (Docker) | 512 MB, `-Xmx320m`, min 0 (sleeps), keepalive optional |
| Worker | GitHub Actions `convert.yml` | `ubuntu-latest`, timeout 45 min, concurrency 1 |
| DB | Supabase Postgres | Supavisor pooler (IPv4, port 6543) |
| Storage | Supabase Storage | 1 GB, 50 MB/file, private buckets, 24 h signed URLs |
| Image | GHCR public | `ghcr.io/<owner>/f2n-worker:<sha>`, free for public packages |
| Dev | Codespaces | 60 h/month free, JDK 21 + Docker preinstalled |

### 13.2 Free-tier budget math

- Render: 750 instance h/month; one service kept awake 24/7 = ~730 h. **No second free
  service.** If keepalive is enabled, it is the only consumer.
- Supabase: 1 GB storage. A project zip is typically 1–20 MB; screenshots are capped at
  20 × 1 MB per parity job. 24 h retention keeps the bucket well under 1 GB.
- Supabase egress: 5 GB/month — artifacts only, never images or logs from Render.
- Actions: unlimited on public repos; 6 h/job hard cap; 10 GB cache/repo.
- Codespaces: 60 h/month on 2 cores — enough for backend/pipeline work at a hobby pace.
- **No card is required by any row in this table.** If a provider starts requiring one,
  the fallback in §2.1 applies.

### 13.3 Caching (the difference between usable and not)

- `actions/cache` keys:
  - `gradle-<hash of gradle.properties + wrapper>` → `~/.gradle/caches`, `~/.gradle/wrapper`.
  - `neoform-<neoVersion>` → the NeoForm/NeoForge artifacts directory.
  - `mc-assets-<mcVersion>` → `~/.minecraft/assets`, client jar, libraries.
- Restore before the job; save only when the key misses (post-job).
- `gradlew` always runs `--offline`; a missing dependency fails fast with "cache miss" and
  the job is retried once after a cache rebuild workflow (`cache.yml`).
- Total cache budget 10 GB/repo; prune old Minecraft versions.

### 13.4 Local development (keep the laptop clean)

- **JDK 21 is required for backend/pipeline work** and is not installed. Use **Codespaces**
  (free, no card, includes JDK 21 + Docker + Gradle) or install Temurin 21 locally.
- Frontend only: local Node 26 + `npm.cmd` (see gotcha below); no Java needed.
- **npm is blocked from PowerShell** because the execution policy is `Undefined`. Fix once:
  `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`. Until then use
  `npm.cmd` / `npx.cmd`.
- **Docker and WSL are not installed**; the worker runs only in Codespaces/CI.
- **Repo location caveat:** the repo lives under OneDrive
  (`C:\Users\Will_\OneDrive\Documents\Coding\react`). Move it to a non-synced path
  (e.g. `C:\Users\Will_\Coding\fabric2neoforge`) before creating many build outputs or
  large caches. Do not initialize a git repo or add a remote without the owner's approval;
  the home directory's empty `.git` is unrelated and must not be used.

### 13.5 CI (GitHub Actions)

- `pages.yml` — typecheck, test, build, deploy the web app.
- `image.yml` — build and push `f2n-worker` to GHCR on `main`.
- `convert.yml` — `repository_dispatch` (`types: [convert]`), one job per request.
- `keepalive.yml` — cron `*/10 * * * *`: `GET /healthz` (Render + Supabase stay awake).
  Optional; disable to save instance hours.
- `cleanup.yml` — cron hourly: delete expired artifacts and stale rows.
- `corpus.yml` — nightly conversion corpus on a schedule; skipped when the monthly
  conversion budget is exhausted.
- `cache.yml` — weekly warm-cache rebuild for Gradle/NeoForm/MC assets.

---

## 14. Security

Mandatory before the first public deployment:

- [ ] API never extracts or executes user content; it only records keys and dispatches.
- [ ] The **worker container runs with `--network none`** (or a host-only bridge) and has
  **no secrets in its environment**; inputs are mounted read-only from a host download.
- [ ] The Supabase service key is exposed only to the host-side upload step, never to the
  build container, never to the workflow's `run:` for the build.
- [ ] The GitHub PAT is scoped to one repo (`contents: write` for dispatch,
  `actions: write` for cancel) and stored only in Render env vars.
- [ ] `permissions: contents: read` on the workflow; `client_payload` values are passed via
  `env:` and never interpolated into shell scripts.
- [ ] Zip guards: size, entry count, compression ratio, path traversal.
- [ ] ClamAV scan before any extraction/build.
- [ ] CPU/mem/disk/time caps; `MAX_UPLOAD=45MB`; job timeout 45 min; one concurrent job.
- [ ] Signed URLs are per-object, 24 h, and unguessable.
- [ ] Rate limits + global monthly cap; Turnstile if abuse appears.
- [ ] Dependency pinning with checksums for all toolchain downloads.
- [ ] **Public-job policy:** anonymous conversions are **disabled by default**
  (`ALLOW_PUBLIC_JOBS=false`). GitHub Actions is the project's own CI compute; opening it
  to arbitrary third-party uploads at scale is an abuse/ToS risk. Default mode is
  owner-triggered or allowlisted (Modrinth project IDs). Flip the flag only after
  reviewing GitHub's Acceptable Use Policies.
- [ ] `SECURITY.md` with disclosure contact.

---

## 15. Legal and licensing

- **Mojang mappings must never be redistributed.** Generated projects fetch them via
  ModDevGradle at build time. The report must state this.
- Decompiled third-party code is a derivative work: conversion output is **private to the
  uploader** by default; no public gallery, no sharing links by default (opt-in link with
  expiry, never indexed).
- Record the input mod's license in the report; refuse public distribution for
  `UNKNOWN`/`NOASSERTION` licenses.
- Include the input mod's license text and attribution in every output zip.
- Terms of service must state: user warrants they have the right to submit the mod; the
  service is provided as-is with no warranty; takedown contact published.
- The tool's own license: choose at repo init (recommend Apache-2.0 for the pipeline,
  MIT for the web app) and record it here.

---

## 16. Repo layout and toolchain

```text
.
├── PLAN.md
├── AGENTS.md
├── STATUS.md
├── apps/
│   └── web/                 # React 19 + Vite + TS (npm workspaces)
├── api/                     # Kotlin + Ktor (Render)
├── worker/                  # Kotlin CLI + Dockerfile
├── pipeline/                # Kotlin: stages, remap, decompile, parity
├── rules/                   # YAML rules + fixtures
├── shim/                    # fabric-compat Java sources
├── common/                  # shared DTOs
├── corpus/
├── infra/
│   └── docker/
├── .github/workflows/
└── docs/
```

Pins (resolve latest patch at job time; pin per job in the report):

| Tool | Version |
|---|---|
| JDK | Temurin 21 |
| Kotlin | 2.2.x |
| Ktor | 3.x (Netty engine) |
| Gradle | 9.2.1 (wrapper committed) |
| ModDevGradle | 2.0.149+ |
| NeoForge | latest `21.11.x` |
| Parchment | latest for 1.21.11 |
| Vineflower | latest 1.x |
| TinyRemapper | latest 0.x + MixinExtension |
| JavaParser | 3.27.x |
| kotlinx.serialization | latest |
| JDBC + HikariCP + Flyway | latest |
| JUnit 5 / Testcontainers | latest |
| Node | 26.x (local) |
| React / Vite | 19 / 7.x |
| Postgres | 16 (Supabase) |

**Version resolution rule:** a `ToolchainResolver` queries Maven metadata for NeoForge,
ModDevGradle, and Parchment, validates compatibility, and records exact versions in
`report.json`. Never hardcode a version outside this table.

---

## 17. Milestones and acceptance criteria

> **2026-12-09 pause:** every JVM milestone below is paused because the JVM code was removed
> from the repo (§22). The active milestone is **F1 — frontend shell**: one page that accepts
> a jar or repo URL, shows a preflight verdict/findings and a stage timeline, backed by a
> clearly-labelled simulation until a backend exists. Acceptance: `npm.cmd run build` (typecheck
> + production bundle) passes and no result is presented as measured (PLAN.md §1.2).

Estimates assume one experienced developer.

**Prerequisite for all milestones:** JDK 21 available in **CI or a Codespace**. Do not
install a JDK/Gradle on the owner's laptop (AGENTS.md). The npm execution-policy fix is only
needed for local frontend work.

### M0 — CLI spike (1–2 weeks)

Sequenced in two parts because the JVM only runs off-machine:

- **M0a (this slice; done when CI is green):** pipeline skeleton, preflight, project
  generation, entrypoint migration, packaging, and the CLI for the synthetic
  `corpus/fixtures/basic` fixture (main + client entrypoint). Verified by
  `.github/workflows/ci.yml`: unit tests plus a real `gradle build` of the generated
  project.
- **M0b:** extend the fixture to one item, one block, one mixin and one payload; add the
  rule/shim support they need; verify `runServer` for 60 s in the worker container.

Deliverable (both parts): `gradle :worker:run --args="--input <dir> --out out/ --build"`
produces a project that builds and boots. M0a accepts a source checkout; jar input is M3.

Acceptance:
- M0a: the fixture converts end-to-end; `gradle build` of the generated project is green in
  CI; `report.json` records tier **T1** when the build ran and **T0** otherwise.
- M0b: the extended fixture (item/block/mixin/payload) converts; `gradle build` green;
  `runServer` loads the mod for 60 s and stops cleanly; report records tier **T3** and rule
  provenance.
- Every shipped rule has an input/expected test in the same change.

### M1 — Card-free backend + queue (2–3 weeks)

Acceptance:
- Signed upload → Supabase Storage → `repository_dispatch` → workflow → status → signed
  download works end to end.
- `analysis` mode returns a verdict in <30 s after upload (excluding Render cold start).
- Cancel reaches the Actions run and marks the job terminal.
- Jobs are idempotent on `(sha256, pipeline_version, target)`; cache hit path tested.
- `/healthz` keeps Supabase from pausing.

### M2 — Web UI on Pages (2 weeks)

Acceptance:
- Deployed to GitHub Pages with hash routing and `404.html` fallback.
- Upload → preflight → convert → status → diff → download on desktop and mobile.
- Cold-start UX ("waking server") implemented and tested by suspending Render.
- Lighthouse ≥ 90 on `/`; no secrets in the bundle.
- CORS verified against the Pages origin.

### M3 — Rules, shim, repair (4–6 weeks)

Acceptance:
- ≥60% of the **Tier A** corpus reaches T3.
- Every shipped rule has input/expected golden tests.
- LLM repair behind a flag; deterministic fixers handle ≥70% of diagnostics.
- Corpus nightly report tracked over time; regressions caught before merge.

### M4 — Parity harness (4–6 weeks)

Acceptance:
- Harness deterministic: 3 consecutive runs produce identical pass/fail sets.
- ≥3 corpus mods reach T5 with SSIM ≥ 0.98 and empty NBT/registry diffs.
- A full parity job completes in ≤30 min on `ubuntu-latest`.
- Screenshots and heatmaps render in the UI.

### M5 — Hardening and launch (2–3 weeks)

Acceptance:
- One full month at **$0 with no payment method** on file (screenshot the billing pages).
- Quotas enforced; public-job flag defaults off and is documented.
- Runbooks: job stuck, Render asleep, Supabase paused, Storage near 1 GB, Actions
  concurrency, PAT rotation.
- Security checklist (§14) complete; tos/privacy/takedown pages published.

### M6 — Reverse lane: NeoForge → Fabric (4–6 weeks)

Acceptance:
- `direction=neoforge-to-fabric` produces a Fabric Loom project that compiles (T1) across a
  reverse corpus of ≥5 real OSS NeoForge mods; ≥3 reach T3.
- Every reverse rule has a golden test; capability, data-attachment and event-bus constructs
  are reported as unresolved with a severity instead of being dropped or emulated.
- A Fabric → NeoForge → Fabric round-trip report is deterministic over 3 runs and lists what
  the return trip lost.
- Queue, stage contract, cache key and sandbox are unchanged; only the skeleton template,
  rule catalog and shim differ from the forward lane.

**v1 done when:** 10 real public mods converted (≥7 Fabric → NeoForge, ≥3 NeoForge → Fabric),
≥7 at T3, ≥3 at T5, $0/month, no card on file, zero state on the developer's laptop.

---

## 18. Testing and corpus

- **Synthetic fixtures (Tier 0):** written by us, MIT, one per rule family. Deterministic,
  no license risk, fast CI. Primary rule test bed.
- **Tier A:** small open-source Fabric mods (items/blocks/events/networking), permissive
  licenses only.
- **Tier B:** mixed complexity (mixins, data components, client rendering).
- **Tier C:** stress cases expected to fail (Kotlin, native libs, Fabric-only deps).
  Failure must be *clean*: correct verdict, no wasted compute.
- `corpus/mods.yaml` stores `{id, repo, commit, sha256, license, tier, expected_verdict}`.
  Jars are downloaded in CI, never committed.
- Both directions reuse the same fixtures: each synthetic fixture also declares its
  `expected_reverse` outcome, and `corpus/mods.yaml` carries a `direction` field so the
  reverse lane has its own pinned NeoForge mods.
- Test layers: rule unit tests, stage contract tests, pipeline integration (fixture jar),
  API tests (Testcontainers), worker e2e (Docker), parity determinism test.

---

## 19. Risks

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| R1 | Untrusted build escapes sandbox | Critical | `--network none`, read-only inputs, no secrets, 45-min cap |
| R2 | GitHub ToS/abuse for Actions compute | High | Public jobs off by default; owner/allowlist mode; review AUP |
| R3 | Render cold start (≈1 min) | High | "Waking server" UX, optional keepalive, retries |
| R4 | Parity harness flaky | High | Advisory tier until <5% flake; tolerance config; 3-run determinism |
| R5 | Decompilation loses semantics | High | Prefer repo lane; cap tier when decompile fails |
| R6 | Actions cache eviction / 10 GB cap | Medium | Prune old MC versions; cache-miss retry; weekly rebuild |
| R7 | Supabase 1 GB / 50 MB limits | Medium | 45 MB upload cap, 24 h retention, 20 screenshots max |
| R8 | API drift between 1.21.10/1.21.11 | Medium | Vanilla oracle, data-driven rules, porting primer |
| R9 | LLM hallucinated patches | Medium | Compile gate, diff-only application, deterministic-first |
| R10 | Legal exposure from converted code | Medium | Private outputs, license gate, no public gallery |
| R11 | NeoForge-only surface has no Fabric equivalent (capabilities, data attachments, event buses), so the reverse lane stalls | High | Report unresolved with severity; no reflection emulation; reverse corpus picks mods that avoid it |
| R12 | Bidirectional jobs collide in cache or rule lookup | Medium | `direction` is part of the cache key and the rule namespace; cross-direction regression tests |
| R11 | Provider policy change (card required) | Medium | Documented fallback (§2.1); thin infra; no proprietary storage |
| R12 | Public repo required for free Actions/Pages | Low | Accept open source; secrets never in the repo |

---

## 20. Verify-at-build-time checklist

Assumptions from planning that must be confirmed in M0/M1 and recorded in `docs/verify.md`:

1. Render free web services are still **card-free** at signup; otherwise apply the §2.1
   Cloudflare Workers fallback.
2. Render sleep threshold and wake time; keepalive cron reliability at `*/10`.
3. `ubuntu-latest` on a **public** repo reports 4 vCPU / 16 GB in the runner log.
4. Docker is available on the runner and `--network none` still allows loopback-only
   client↔server parity (fallback: host-only bridge network).
5. Supabase signed-upload flow works unauthenticated from the browser (bucket private).
6. Supabase Storage enforces 50 MB/file; confirm our 45 MB cap.
7. Supabase pauses after 7 days without DB requests; `/healthz` prevents it.
8. Supavisor pooler (port 6543, IPv4) is reachable from Render; direct 5432 is not (IPv6).
9. GitHub `repository_dispatch` + fine-grained PAT scopes (`contents: write`,
   `actions: write`) behave as expected.
10. `actions/cache` handles a ~2–4 GB Gradle/NeoForm cache within the 10 GB repo limit.
11. GHCR public image pulls from Actions with no card and no rate-limit failures.
12. Codespaces free tier provides JDK 21 + Docker; confirm the 60 h/month budget.
13. Minecraft headless client (Xvfb + llvmpipe) runs on the 4-core runner at usable speed.
14. NeoForge 21.11 mixin refmap requirements for production jars (Mixin AP on/off).
15. ModDevGradle `disableRecompilation` option name and behaviour in 2.0.149.
16. Access-transformer syntax for inner classes/records; confirm `mutable` has no equivalent.
17. `--quickPlayMultiplayer` works in 1.21.11 without a launcher shim.

---

## 21. Resume protocol (new session)

1. Read this file, then `STATUS.md` for where work stopped.
2. Do not relitigate §2. If a change is required, append an entry to §22 and update §2.
3. Work the current milestone's acceptance criteria only; do not start M(n+1).
4. Before claiming a task done: run the relevant tests, and update `STATUS.md`
   (what changed, what's next, blockers, open questions).
5. Never run an untrusted mod build outside the worker sandbox, even locally — use the
   `worker` container with `--network none` from a Codespace.
6. When you hit a §20 item, record the answer in `docs/verify.md` and update the checklist.
7. Keep all generated artifacts out of git (`out/`, `*.zip`, `.gradle/`, `node_modules/`).
8. **No payment method may be added to any provider.** If a task appears to require one,
   stop and apply the §2.1 fallback instead.
9. Java is **not** installed on the owner's laptop and must not be installed. Backend/JVM
   work happens in Codespaces or GitHub Actions only. Frontend work runs locally with
   `npm.cmd` until the execution policy is fixed.

**First action for M0:** scaffold the Gradle multi-module (`common`, `pipeline`, `worker`,
`api`) with the `ToolchainResolver`, then implement preflight against
`corpus/fixtures/basic`.

---

## 22. Change log

| Date | Change | By |
|---|---|---|
| 2026-12-09 | Initial plan (Cloud Run + Neon + R2, requires a card) | planning session |
| 2026-12-09 | **Replaced infra with a card-free stack** (Render + Actions + Supabase + GHCR); backend is Kotlin + Ktor; Actions is the worker compute; public jobs off by default; signed Supabase uploads | planning session |
| 2026-12-09 | Owner forbade installing a JDK/Gradle/Docker on the laptop. JVM verification happens only in CI/Codespaces; `api` ships a JDK `HttpServer` placeholder until Ktor lands in M1 | M0 session |
| 2026-12-09 | M0 split into M0a (entrypoint-only fixture, verified by CI) and M0b (item/block/mixin/payload + server boot), because a full fixture cannot be validated on the owner's machine | M0 session |
| 2026-12-09 | M0a's entrypoint migration uses a comment/literal-aware source scanner, not JavaParser; the AST rule catalog in §5.6 remains the M3 target | M0 session |
| 2026-12-09 | **Owner removed the JVM stack.** `api`, `common`, `pipeline`, `worker`, `corpus`, `build.gradle.kts`, `settings.gradle.kts`, `gradle.properties` and `.github/workflows/ci.yml` were deleted. The repo is now frontend-only (React 19 + TS + Vite) with a simulated preflight and stage timeline. §2 rows for backend/worker/DB/storage are deferred, not current. New milestone **F1** replaces M0 until a backend returns. | owner request / frontend session |
| 2026-12-09 | **Agents never create the git repository.** The owner initializes the repo themselves; no `git init`, commit, remote or push by an agent without explicit approval. Recorded in `AGENTS.md`, §2 and `STATUS.md`. | owner request |
