# Unbreak independent developer trial

**Status** · Awaiting an independent participant. This is a task sheet, with no results recorded.

Use [VijayKun/Unbreak](https://github.com/VijayKun/Unbreak) at commit `a1ef8f975f7806354889e0e6fdef615312d6992f` on phase-4-validation. Record the checked-out SHA. Use a clean environment without an existing Unbreak link or cached project dependencies. Public documentation at that revision and ordinary downloads are allowed. Use only synthetic data in a disposable local project. Do not share private paths, screenshots or logs.

## Participant task

1. Install the CLI from source using the repository documentation. Report the displayed version. No browser is required.
2. Protect a project file. Capture a baseline for a real Vitest suite with one existing failure and at least one passing test.
3. Introduce another failure. Identify the new regression and explain why the original failure is different.
4. Generate and review a corrective prompt. Repair only the new failure. Verify against the original baseline.
5. Explain the final exit status and locate the local data directory.

Record download time separately. The target for first basic protection is five minutes after prerequisites. If blocked, describe where the documentation stopped being sufficient. Do not ask the implementer for coaching during the trial.

## Return form

| Item | Participant response |
|---|---|
| SHA, operating system, Node and pnpm versions | |
| Installation and download times | |
| Time to first protection and total elapsed time | |
| Steps 1–5, completed or blocked individually | |
| New and existing findings, final exit and explanation | |
| Documentation gaps, interventions and sanitized blockers | |

The maintainer should retain a sanitized result and note any assistance. A coached run or automated installation does not count. Repeat with an independent developer after material onboarding changes.
