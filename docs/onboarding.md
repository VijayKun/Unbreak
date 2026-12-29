# Guided setup · 0.6 development branch

The npm beta still provides the original init workflow. To test this branch, build with Node 22+ and pnpm using `pnpm install --frozen-lockfile`, `pnpm run build` and `npm pack --ignore-scripts`. In a disposable Git project install the resulting archive with `npm install -D --ignore-scripts /path/to/unbreak-cli-0.6.0-dev.0.tgz`. Keep .unbreak/ private and ignored. Prefix each command below with `npx --no-install` for a local installation.

Run `unbreak setup` for guided selection. Review suggestions and choose whether to capture a baseline. The guide recognizes packageManager or lockfiles, common framework dependencies, static index.html and conventional scripts. It never starts an application. Git ignore and sensitive-file exclusions still apply, including to protected paths.

| Profile | What it checks | Example for a fresh project |
|---|---|---|
| Basic (default) | Files and protected paths only | `unbreak setup --non-interactive --snapshot` |
| Standard | Files plus available typecheck, type-check, lint, build and test scripts | `unbreak setup --non-interactive --profile standard --snapshot --trust` |
| Full | Standard plus loopback browser checks. Screenshots require separate consent | `unbreak setup --non-interactive --profile full --origin http://127.0.0.1:3000 --visual --snapshot --trust` |

- For Basic, edit a protected file and run `unbreak diff`. Look for PROTECTED. Diff is informational and does not fail on changes. The broader check command treats missing verification layers as incomplete. Supply `--protect index.html src/layout.tsx` to replace suggestions during creation.
- For Standard, review scripts, dependencies and hooks before granting trust. They can run arbitrary code with your permissions. Omit --snapshot to configure without executing. Trust expires after the command. Run `unbreak check --trust` for subsequent comparisons. If no scripts are found, only files are protected.
- For Full, run `unbreak browser install` once and start the application separately. Fresh setup checks / only. Mark only public pages for capture. Run `unbreak check --trust --browser --visual` with the same layers. Omit --visual for functional checks only. Advanced routes, assertions, masks and components require [reviewed configuration](configuration.md). Use the existing snapshot CLI for explicitly authorized remote or interactive work.
- Setup preserves existing settings and refuses a second snapshot. For existing browser settings explicitly select --profile full before capture. Review `unbreak status` before deliberately creating another baseline with snapshot. A denied prompt can leave approved settings without a baseline. Interrupted prompts write nothing. A failed initial check may leave settings and diagnostics but creates no snapshot. Correct the problem and retry setup with the same profile and without creation-only flags. Setup creates settings exclusively after all prompts. If the operating system interrupts a disk write, inspect any incomplete config before retrying.

## Read-only diagnostics

Run `unbreak doctor` or `unbreak doctor --json`. Exit 2 indicates incomplete required checks. An optional result identifies skipped or unavailable capabilities. Exit 0 is a readiness assessment only. Run the appropriate comparison to verify behavior.

Doctor checks PATH and direct dependency manifests without executing package managers. A pinned manager version can be compared when its installation metadata is visible. Shims, workspaces, nonstandard caches and plug-and-play installs can require manual verification. Browser files and snapshot references do not prove that launch or comparison will work. Doctor checks optional MCP resolution and [local client registrations](connect.md) for Codex, Antigravity, Claude Code and Cursor. External client settings and live connections are outside its scope.

Only `doctor --probe` sends a request. Review the configured loopback server first. It sends HEAD to the first route, with a 2.5 second timeout and no redirect following. Unsupported HEAD or redirects can need manual confirmation. No scripts or browsers are launched.
