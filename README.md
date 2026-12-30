<p align="center"><img src="https://unbreakcli.pages.dev/brand/unbreak-logo-black.svg" width="76" height="76" alt="Unbreak logo"></p>

# Unbreak

**Catch regressions while you or your coding agent edit a project.** Save a working baseline, compare the next change against it, and turn failures into a repair prompt. Unbreak runs locally. The core CLI needs no account, hosted service or AI provider.

[Website](https://unbreakcli.pages.dev/) · [Documentation](https://github.com/VijayKun/Unbreak/tree/main/docs) · [GitHub](https://github.com/VijayKun/Unbreak) · [Report an issue](https://github.com/VijayKun/Unbreak/issues) · [Security](https://github.com/VijayKun/Unbreak/security/policy)

> **0.6.0-beta.1 release candidate** · Unpublished. Node 22+ and Git recommended. Independent developer acceptance pending. The registry beta may differ.

## First comparison

In a disposable copy of a project, keep the supplied archive outside the project and adjust its path below.

```sh
npm install -D --save-exact --ignore-scripts ../unbreak-cli-0.6.0-beta.1.tgz
npx --no-install unbreak setup --non-interactive --snapshot
npx --no-install unbreak check --quick
```

Review suggested paths with `npx --no-install unbreak protect list`. For a controlled demo, append `--protect index.html` to setup in a fresh static project, edit that file and repeat Quick. Restore the edit and repeat against the same baseline. Basic needs no browser or script permission. Keep .unbreak/ private and ignored. Run `npx --no-install unbreak doctor --json` for diagnostics. Prefix the examples below with `npx --no-install` for local installs.

[Setup](docs/onboarding.md) · [Upgrade from beta.3](docs/rc-06.md) · [Browser and visuals](docs/configuration.md)

### Choose verification coverage

Use `unbreak check --quick` for protected files, `unbreak check --standard --trust` for reviewed package checks, and `unbreak check --full --trust --browser --visual` for configured browser and approved visual comparisons. Quick never tests application behavior. Review grants and existing baselines first. See [verification profiles, exit codes and watch mode](docs/profiles.md).

### Connect a coding client locally

Preview `unbreak connect codex` and confirm with `unbreak connect codex --yes`. Use `unbreak connect --list` for project settings and dependency checks. The default is inspection only. [Client setup, authorization, disconnect and recovery](docs/connect.md) covers Codex, Antigravity, Cursor and Claude Code.

## What Unbreak checks

- **Files and scripts.** Compare project changes, protected paths and script results with the baseline. The Vitest adapter can track individual test cases.
- **Regression groups.** Review related failures together. Watch mode follows a fixed baseline and tracks which groups resolve.
- **Browser evidence.** Opt into route checks, reviewed interactions and screenshot comparisons. Review visual differences before accepting them.
- **Agent workflows.** Generate a corrective prompt or expose evidence over local MCP. Your editor, agent or developer applies the repair.

## CLI reference

Prefix commands with `npx --no-install unbreak`. Use `<command> --help` for flags and [configuration examples](https://github.com/VijayKun/Unbreak/blob/main/docs/configuration.md) for project settings.

| Command | Purpose |
| --- | --- |
| `init`, `status` | Discover scripts and inspect the working tree and configuration. |
| `protect add <path>`, `protect list`, `protect remove <path>` | Manage paths whose changes should be flagged. |
| `snapshot`, `diff` | Capture a baseline or compare files against it. |
| `check`, `watch` | Verify once or monitor until Ctrl+C. Add `--trust` for reviewed scripts. |
| `report`, `prompt` | Read the last completed comparison or generate repair instructions. |
| `browser install`, `scan` | Install optional browser support or inspect configured routes and APIs. |
| `flows`, `visual` | Manage reviewed link and form checks or screenshot baselines. |
| `mcp` | Start the local stdio server. Keep optional dependencies installed. |

## Codex and Google Antigravity

Initialize the project and capture a baseline first. Replace both absolute paths below. On Windows, forward slashes work in paths such as `C:/projects/cart`. Use an absolute path to Node if your client cannot resolve `node`.

**Codex** — add a server to your TOML configuration.

```toml
[mcp_servers.unbreak]
command = "node"
args = ["/project/node_modules/unbreak-cli/dist/cli.js", "mcp", "--root", "/project"]
```

**Antigravity** — merge this entry into the existing MCP configuration.

```json
{
  "mcpServers": {
    "unbreak": {
      "command": "node",
      "args": ["/project/node_modules/unbreak-cli/dist/cli.js", "mcp", "--root", "/project"]
    }
  }
}
```

Restart the server and check for seven tools: `status`, `baseline`, `diff`, `report`, `regressions`, `corrective_prompt` and `verify`. Start with `status` and `baseline`. The examples grant inspection only. Append `--allow-verify` to the argument list for file verification and local report writes, or `--trust` to also run reviewed scripts. Restart after changing permissions. Detected changes to trust inputs revoke execution grants. See [MCP permissions and limitations](https://github.com/VijayKun/Unbreak/blob/main/docs/mcp.md).

## Evidence and limits

**Recorded watch benchmarks.** Each row pools 20 edit bursts across two launches on synthetic fixtures. Times measure the delay to a report. This historical Windows sweep used Node 24.20.0 and 1 KiB files before Phase 5.5 idle tuning. A separate 5,000-file run with the final schedule measured 897.5 ms median and 1,046 ms p95. These fixture timings do not predict performance on your repository. [Method and raw samples](https://github.com/VijayKun/Unbreak/blob/189578d5346b576e5ee2d2849f71a327fe06fade/docs/inventory-validation.md)

| Files | Median | 95th percentile |
| ---: | ---: | ---: |
| 100 | 463 ms | 512 ms |
| 1,000 | 694 ms | 801 ms |
| 5,000 | 943 ms | 1,031 ms |
| 10,000 | 1,316.5 ms | 1,447 ms |
| 50,000 | 5,001 ms | 45,429 ms |

**[Public beta.1 validation](https://github.com/VijayKun/Unbreak/releases/tag/v0.5.0-beta.1)**

- All 18 pre-merge CI jobs passed. [Main CI](https://github.com/VijayKun/Unbreak/actions/runs/52063146358) passed 9/9 across Windows, macOS and Ubuntu on Node 22, 24 and 26 after one Windows Node 24 cleanup retry.
- [Controlled application checks](https://github.com/VijayKun/Unbreak/pull/1) matched 36/36 expected outcomes across Next.js, static HTML and React. This measures those fixtures only.
- A clean public npm install passed snapshot, intentional regression, prompt and restored check with exits `0 → 1 → 0 → 0`. MCP initialized and listed all seven tools.
- Maintainer-led Antigravity testing verified rejection of unauthorized scripts and a clean trusted MCP check. A separate CLI cycle exercised repair. An earlier Codex trial used a restricted editor and a known fault. Native Windows agent editing and diagnosis of unfamiliar faults remain unverified.

**Before wider use.** Large repositories can take time to reconcile. An earlier stale watch prompt and an intermittent Windows temporary-directory cleanup failure remain unexplained. Use synthetic data for browser checks. Screenshots, reports and prompts can contain sensitive details. Review them before sharing. Protected paths flag changes but do not prevent writes.

[Send feedback](https://github.com/VijayKun/Unbreak/issues) with your OS, Node version, Unbreak version and a minimal reproduction. [Report vulnerabilities privately](https://github.com/VijayKun/Unbreak/security/advisories/new).

## License

[MIT](https://github.com/VijayKun/Unbreak/blob/main/LICENSE) © 2026 Unbreak contributors.

## Reviewing a comparison

Run `unbreak check --quick` for a complete content scan without scripts. Named checks show elapsed comparison time and separate new, pre-existing and incomplete observations. Interactive stage updates go to stderr. Use `--json` for automation. After a visual check, use `unbreak report --html --compact` for a private offline copy with filters and lossless image reuse. Use `unbreak report --html` for script-free viewing. See [profiles](docs/profiles.md).
