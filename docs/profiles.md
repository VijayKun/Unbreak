# Verification profiles · 0.6.0-beta.1 candidate

After [setup](onboarding.md), choose the question you want to answer. Profiles select the scope of a check. They do not change configuration, authorize execution or replace a snapshot.

| Command | What it establishes |
|---|---|
| `unbreak check --quick` | Inventory changes and protected-path regressions only. No package scripts, app startup, browser or screenshots. |
| `unbreak check --standard --trust` | File checks plus every configured script and any supported individual test evidence. No browser or screenshots. |
| `unbreak check --full --trust --browser --visual` | Standard plus configured browser assertions and a comparison to an existing visual baseline. Start the reviewed application separately. |

Only grant --trust after reviewing scripts, dependencies and hooks. They run as you. Static sites with no configured scripts can use Full without --trust. Standard without scripts reports incomplete. Full still requires browser and visual coverage. Authorize configured interactions separately with --interact. Remote browser targets also require the exact --allow-origin. Profiles never install a browser. Do not combine profiles, or supply permissions and visual options outside the selected scope.

Use --baseline to pin a snapshot. For Full, capture the intended browser and visual evidence on a reviewed working state first. Use --name for a separately reviewed visual baseline and --revision to select a revision. Full has no automatic fallback to a different visual name. Missing grants or incompatible evidence leave the requested scope incomplete. Other individually authorized checks can still run. Review the findings before taking any action.

## Interpret the result

- 0 means no new verified regression in the selected scope. Check visualReviews, suspected findings and pre-existing failures separately. Quick says nothing about application behavior.
- 1 means a verified regression, including a changed protected file. This takes precedence over incomplete coverage. Check verification.incomplete even on exit 1.
- 2 means an invalid request, operational error or incomplete requested verification without a verified regression. A failed request may leave the last completed report in place. Check the timestamp and baseline. Legacy check, snapshot, diff and watch retain their command-specific contracts.
- With no profile, existing flags continue to select legacy behavior. In particular a legacy file-only check can return 2. Basic setup can use diff for an informational comparison, or check --quick to fail on protected changes.

Use --json to inspect verification.profile, verification.layers, verification.browserChecks, verification.visualReviews and verification.incomplete. The summary and findings separate verified, suspected, pre-existing, resolved and unverified evidence. The existing coverage field counts individual tests. An omitted layer is unknown. An unconfigured individual reporter provides script-level evidence only. A browser probe count is not a pass count.

Every new completed check replaces the local latest report. The signed-off snapshot stays unchanged. A Quick run can supersede a Full report. Save JSON outside the project when a history is needed. Coverage is part of the comparison checksum. Corrective prompts validate current files, settings, the selected snapshot and visual revision where applicable. They identify the original profile and require separate permission for execution. Local checksums detect stale state, not malicious rewriting. A remote site can change independently.

## Watch and MCP

`unbreak watch --quick` and `unbreak watch --standard --trust` use the existing pinned baseline, queue, trust guards and cancellation. Only a running watch has continuous filesystem observations and an in-memory inventory. It hashes dirty files, checks metadata, periodically reconciles and falls back to full hashing on uncertainty. Standalone invocations always read eligible content. A warm process launch benefits from filesystem caches only. No skipped scripts are inferred from changed paths.

MCP verify accepts an optional profile equal to quick or standard. Existing calls without a profile keep their prior behavior. The operator must authorize verification at launch. Quick never consumes script or browser grants. Standard cannot request --trust through tool arguments. For a Full request MCP returns full_requires_cli. Watch also refuses --full. Run a foreground CLI check for visual verification. Existing non-profile browser options still work within their original boundaries.

## Repeat measurements

After building, run `node validation/profiles.mjs`. This creates temporary tracked workspaces with untracked synthetic files, a passing npm script and snapshots. It runs four Quick processes, two small Standard checks and a watch session per applicable size. The first sample is a fresh process after snapshot creation. The remaining samples are fresh processes with warm filesystem state. No OS cache flushing is attempted. Watch edit latency includes 100 ms debounce and report publication with zero cooldown.

Only for a disposable trusted project with existing full coverage and a running application, use `node validation/profiles.mjs dist/cli.js --project /absolute/path/to/fixture`. This explicitly runs configured scripts twice in each of Standard and Full, with local browser and visual authorization only for Full. The harness writes normal verification reports. Each measurement includes process startup, execution, JSON output and shutdown. Peak RSS and CPU time describe the CLI process including worker threads. External Git, script, browser and server processes are excluded. Watch resource measurements cover the session including startup and three edits.

For the separate 50,000-file stress run use `node validation/profiles.mjs dist/cli.js --large`. See [Phase 4 measurements](performance.md).

For migration, keep the original snapshot and review the [upgrade checklist](rc-06.md). A Quick comparison replaces the latest report. Export any prior Full evidence first.
