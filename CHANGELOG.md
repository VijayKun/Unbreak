# Changelog

## 0.6.0-beta.1 (unpublished candidate)

Guided setup, doctor, project-scoped MCP registration and removal, named verification profiles, bounded file opens, single-run Chromium reuse and optional compact offline reports. See [migration and limitations](docs/rc-06.md).

## 0.6.0 development

- Add scoped Quick, Standard and Full comparisons with explicit coverage in reports and prompts. Watch and MCP support Quick and Standard.

- Preview and manage local stdio registrations with connect and disconnect. Doctor reports project client readiness separately from native tool calls.

- Add guided setup for file, script and optional local browser coverage.
- Add read-only doctor diagnostics with JSON output and optional local availability probe.

## 0.5.0-beta.3 — unreleased

- Keep lifecycle scripts disabled while installing optional Playwright under inherited npm allow-list settings.
- Allow a single trailing slash difference on explicitly configured read-only link flows.
- Explain MCP authorization, report freshness, missing browser coverage and omitted visual checks.
- Document component-level comparisons and within-tolerance evidence.

## 0.5.0-beta.1 — unreleased

- Prepare the package as `unbreak-cli` and retain the `unbreak` executable.

- Revoke MCP execution grants when reviewed trust inputs change between requests.
- Order file inventories deterministically for stable freshness checks.

## Phase 6 — development

- Added optional local MCP stdio server with inspection tools and launch-time execution permissions.

## Phase 5.5 — unreleased development

- Reuse verified file hashes between watch checks, with periodic full reconciliation and conservative fallback on missed events.
- Move inventory walks into a cancellable worker and check for concurrent edits before publishing reports.
- Extend watch benchmarks to include repeated startup, edit latency, CPU, peak memory, reconciliation and shutdown.

## Phase 5 — unreleased development

- Added foreground watch with pinned baselines, coalescing, debounce and cooldown controls.
- Track new, continuing and resolved regression groups through the existing check and prompt workflow.
- Gate scripts and browser access separately. Pause execution on trust changes and repeated writes. Cancel active jobs on shutdown.

## 0.4.0 — unreleased candidate

- Compare opt-in Vitest JSON cases even when total failures and script exits stay constant.
- Retain legacy script comparisons and surface coverage gaps, changed failures and resolutions.
- Group findings in JSON, terminal and offline HTML. Generate bounded local repair requests with `unbreak prompt`.

## 0.3.0 — alpha, unreleased

### Validation and hardening

- Reused a bounded file buffer, checked for concurrent file writes, hardened Windows program lookup and added a configuration writer lock.
- Added bounded hydration waits, released intercepted responses promptly, avoided decoding identical images twice and improved guidance for first use and baseline selection.
- Added disposable Next.js, React and HTML projects. Local checks passed 28 automated tests and matched 36 controlled outcomes. See [validation](docs/validation.md) for the benchmark and scoring limits.

### Visual engine

Added optional multi-viewport, full-page and component capture, readiness and masks, PNG and structural comparison, named local revisions, selected approval, pruning and offline HTML. Added explicitly authorized read-only interaction assertions and combined functional and visual checks. Preserved legacy CLI and snapshot support.

## 0.2.0 — unreleased

Added optional Playwright scans, browser baselines, named link and validity checks, API status checks and consolidated JSON and terminal reporting. Hardened Git fallback, credential exclusions, baseline parsing and protection retention. Added a three-platform CI matrix and controlled browser fixtures.

## 0.1.0 — unreleased

Initial CLI with project discovery, timestamped local snapshots, protected globs, JSON file comparisons and regression reporting.
