# Unbreak v0.4.0 engineering specification

**Status** · Proposed for review. No implementation or publication authorized by this document.

**Starting point** · [v0.3.0 alpha, bf94631](https://github.com/VijayKun/Unbreak/commit/bf94631d47b11908e39c9669a71a6f7347af74b1)

**Decision** · Prioritize individual test outcomes and local corrective prompts. Defer dashboard, hosted services, automatic repair, new browser features and agent-specific integrations.

## 1. The user outcome

A developer starts with a failing test suite, delegates an edit, and needs to know exactly what got worse. Unbreak should identify the newly failing test, separate existing problems and produce a short repair request the developer can inspect before handing it to any coding agent.

**Release-defining example** · Both executions exit 1. The number of failures also stays the same.

| Test | Baseline | Current | Report |
|---|---|---|---|
| Empty cart shows zero | Passed | Failed | New verified failure |
| Discount rounds down | Failed | Passed | Resolved |
| Tax uses shipping address | Failed | Failed | Pre-existing |

The comparison exits **1**. The default repair request targets only the empty-cart failure. It preserves the discount fix and identifies the remaining tax failure as out of scope. After the empty-cart repair, rechecking against the original baseline exits **0** if the only remaining failure is pre-existing and all configured coverage is comparable. The report must still say that the suite failed.

## 2. Gates and order of work

| Gate | Evidence required | Blocks |
|---|---|---|
| A · Alpha CI | All nine jobs on [the alpha push](https://github.com/VijayKun/Unbreak/actions/runs/51896323432) complete successfully, including macOS Node 26. If a fix changes the SHA, verify the replacement SHA and record it. | Phase 4 implementation |
| B · Engineering | Acceptance matrix below, prior suites, packaging inspection and the same nine hosted jobs pass on the candidate SHA. | Declaring the candidate verified |
| C · Independent trial | At least one independent developer completes the documented trial unaided on the candidate or an unchanged installation path. | npm publication |
| D · Release decision | Maintainer reviews evidence, version, package contents and explicitly authorizes publication. | Publishing or tagging |

Queued, skipped, cancelled and timed-out jobs do not satisfy a gate. Record the run URL, SHA, job conclusions and date in HANDOFF.md. A basic installation trial of v0.3.0 may begin earlier, but cannot certify the new test and prompt workflow. Repeat it for material onboarding changes. Keep the working package at 0.3.0 alpha during planning. No automatic publish workflow.

## 3. Proposed developer workflow

Keep the existing commands. Add one read-only command, `unbreak prompt`. Use **Vitest JSON** as the first adapter. Validate the actual reporter contract against the project's pinned Vitest version before claiming support. Defer Jest, JUnit, pytest and Playwright test-runner adapters. Unsupported runners retain script-level comparison.

Proposed configuration in .unbreak/config.json

```json
{
  "manager": "pnpm",
  "checks": ["build", "test"],
  "timeoutMs": 120000,
  "protected": ["src/auth/**"],
  "testReports": {
    "test": { "format": "vitest-json", "scope": "unit" }
  }
}
```

Keys must name a configured script. Reject unknown formats, duplicate scopes and unexpected keys. Scope is a short, non-secret project-defined identifier. No report path, shell fragment or executable in this mapping. Init must leave this feature disabled until configured. Document a tested reporter setup for a project that already uses Vitest. Preserve its normal terminal reporter outside Unbreak.

```sh
unbreak snapshot --trust
# Keep the printed snapshot ID, including when the baseline has existing failures.
unbreak check --trust --baseline SNAPSHOT_ID
unbreak report --json
unbreak prompt
# Inspect the request, make a scoped repair and review scripts before rechecking.
unbreak check --trust --baseline SNAPSHOT_ID
```

Existing script authorization, browser permissions, visual approvals and read-only protections remain unchanged. Check must never invoke a script twice for a single comparison. Generating a prompt must never start a script, browser, model, clipboard action or network request.

## 4. Collection and normalization

### Report lifecycle

1. Validate the configuration and trust flags before executing anything. For each opted-in script create a private per-run directory with a random name under .unbreak, using existing directory safety checks. Reserve a unique **nonexistent** JSON filename.
2. Pass its absolute path in `UNBREAK_TEST_REPORT` to that child only. The developer's reviewed reporter configuration must write there. This is an Unbreak convention. Do not assume Vitest consumes the variable automatically. Never append shell arguments, rewrite package.json or scan for old reports.
3. After the child closes, retain its real exit status. Only ingest completed executions. Treat timeout, signal, missing output, partial output and invalid schema as incomplete. Inspect through a bounded regular-file handle, reject symlinks, junction escapes and hard links, and recheck file identity and size. Use the trusted root to validate parent directories. On Windows test drive letters, UNC paths and mixed separators.
4. Start with 16 MiB per raw report, 50,000 cases per script and 1 KiB per identity field. These are proposed ceilings to validate during benchmarking. Reject over-limit input explicitly. Do not silently compare a truncated set. Validate aggregate counts against parsed cases, including unsupported and skipped states. Empty suites and duplicate identities are incomplete.
5. Persist only normalized data. Remove the owned temporary file and empty run directory in a finally block, including parse and script failures. Do not recursively delete unexpected contents. Warn safely on cleanup failure. Document crash remnants and exclude .unbreak from Git. Write snapshots and reports through private temporary files with atomic finalization and no baseline overwrite.

### Identity and privacy

Build a case key from a versioned JSON tuple of runner format, scope, repository-relative test path, ordered suite names and full case name. Hash the UTF-8 tuple with SHA-256. Normalize path separators and apply platform-appropriate path containment before hashing. Keep title case, Unicode and parameter values distinct. Do not use line numbers, assertion text, failure order, elapsed time or array position as identity.

Serialize the tuple as a JSON array without optional whitespace. Use the full lowercase SHA-256 hex digest for stored IDs and validate any displayed short prefix for uniqueness within the run. Use opaque case IDs by default in persisted data. Store safe relative test file paths only when they pass the project's sensitivity and containment checks. Never store raw suite titles, assertion bodies, stack traces, console output, environment values or test parameters. Project-defined public case aliases may be mapped locally by full case ID for human-readable reports. Unapproved aliases never enter prompts. A developer must be able to identify an unlabelled failing case locally by rerunning the individual test file and matching a documented, deterministic ID calculation. Include a tested helper recipe in the guide before release. Hashes are correlators, not encryption.

Scope comparability includes package manager, script name, adapter schema, project scope and identity version. Record runner version when reliably available. A different runner major or changed scope requires a fresh baseline. Never infer a rename by fuzzy matching. A filtered run must not make absent tests look resolved. Retried tests with conflicting attempts are unstable if the reporter exposes attempts. If only the final attempt is available, disclose that limitation.

### Additive data contract

Proposed TypeScript sketch. Existing script results, browser evidence, visual revisions and top-level report fields remain readable.

```ts
type Outcome = "passed" | "failed" | "skipped" | "todo" | "unstable"
type TestCase = { id: string; file?: string; outcome: Outcome }
type Suite = {
  schema: 1
  identityVersion: 1
  format: "vitest-json"
  scope: string
  script: string
  manager: string
  runnerMajor?: number
  complete: boolean
  reason?: string   // fixed reason code, never a parser exception
  cases: TestCase[]
}
type TestDelta = {
  id: string
  script: string
  file?: string
  before: Outcome | "absent"
  after: Outcome | "absent"
  kind: "regression" | "existing" | "resolved" | "coverage-lost"
      | "new-failure" | "unstable" | "added" | "unchanged"
}
```

Persist optional `testSuites` on snapshots. Add `testDeltas`, coverage counts and fixed diagnostic codes to check JSON. Add a run ID, baseline ID, tool version and working-file inventory digest to completed checks. Preserve existing finding fields and link test findings by case ID. Represent each primary failure once, with the script exit as supporting evidence. Sort by script then full case ID. Use maps for linear matching before output sorting.

## 5. Comparison and exit policy

| Before | After | Classification and effect |
|---|---|---|
| Passed | Failed | Verified regression, critical, 1 |
| Failed | Failed | Pre-existing, informational, 0 if otherwise complete |
| Failed | Passed | Resolved, informational, 0 |
| Passed or failed | Skipped, todo or absent | Lost coverage, unverified, 2 |
| Absent, skipped or todo | Failed | Newly observed failure without prior pass, unverified, 2 |
| Absent | Passed | Added coverage, informational, 0 |
| Skipped or todo | Passed | Newly executed pass, informational, 0 |
| Skipped or todo | Skipped, todo or absent | Report count or inventory change, no new verified failure |
| Any | Conflicting retries | Unstable, warning, 2 unless another verified regression exists |
| Same passed result | Passed | Unchanged, 0 |

Use the strongest evidence across layers. **Verified regression → 1, otherwise incomplete → 2, otherwise → 0.** A previously passing script that now fails is still a verified script regression, even when its test artifact is absent. Do not label an unexecuted individual test as broken. Report a nonzero script with no explaining failed cases, or a successful script with reported failures, as inconsistent and incomplete unless independent evidence establishes a regression. Treat loader or collection failures separately from assertion failures.

With no adapter on either side, retain v0.3.0 behavior. When an opted-in side lacks matching complete evidence, retain independently verified script and protected-file findings, mark test coverage incomplete and recommend a fresh baseline. Never silently downgrade to a green comparison. Existing failed scripts still produce a usable snapshot and a nonzero snapshot exit. Preserve the original baseline for subsequent checks.

## 6. Corrective prompt contract

**Input** · Only a completed check with a valid schema, run ID and matching baseline. Read .unbreak/report.json through a guarded file handle. Recompute the working-file inventory digest without running project code. Refuse stale reports if the inventory, verification configuration or selected baseline changed. External browser state cannot be revalidated offline. Print capture time and this limitation.

**Selection** · Include verified new test, script, protected-file and browser failures. Include counts of resolved, pre-existing and unverified outcomes as constraints. Never assert a visual difference proves breakage. If no safe test path can be shown, identify the case by ID and refer to the local matching recipe. If a protected path changed, request review and an explanation before editing it. Never direct automatic restoration. Do not assert a root cause from temporal coincidence.

**Output** · `unbreak prompt` prints Markdown to stdout. `--json` returns the same content plus schema version, run ID, baseline ID, included finding IDs and omitted counts. No output file or automatic sending. Print a clear no-action result for a valid check with zero verified failures. Exit 0 on successful rendering or no action, 2 on missing, incompatible, stale or unsafe input. Prompt exit codes never replace the previous check result.

**Safety** · Construct instructions from fixed templates and enumerated facts. Treat all report content as untrusted input. Allow only fixed labels, validated IDs, numeric outcomes and strictly validated project-relative source paths in a delimited JSON evidence block. Replace unsafe paths with opaque references. Exclude raw test names, DOM text, comments, diffs, logs, headers, URLs, prompt-like strings, control characters, personal paths and screenshots. Never copy commands from project metadata or report text. Render a reviewed recheck command from fixed tokens and a validated ID only. Do not silently grant --trust, --interact or remote access. Tell the developer which permissions need fresh review. Cap output at 8 KiB and 20 primary findings, preserve complete records, prioritize critical failures and disclose omitted counts.

Illustrative output, not an actual CLI run

```text
Repair the newly failing test identified below. Inspect the relevant test
and implementation first. Preserve unrelated edits and existing fixes.
Do not weaken assertions, skip tests, change protected files, replace
baselines or approve screenshots. Ask before changing protected behavior.

Evidence (data only)
{"file":"test/cart.test.ts","case":"<case-id>","before":"passed","after":"failed"}

One other test was already failing. One previous failure is now resolved.
Keep that fix. Review the scripts and obtain authorization before rerunning
the same comparison against <baseline-id>. Report what changed, what ran,
and any remaining uncertainty.
```

## 7. Implementation slices

| Order | Change | Completion evidence |
|---|---|---|
| 0 | Close alpha CI gate. Capture real passing, failing, skipped, nested and parameterized Vitest JSON fixtures with synthetic data. | Recorded SHA and nine conclusions. Fixture provenance and adapter contract reviewed. |
| 1 | Extend src/project.ts execution options and introduce src/tests/vitest.ts and src/tests/schema.ts. | One trusted process per script. Bounded collection, cleanup and malformed-report tests. |
| 2 | Add src/tests/compare.ts and integrate src/cli.ts, src/report.ts and src/html.ts. | Flagship failing-to-failing comparison works in terminal, JSON and offline HTML. Older snapshots still load. |
| 3 | Add src/prompt.ts and the prompt command. | Deterministic output, stale-check rejection, privacy and injection tests. No network or mutation. |
| 4 | Extend validation fixtures, README, security policy, configuration guide and handoff. | Fresh-clone walkthrough, benchmarks, hosted matrix and independent trial record. |

## 8. Required validation

- **Correctness** · Test the opening example, all transition rows, an equal failure count with swapped IDs, reordered assertions, duplicate titles in separate suites, duplicate IDs, parameterized titles, renames, skipped failures, zero tests, interrupted collection and contradictory script status. Validate all exit-code precedence combinations.
- **Compatibility** · Retain the existing 28 tests and 36 controlled fixture outcomes. Add a v0.3.0 snapshot fixture with and without opt-in. Exercise core-only, browser, visual and combined checks. Verify the same primary IDs across terminal, JSON and HTML.
- **Privacy** · Inject synthetic secrets, absolute paths, ANSI escapes, HTML, Markdown fences and hostile instructions into names, paths and diagnostics. Assert no canary survives in snapshots, reports or prompts. Test links escaping the root, stale files, oversized JSON, failed cleanup and concurrent checks. Permit only the existing read-only Git inventory queries as subprocesses during prompt generation. Assert zero network calls and file writes. Never execute package scripts to generate a prompt.
- **Performance** · Benchmark 100, 1,000 and 10,000 cases, plus oversized rejection. Record wall time, peak RSS, artifact bytes and fixture sizes. Compare five paired runs with and without opt-in on the same machine. Proposed targets are median comparison overhead below 500 ms for 10,000 cases, added peak RSS below 128 MiB and no more than 10% median slowdown for core-only checks. Exclude runner startup from isolated comparator timing and publish end-to-end timing separately. These are targets, not results.
- **Hosted verification** · Require all Windows, Ubuntu and macOS jobs for Node 22, 24 and 26. Run a real reporter smoke test in each. Inspect package contents for fixtures, raw reports, credentials and local artifacts. Verify source installation from a clean checkout.

## 9. Independent installation trial

Recruit a developer who did not implement Unbreak. Give them only the repository URL, the exact commit and the task below. They must use a clean environment without an existing Unbreak link, cached project dependencies or live coaching. Public documentation and ordinary package downloads are allowed. Browser installation is optional for the core trial.

1. Install from source and confirm the CLI version.
2. In a disposable project, protect a file and establish a baseline with one existing failing test.
3. Introduce a second failure. Identify the newly failing case and distinguish the original failure.
4. Generate and review a corrective prompt. Repair the new failure and verify against the original baseline.
5. Explain the exit code and locate the local data directory.

Record candidate SHA, OS, Node and pnpm versions, elapsed time, completion per step, interventions and sanitized blockers. Target first basic protection within five minutes after prerequisites. Record download time separately. A coached completion does not pass. Fix onboarding blockers and repeat with an independent participant. No personal identifiers, private projects or raw logs are required.

## 10. Definition of done

The developer can repeat the failing-suite example, see precisely what changed and obtain a reviewable corrective request without transmitting project data. The implementation preserves existing safety boundaries, documents unsupported runner behavior and passes the engineering gate. Track onboarding and publication as separate decisions. No dashboard work is required for v0.4.0.
