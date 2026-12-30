# 0.6 verification profiles

Based on 936b370 on v0.6-onboarding. See [profiles](docs/profiles.md). Local Windows Node 24.20.0 passed lint, typecheck, build and 94 tests, including the existing 87. A first run exposed an unsupported --json option in the new init fixture and an existing CLI test timeout during concurrent installation. The corrected focused suite and subsequent full run passed. Clean packed installs with and without optional dependencies both completed a Quick comparison. Real packaged stdio discovery returned seven tools. With --allow-verify alone and a configured script, Quick returned 0, Standard returned scripts_required and Full returned full_requires_cli.

Do not infer application coverage from Quick or extend Full to automatic screenshot checks. Only watch can maintain a live inventory across edits. Standalone checks hash every file and optionally distribute guarded reads across four workers. Repeat measurements with node validation/profiles.mjs and inspect the workflow for the exact branch head. Benchmark scripts using --project require an operator-reviewed disposable project with an existing full snapshot and running local site. Preserve original baselines. No publication, release tag, deployment or merge authorized.

# 0.6 local client integration

Continue on v0.6-onboarding. See [client setup and recovery](docs/connect.md) and SECURITY.md. Windows Node 24.20.0 passed lint, strict typecheck, build and 87 tests. Fresh installs worked with optional dependencies and refused registration without the SDK while Basic stayed usable. CLI registration timings below exclude installation, setup, human review, client restart and live verification. Each is one preview followed by one --yes command in a disposable initialized Git project. Measurements are single samples using the packed CLI via Node and PowerShell.

| Client | Preview | Both commands | Native evidence |
|---|---:|---:|---|
| Codex | 336 ms | 674 ms | Local app-server discovered seven tools, read status and baseline, denied verify |
| Antigravity | 319 ms | 666 ms | Local agy status returned the same baseline with session-only permission |
| Cursor | 312 ms | 649 ms | Configuration only |
| Claude Code | 309 ms | 657 ms | Configuration only |

All 36 application scenarios matched. In the first Phase 2 workflow, Windows Node 22 hit EBUSY during cleanup of the existing evidence timeout fixture. The lock holder was not identified. Four local Windows Node 24 repetitions passed. The fixture now awaits bounded asynchronous removal, with timeout assertions unchanged. The targeted repeat passed after this test-only adjustment. Check GitHub Actions on this exact branch head before any compatibility claim. Phase 1 run 52513051673 had three cancelled macOS jobs and was retried. No publication or merge authorized.

# 0.6 onboarding development

Based on beta.3 merge 7093ce4. See [onboarding](docs/onboarding.md). Local Windows Node 24.20.0 lint, strict typecheck, build and 76 tests passed. Clean installs worked with and without optional dependencies. The 100-file protected edit took 1,008 ms after replacing hard-link creation with exclusive creation. See [field results](docs/onboarding-validation.md). Repeat with node validation/onboarding.mjs. Full portfolio timing includes reused configuration and separate app serving. Confirm branch Actions and field measurements before release. No merge or publication authorized.

# 0.5.0-beta.3 reliability branch

Unpublished development candidate based on 8f38b1a. See [reproduction and measurements](docs/beta-3-validation.md). Windows Node 24.20.0 and npm 11.19.0 reproduced the inherited npm option issue with the published package. The local candidate installed with fresh caches and retained --ignore-scripts. The full suite passed 66 tests during development. All 36 existing fixture scenarios matched. One repeat saw Windows EPERM removing the MCP cancellation fixture. The test now waits for lock acquisition and release and uses asynchronous cleanup retries. Verify the exact branch SHA in GitHub Actions, including the Windows Node 24 packaged install step. The read-only flow exception is opt-in. Direct navigation and interactive checks remain strict. MCP cannot run visual checks. No publication, merge or live deployment is authorized.

# Beta packaging update

See [final beta acceptance](docs/beta-validation.md) for the completed CI matrices, scoped Codex repair and watch repetitions. The [independent trial](docs/independent-trial.md) remains open. Earlier entries describe historical gates.

The `unbreak-cli` registry lookup returned 404 on 2026-12-26. This does not reserve the name. The candidate is prepared at version `0.5.0-beta.1`, and the command remains `unbreak`. On Windows Node 24.20.0, frozen-lockfile install, lint, strict TypeScript, build, 60 tests and package dry run passed. A clean tarball installation ran snapshot, check and MCP initialization. A second installation without optional dependencies ran the core CLI and returned missing-MCP guidance.

pnpm regenerated the lockfile without changes because its root importer contains dependencies, not the package name or version. Check the hosted run for the exact package commit. The independent trial remains open. The scoped Codex repair passed. The earlier watch prompt failure has no confirmed cause. Do not publish, merge or create a release without approval.

# Phase 7 release candidate

Started from 897b2937ca48842e13a664bd1ccd7892d49a39f8 on phase-6-mcp. The candidate is prepared as `unbreak-cli` version `0.5.0-beta.1`. The executable remains `unbreak`. Publication requires approval and outstanding acceptance gates remain open. Windows Node 24.20.0 passed lint, strict types, build, 60 tests and 36 controlled outcomes. Clean source installation with an isolated npm link prefix passed. Fresh tarball installs with and without optional dependencies behaved as documented. Production and full dependency audits reported no known advisories. Production licenses reported MIT and ISC. See [beta evidence](docs/beta-validation.md), including the scope of the real Codex test and dependency review.

The Phase 6 hosted workflow completed all nine jobs after retries. MCP authorization now remains revoked for the server session after reviewed trust inputs change. Inventory output is sorted to avoid serialization-order differences. The original intermittent stale watch prompt remains unproven. An independent developer trial and final hosted matrix remain release gates. Do not publish, tag or merge while they remain open.

# Phase 6 development · phase-6-mcp

Started from c60f75ae121984e7ef2cdfb62c69ea0d60364384. On 2026-12-26 the Phase 5.5 workflow had eight successful jobs and a cancelled macOS Node 22 job. Its retry was queued. Check [the actual run](https://github.com/VijayKun/Unbreak/actions/runs/51942923259). The independent trial remains outstanding.

The optional SDK-backed stdio server exposes seven tools using the existing comparison engines. Startup flags establish permissions. Inspection refuses stale comparisons. Check, snapshot, scan, flows run and watch share a lock with MCP verification. Visual comparisons also use the visual lock. Client examples are untested.

Windows Node 24.20.0 passed lint, strict types, build and 57 tests. All 36 controlled outcomes also matched after the final locking change. The stdio integration exercises discovery, authorization, stale reports, prompts, concurrency and cancellation. Clean package installs with and without optional dependencies were exercised. MCP startup to tool discovery measured 701, 623, 615, 624 and 595 ms on this machine. The Phase 6 archive was about 44 kB. Hosted results for the new commit must be checked separately. The version remains 0.4.0.

# Phase 5.5 development · phase-5-5-inventory

Base 8219bca9a5a0e83e35508646aa58c4f6d0b3b4ca. Phase 4 [completed successfully](https://github.com/VijayKun/Unbreak/actions/runs/51937402678) across all nine jobs. On 2026-12-26 [Phase 5](https://github.com/VijayKun/Unbreak/actions/runs/51939140608) reached nine successes after retrying the cancelled macOS Node 26 job. The [independent trial](docs/independent-trial.md) still needs an actual participant.

- Worker-owned hash inventory, metadata and generation validation, conservative fallback and full reconciliation are active only in watch mode. Core hashing also checks high-resolution identity. Windows worker PATH lookup handles mixed case.
- Windows Node 24.20.0 passed lint, strict types, build, all 56 tests including the previous 52. The 36/36 controlled application outcomes matched before the final idle-only change. The final clean tarball installed, compared actual Vitest failures, generated a prompt and started and stopped watch. No registry publish, tag or merge.
- The [5,000-file edit target](docs/inventory-validation.md) passed at 897.5 ms median and 1,046 ms p95. Matched idle CPU fell, with higher peak RSS. The initial implementation [passed nine hosted jobs](https://github.com/VijayKun/Unbreak/actions/runs/51941394288). Check the final idle-policy commit separately. Full scans remain expensive. Preserve reconciliation and independent prompt freshness verification during future optimization. Keep the CLI at 0.4.0 until release gates close.

# Phase 5 development · phase-5-watch

Started from [a1ef8f9](https://github.com/VijayKun/Unbreak/commit/a1ef8f975f7806354889e0e6fdef615312d6992f). On 2026-12-26 the [Phase 4 matrix](https://github.com/VijayKun/Unbreak/actions/runs/51937402678) showed eight successes, including macOS Node 26. macOS Node 24 was queued at this check. See [follow-up measurements](docs/phase-4-validation.md). The independent trial has [instructions](docs/independent-trial.md) and no participant result. Keep main unchanged until the agreed gates close.

## Watch implementation

- Shared comparison, foreground directory monitoring, stable report publication, pinned baseline and session group tracking. Browser checks are opt-in. Visual verification remains manual.
- Abortable script and browser work, startup trust metadata, automatic pause on changes, repeated-write limit and periodic reconciliation. See [security limits](SECURITY.md).
- Windows Node 24.20.0 passed lint, strict type checking, production build and all 52 tests, including the original 45. The three real application fixtures matched 36/36 expected results. A clean development tarball installed and ran the Vitest swap and local prompt. Recheck the exact branch SHA in Actions before any version change. No publication or release.

# Unbreak v0.4.0 candidate

Unreleased. On 2026-12-26 the [alpha workflow](https://github.com/VijayKun/Unbreak/actions/runs/51896323432) for bf94631d47b11908e39c9669a71a6f7347af74b1 finished with success on Windows, macOS and Ubuntu for Node 22, 24 and 26 after the final retry. Local Phase 4 work overlapped the retry. Check the candidate SHA separately in Actions.

## Phase 4.1 through 4.5

- Implemented explicit Vitest JSON bindings, normalized comparison, grouped findings and local prompt generation. See [configuration](docs/configuration.md#individual-vitest-cases) and [benchmarks](docs/phase-4-validation.md).
- Windows Node 24.20.0 passed lint, strict type checking, build, 44 tests including the original 28, and the 36 application outcomes. After the local gates, bumped to 0.4.0 and repeated lint, type checking, build, tests and packaging. The installed candidate identified one new and one resolved failure with equal Vitest exits and generated a prompt.
- Check hosted results and repeat the [unaided onboarding trial](docs/phase-4.md) before considering publication. No independent trial yet. Retest the disabled performance budget on dedicated hardware. Other test runners retain script-level checks.

The [first candidate](https://github.com/VijayKun/Unbreak/actions/runs/51936905588) passed Ubuntu but rejected Vitest JSON in all three Windows jobs. Added canonical root handling for aliased paths and a regression fixture. Local lint, strict types, build, 45 tests, packaging and the installed Vitest swap passed again. Check the latest branch run for platform results.

## Historical alpha notes

Unreleased. No registry publication or release tag. Phase 3.5 started on main at d2b6376. The local runtime still reports 0.3.0.

## Current verification

- Windows, Node 24.20.0, pnpm 12.14.0. Lint, strict TypeScript and production build passed. All 28 Vitest tests passed. npm pack --dry-run including prepack contained 12 files at 26.5 kB compressed, with no reports, fixtures, browser binaries or local cache.
- All 36 controlled cases matched the expected signals across the isolated static HTML, React SPA and Next.js App Router export. The [matrix](docs/validation.md) records actual times, file counts and scope. An initial broken-build mutation also invalidated the independent syntax test. A valid throwing preflight now isolates the build failure.
- Production and fixture dependency audits reported no known advisories in their respective production graphs. The new static fixture job runs in the Ubuntu / Node 24 leg. Check the [hosted workflow](https://github.com/VijayKun/Unbreak/actions/workflows/ci.yml) for commit-specific conclusions.
- Smoke-tested onboarding and reproduced a protected-file violation and new test failure. The README includes the output and a local report recipe.

## Audit disposition

Confirmed issues included whole-file allocation, missing Git in nested projects, potential project-local executable selection on Windows, duplicate checks, overlapping config writers, unvalidated failed exit metadata, premature control checks and response buffers retained until context teardown. Addressed these in project, CLI and browser modules. No persistent memory leak was established. All runtime dependencies have consumers. Shared config writing removed duplication. Framework packages remain isolated. Scope excludes destructive actions, live accounts and unrelated projects.

## Resume

Follow AGENTS.md. Use docs/configuration.md for options and docs/validation.md for fixture commands. See ROADMAP.md for next priorities. Late pages, broad filename exclusions, same-script failures, concurrent changes, local baseline tampering and large HTML memory use remain limitations.

## Historical milestones
### Phase 3

Version 0.3.0 is unreleased. Git initialized on main for the first GitHub push. Generated reports, local baselines and compiled output stay outside version control.

## Phase 3 milestones

- Added pngjs and pixelmatch, deterministic Chromium viewport captures, explicit public routes, CSS masks and readiness, geometry and style measurements, PNG bounds and integrity checks, coarse changed regions and offline HTML.
- Added content-addressed local storage, quotas, immutable named baseline history, selective approval with run IDs, exclusive writer lock and preview-first pruning. Failed or incomplete comparisons are ineligible for approval.
- Added --interact gating for exact role/name assertions. Shared the first visual viewport with browser verification. Preserved verified HTTP failures when capture is incomplete.
- Before bumping the version, all 24 tests, lint, typecheck, build, packaging dry run and compiled CLI smoke passed. Added a dedicated tab, accordion and refused form-click test. Final Windows Node 24.20.0 run passed 25/25 tests in three suites, lint, strict TypeScript and build. Compiled CLI prints 0.3.0. Dry run packaged 12 files, 26.3 kB compressed and 82.3 kB unpacked. No screenshots, HTML or browser binaries in the tarball.
- Synthetic CLI smoke detected 7939 changed pixels per viewport after a color edit, 0.6126% desktop and 2.4119% mobile. Chromium rendered all six embedded PNGs offline. The synthetic report stays local.

## Next work

Run hosted CI and verify clean package installation. Compare rendering across OS and font sets. Consider per-route readiness beyond visible CSS, browser reuse across viewports, more precise diff regions, retention policies for old revisions and streaming HTML for large reports. No semantic classification or automatic approval. Explicit public markings and masks do not eliminate privacy risks. Test only disposable read-only applications. See README.md and SECURITY.md for configuration, limitations and trust boundaries.

## Historical notes
### Unbreak 0.2.0 development handoff

Unreleased. This checkout has no Git metadata. No push, publish or hosted CI run.

## Phase 2 verification

Windows, Node 24.20.0, pnpm 12.14.0, Playwright 1.66.1 and Chromium headless shell 1260. Biome lint, strict production and test type-check, production build and browser install from the compiled development checkout passed. The final local Vitest run passed 19 tests in two files (31.70 seconds). The earlier pnpm test run passed 16 before adding three more cases. Final npm dry run listed eight files, 15.0 kB packed. The initial Playwright download cleaned older cached Chromium and shell revision 1255. The CLI installer now sets PLAYWRIGHT_SKIP_BROWSER_GC.

The controlled application in test/browser.test.ts exercises real Chromium via compiled CLI commands. It checks missing controls, link and validation failures, HTTP 500, API failure, redirects, console errors, exceptions, prior failures, cosmetic changes, blocked cross-origin and POST traffic and synthetic secret exclusion. The CLI tests cover denied script execution, Git handling, timeout cleanup, validated metadata and protected-file evidence.

## Remaining work

Run .github/workflows/ci.yml on hosted Windows, Linux and macOS with Node 22, 24 and 26. Verify the optional npm cache bootstrap in a clean package installation. Review SECURITY.md before using private applications. Flow checks verify link destination plus GET and native invalid state only. No mutation flows or authenticated testing. The fixed observation window can miss late changes. Same-origin restrictions can affect sites with CDN assets. Investigate configurable readiness, streaming hashes and integrity guarantees. Browser and script failure matching cannot identify every change in an already failing check.

## Previous milestones
### Phase 1

Unreleased. No publish or remote push.

1. Scaffolded the strict Node TypeScript package and pnpm lockfile.
2. Implemented init, snapshot, diff, check, protect and status. See ARCHITECTURE.md for data flow and README.md for trust and CI behavior.
3. Added temporary repository tests. Windows sandbox denied taskkill and a child survived the original timeout. Added PowerShell 7 fallback and a delayed-write regression assertion.
4. Verified on Windows with Node 24.20.0, pnpm 12.14.0 and Git 2.55.0. Biome lint, TypeScript check, build and 5 Vitest tests passed. Compiled npm sample returned 0 clean, 1 after a protected edit and script failure, 2 on timeout. Repeated timeout produced no delayed file. npm pack --dry-run --ignore-scripts listed six expected files.

Next verify macOS, Linux, Node 22 and additional package managers. Test restricted Windows hosts without PowerShell 7. Investigate streaming large files, schema validation for corrupt snapshots and stronger isolation of baseline data. Script-level comparison cannot distinguish different failures in a continuing failed suite. Review SECURITY.md before running on private repositories.
Phase 2 audit: 8 tests passed locally after hardening exclusions, Git fallback, baseline validation and retained protections. CI matrix created, not run.
Browser milestone: optional Chromium, CLI wiring, JSON reporting, fixture integration and 8 browser tests passing before final review.

Phase 3 milestone: visual storage, capture, pixel comparisons, HTML reports and interactions integrated. First five visual tests passed. Added coverage for combined HTTP failures and locking before full verification.
Before version bump: all 24 tests passed. Compiled CLI detected a synthetic color change and rendered 6 embedded images offline.
Phase 3.5 audit milestone. Confirmed the starting remote commit, inspected CLI, browser, visual, report, storage and tests. Added bounded hashing, safe executable resolution on Windows, exclusive configuration writers, browser response disposal and delayed control checks. Production dependency audit reported no known vulnerabilities. Framework validation is isolated in validation/.

See [watch measurements](docs/watch-validation.md). Median burst latency reached 8.42 seconds on the large fixture. Prioritize scan cost before larger rollouts.

## v0.6 Phase 4 development candidate

Based on b1ba7ad2512a207f4c26d03270d9baf3edcfe02f. See [measurements and caveats](docs/performance.md). Development version stays 0.6.0-dev.0. CLI comparison now overlaps file opens, reuses a browser within one capture and supports opt-in compact local reports. No new permissions. Watch still owns its inventory worker. Prompt output uses a small script name allowlist and counts changed and protected paths.

Windows Node 24 local lint (informational style suggestions), strict typecheck, build, 97 tests and all 36 controlled cases passed. Clean archive installation with and without optional packages passed static snapshot and Quick. The archived field report rendered offline with 72 matching image hashes. Two local suites exercised MCP cancellation and evidence timeout cleanup without reproducing the Windows lock. Historical errors occurred during temporary directory removal. Attribution to a browser, worker or another process remains unproven. Browser fixture removal now awaits bounded retries and still throws on exhaustion.

Inspect Actions for this commit before acceptance. Phase 3 attempts 1 and 2 lacked macOS hosted runners for Node 24/26. Attempt 3 passed macOS Node 24 with 26 still queued at the time of writing. No merge, publication, tags or production changes.

## 0.6.0-beta.1 acceptance candidate

Based on 46502012dad9733f4ec854f862b4f0012bc4adc1. See [upgrade instructions](docs/rc-06.md), [clients](docs/connect.md) and [profiles](docs/profiles.md). Only the version string changed in runtime source. Windows Node 24 passed lint, strict typing, build, 97 tests and 36 scenarios. The installed package and source dependency audits reported no advisories. Local, isolated global and optional-free installations reported 0.6.0-beta.1. Archive SHA-256 8d95631019de10825b2d5d37666efb6a8989157c05cc294ddad5350b27aeb159.

Basic setup refused to overwrite a baseline. Standard distinguished a new Vitest failure from an existing one. A Vite build failure cleared after restoration. Local Codex and Antigravity returned native Quick results and prompt evidence. This was assisted validation. Check the exact SHA in Actions, review the final field results and obtain genuine independent feedback before release consideration. No publication, tag, merge or deployment.
