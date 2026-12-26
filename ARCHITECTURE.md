# Architecture

src/cli.ts owns Commander routing, configuration and snapshot persistence. The working directory defines project scope. Init uses exclusive creation. Protect writes a temporary sibling and renames it. Snapshot IDs combine epoch milliseconds and UUIDs. The newest filename sorts last.

src/project.ts discovers scripts and Git metadata, walks regular files and hashes working bytes with SHA-256. Git ls-files supplies tracked and nonignored untracked paths. Without Git the walker uses built-in exclusions only. Relative paths encode structure. Empty directories, links and permission bits are outside comparison scope.

The CLI captures files before running scripts sequentially with cross-spawn. It discards child streams and records exit codes and states. POSIX timeouts target the process group. Windows tries taskkill then PowerShell 7 tree termination. Cleanup is best effort.

Diff compares the sorted union of paths and applies current picomatch patterns. Check matches outcomes by manager and script name. Missing checks, removed protections and failures without a comparable baseline produce incomplete verification. Snapshots and configuration are mutable local data.

## Functional verification

src/browser.ts resolves the pinned Playwright package on demand. The npm runtime dependencies remain unchanged. Browser configuration is optional in the Phase 1 schema. Without --browser, core snapshot and check do not launch Chromium.

One isolated, ephemeral context visits each configured route in sequence. The engine intercepts requests, allows at most six simultaneous intercepted fetches, disables automatic redirect following and records sanitized status and event evidence. The route deadline includes inspection. Up to 20 routes, 20 API probes, 20 flows, 20 required elements per route and 100 intercepted requests per page are supported. Deadlines range from 500 to 30000 ms. API and navigation probes issue separate GETs with redirects disabled.

The observation window starts at navigation and includes 150 ms after load before inspection. Playwright role queries record up to 60 controls per route and exact configured role/name or test ID checks determine required presence. Unconfigured accessible names, titles and console or exception messages use truncated SHA-256 fingerprints. Browser-only checks save no page text dump, screenshot or session state.

src/report.ts compares probes by route, method and expected assertion within the same browser configuration fingerprint. Matching failed probes remain pre-existing. Fresh uncaught exceptions on previously observed routes are verified events. Console and network signals are suspected issues. Changing configuration or dropping coverage produces incomplete verification. Script outcomes and protected file changes join the same report. Protection uses both baseline and current patterns. Configuration and the latest report use sibling-file replacement. Local baseline validation detects basic structural corruption and provides no integrity guarantee.

## Visual data flow

src/visual.ts runs a bounded viewport plan through the existing browser capture hook. Combined mode reuses the first viewport for functional assertions and captures before configured interactions. Further views visit only explicitly public visual routes, sequentially. Default DPR is one. The page uses reduced motion, a style override, animation suppression, hidden carets, a visible CSS readiness target, bounded settling (0–5000 ms) and document.fonts.ready within the route deadline. Font errors invalidate the capture. Masked regions are painted in the browser before PNG bytes reach storage.

src/pixels.ts validates PNG bounds, decodes with pngjs and compares with pixelmatch including antialiasing. Different dimensions use a common top-left canvas. Pixels present on only one side count as changed. Percent uses the full rectangular canvas. Red pixels indicate differences. Regions group nearby changed scanlines into coarse rectangles, capped at 100. They do not identify individual widgets. Required role/name or test ID locators and CSS components supply geometry, visibility, typography, colors and overflow evidence. Document scroll width provides a horizontal overflow check.

src/store.ts uses a SHA-256 filename per distinct PNG in .unbreak/visual. Shot keys derive from route, viewport name and component. The index links revision IDs to content and retains the latest visual result. Name plus revision selects a comparison. Approval appends history. The CLI acquires .unbreak/visual.lock exclusively and uses sibling-file replacement for the index. Interrupted commands may leave a lock. Only remove it after confirming no visual command is active. PNG, index, snapshot and report writes are separate operations, not a single transaction.

src/html.ts embeds validated PNGs as data URIs. All report text is escaped. A restrictive CSP, native details elements and inline CSS allow offline review with no scripts. Reports include current file and browser findings when produced by a combined check.

## Alpha hardening

File hashing reuses one 128 KiB buffer. Each open handle is checked for type, length and modification time during reading and closed in a finally block. No-follow flags are used where supported. This bounds per-file read buffers but does not make a project scan atomic. The path inventory and Git listing still scale with repository size.

On Windows, Git and package runners are resolved from absolute search directories, skipping the current working directory. Config edits from protect and flows share a writer lock and sibling-file replacement. If the CLI was interrupted, confirm no writer is active before removing .unbreak/config.lock.

Required locators get a shared concurrent hydration grace period capped at the smaller of 1.2 seconds and one third of the route budget. The overall deadline still applies. Intercepted responses are released after fulfillment. Identical PNG bytes share a decode. Reports and visual comparisons can still consume substantial memory on large pages.

## Test evidence and repair requests

src/tests/collect.ts dispatches explicit bindings through the Adapter interface in schema.ts. The script result survives a rejected artifact. vitest.ts validates aggregates and assertion records, then hashes a versioned tuple of format, scope, runner project, relative file, nested suites and title. Failure signatures hash messages with trailing stack frames stripped. Dynamic messages can change signatures without changing the underlying fault.

compare.ts joins compatible cases by identity. testSuites records normalized inputs, testDeltas the sorted transitions and coverage the comparison counts. groups.ts assigns stable IDs from classification, severity, method, route and case or assertion evidence. Visual components can span viewports. The summary counts observations. Raw findings drive exit status and remain available in JSON.

prompt.ts projects bounded facts from a completed check. The CLI checks the report checksum, CLI version, inventory, configuration, baseline and applicable visual history before rendering. It does not rerun checks or contact a model.

## Foreground monitoring

src/watch.ts subscribes to directories visited by the Git-aware walk and monitors the data directory for baseline and configuration changes. Native events request a debounced scan. A digest of eligible bytes, configuration stamp and pause state suppresses redundant runs. A 15-second reconciliation catches missed events and files in previously empty directories. Hashing scales with total eligible bytes. Synchronous scans can delay signals.

One loop awaits the shared comparison pipeline. Events set a pending flag. A changed inventory at completion discards the result and queues a fresh verification. Only settled comparisons reach the atomic report writer. In-memory group IDs track new and recurring failures. Trust metadata is checked every 500 ms and before script launches. Abort signals reuse timeout tree termination and close active browsers.
