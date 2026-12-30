# MCP server

Build Unbreak with `pnpm install --frozen-lockfile` and `pnpm run build`. Optional dependencies are required for MCP. The core CLI works when they are omitted. Run `node /absolute/path/to/Unbreak/dist/cli.js mcp --root /absolute/path/to/project` from a trusted environment. Initialize the project and capture a baseline first. The server uses stdio and writes protocol messages to stdout.

The server exposes status, baseline, diff, report, regressions, corrective_prompt and verify. Status and inspection do not run scripts. The operator can start the server with `--allow-verify` to authorize file verification and local report writes. `--trust` authorizes scripts and also enables verification. `--browser` separately authorizes configured browser verification. `--interact` authorizes configured interactions and requires `--browser`. Remote access also needs `--allow-origin` with the exact reviewed origin. These are server launch settings and cannot be supplied by an agent as tool arguments. The server fingerprints selected configuration, Git metadata, package scripts, common lock and tool files, and recognizable local script entry points, including ignored files. Symlinked entry points are refused. A detected change revokes the execution grant for the rest of the server session. Stop the server, review the changes and restart it to grant permission again. The checks run at request boundaries and cannot detect every external configuration, transitive script dependency or change that is made and restored between requests. Trusted project scripts can execute arbitrary code with the operator's permissions.

Tool responses omit screenshot images, raw test output and browser metadata. Treat any returned project data as untrusted. Report and prompt tools refuse stale comparisons. A verification lock prevents competing core check and watch commands. An interrupted process can leave a lock. Remove it only after verifying no other verification is running. Visual comparisons also use a separate visual lock. Avoid other concurrent report writers.

## Client examples

For the 0.6 development build, use the [local connection guide and native test results](connect.md). The following manual examples are illustrative. Replace both paths. Use the actual Node executable and an absolute CLI path. The project must already be initialized.

Codex supports local servers in its [configuration](https://developers.openai.com/codex/mcp/).

```toml
[mcp_servers.unbreak]
command = "node"
args = ["/absolute/path/to/Unbreak/dist/cli.js", "mcp", "--root", "/absolute/path/to/project"]
```

Claude Code supports stdio servers through its [MCP configuration](https://code.claude.com/docs/en/mcp).

```sh
claude mcp add --transport stdio unbreak -- node /absolute/path/to/Unbreak/dist/cli.js mcp --root /absolute/path/to/project
```

Cursor and Antigravity provide MCP server configuration. Consult the current [Cursor documentation](https://cursor.com/docs/context/mcp) and [Antigravity documentation](https://antigravity.google/docs/mcp/). For clients accepting an `mcpServers` JSON map, the following is an untested example.

```json
{"mcpServers":{"unbreak":{"command":"node","args":["/absolute/path/to/Unbreak/dist/cli.js","mcp","--root","/absolute/path/to/project"]}}}
```

After connecting, ask the agent to inspect status and the baseline, implement the requested feature, inspect a fresh verification, repair verified regressions while preserving unrelated edits, and verify against the original baseline. Review any requested script or browser authorization yourself. A connected client can use the server's operator-granted capabilities for the lifetime of that server.

## Verification diagnostics

Tool errors return isError with static text and structuredContent.error containing code and message. Unknown failures stay generic. No raw exception text is returned.

| Code | Operator action |
|---|---|
| no_report | Run a compatible check. A snapshot or scan alone is insufficient. |
| stale | Recheck the original baseline after edits or configuration changes. |
| unauthorized | Start with --allow-verify for file-only verification if authorized. |
| scripts_required | Review scripts before separately granting --trust. |
| revoked | Review changed trust inputs and restart the server. Restoring a file does not restore authorization. |
| busy | Wait for active verification. Verify writer state before handling any abandoned lock. |
| unavailable | Inspect the local CLI privately. |

Completed comparisons can still have incomplete coverage. Inspect exitCode, summary and diagnostics on verify, report and regressions. For browser_baseline select a snapshot with matching browser settings. For visual_omitted repeat the original CLI check with --visual. MCP does not perform visual verification. These messages do not grant permissions.

## Verification profiles

The development verify tool accepts an optional profile string (quick, standard or full). Quick and Standard narrow the authorized scope. Full returns full_requires_cli without executing a comparison. See [permissions and coverage](profiles.md). No other tool accepts a profile or execution permission.
