# Roadmap

## v0.3.0 alpha

- File baselines, protected paths and package-script comparisons.
- Optional Playwright checks, explicit read-only interactions, masked screenshots, local approvals and offline reports.
- Alpha validation matched 36 controlled outcomes on three small fixtures. See [measurements and limitations](docs/validation.md). The hosted matrix runs the core suites on nine OS and Node combinations and adds static validation to Ubuntu / Node 24.

## v0.4.0 candidate

See the [Phase 4 engineering specification](docs/phase-4.md) for the comparison rules, corrective prompt contract and acceptance matrix.

1. Alpha matrix completed on bf94631. Verify the candidate independently.
2. Detect newly failing individual Vitest cases even when the script already failed.
3. Generate local, evidence-based corrective prompts for developer review.
4. Require an independent, unaided installation and usage trial before considering npm publication.

Dashboard work is deferred. Larger-project performance, browser calibration and externally retained baselines remain future work.

## Phase 5 development

Foreground monitoring adds pinned snapshots, serialized checks, execution pauses and reuse of local corrective prompts. Verify the hosted matrix before bumping the version. Follow up on large-tree scan cost, network filesystems and the [independent trial](docs/independent-trial.md).

## Phase 5.5

Incremental watch inventory and cancellable scans are implemented on the development branch. Next measure sustained use on additional filesystems and reduce full-scan CPU and memory before larger rollouts. The independent trial and hosted verification remain release checks.

## Phase 6 development

Validate MCP stdio, package installation and agent onboarding before release. Named client examples still require independent client testing.

## Public beta readiness

Complete the independent developer trial and final hosted matrix before merging. Investigate the intermittent watch prompt failure and validate additional agent clients. The candidate is not published.

## 0.6 development · Phase 3

Quick, Standard and Full checks, scope reporting, Quick and Standard watch and bounded MCP profile selection. Continue profiling large working trees, especially startup costs and Windows I/O. Full visual automation in long-lived clients requires separate review.

## v0.6 Phase 4

Validate bounded file opens and compact exports across hosted runners. Extend measurements to large binary files, network filesystems and repeated independent cold starts. Keep browser reuse scoped to one invocation.
