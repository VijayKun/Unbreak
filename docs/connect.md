# Connect a local coding client

This feature is in the unpublished 0.6 beta candidate. Follow [installation and setup](onboarding.md) first. Run from the project root. Use `npx --no-install unbreak` instead of `unbreak` for a local npm installation.

```sh
unbreak connect --list
unbreak connect codex
unbreak connect codex --yes
```

The first command is optional. The second previews the exact local launch command. Review the Node and CLI paths, project and permissions. The third confirms the write. Substitute the client name from the table. Each command accepts `--json`. Add `--dry-run` to prohibit writes even with --yes. Without --yes no file is written.

| Client | Project configuration | After confirmation |
|---|---|---|
| [Codex](https://developers.openai.com/codex/mcp/) | .codex/config.toml | Open this trusted project in a new local session and inspect MCP tools. |
| [Antigravity](https://antigravity.google/docs/mcp/) | .agents/mcp_config.json | Open the workspace and use /mcp. The global agy mcp list output can omit workspace entries. |
| [Cursor](https://cursor.com/docs/context/mcp) | .cursor/mcp.json | Reload the local workspace and review the server in MCP settings. |
| [Claude Code](https://code.claude.com/docs/en/mcp) | .mcp.json | Approve the project entry and inspect it with claude mcp get unbreak. |

Only local stdio clients that can launch the installed executable and access the project are in scope. There is no network endpoint, remote deployment or hosted-agent support. Existing client trust prompts and tool permissions still apply.

Ask the client to call the **unbreak** server's **status** and **baseline** tools. Compare the ID with `unbreak status`. An actual tool response from that client is the connection test. Doctor and --list inspect files only. They distinguish executable detection, settings-only hints, project registration, conflicts, invalid files and optional dependencies. They always mark native status unverified. Client installations outside PATH and common locations can be missed.

## Choose permissions before connecting

- Default registration allows inspection only. The verify tool is discoverable but refuses execution.
- `unbreak connect codex --allow-verify` previews file verification and local report writes. Without the required script or browser grant, richer checks can be incomplete.
- Add `--trust` only after reviewing package scripts, dependencies and hooks. They execute arbitrary code as you. Add `--browser` separately for configured loopback pages. Each requires --allow-verify. No remote origin or interaction permission is added. Visual comparisons still require the CLI.
- Repeat the reviewed command with --yes to persist the selected launch flags. The client can restart the server with these permissions. Execution grants can be revoked during a session when reviewed inputs change. Review again before restarting. See [MCP authorization](mcp.md).

## Disconnect and recover

```sh
unbreak disconnect codex
unbreak disconnect codex --yes
```

Stop active clients before editing. Reload or restart afterward to terminate existing sessions. Disconnect removes only a matching entry for the current root, Node and CLI. It can leave an empty server map or a Codex comment. Reconnect explicitly to change grants. A moved checkout, changed runtime, manually modified entry or altered Codex marker can require manual review. Unbreak does not manage global files, plugins or other profiles. Check those separately for duplicates.

Before editing an existing file the CLI saves a private copy named original in a random directory under the OS temporary directory. The output gives its relative location. Run `node -p "require('node:os').tmpdir()"` locally to locate that directory. Backups can contain credentials. Keep them private, review the current file for intervening edits, restore only the intended settings and remove obsolete backups. The OS may clear temporary files. For a newly created registration, use disconnect.

Use valid UTF-8 JSON without comments, duplicate keys or trailing commas, or valid Codex TOML. Keep client files under 1 MiB. Unsupported server structures, ambiguous registrations and symlinks are refused. Avoid paths containing dollar signs, percent signs or control characters. Never commit machine-specific launch paths or credentials. If interrupted, check the file and any .unbreak.lock beside it. Remove a stale lock only after confirming no editor or command is writing. Run doctor again.

## Validation scope

On Windows, Codex CLI 0.180.0-alpha.5.1 app-server discovered seven tools in a synthetic trusted project, returned status and baseline, and rejected unauthorized verify. Antigravity CLI 1.6.4 returned the same fixture baseline through status with a session-only [permission](https://antigravity.google/docs/permissions/?tab=cli) for that tool after the default permission check denied access. Cursor and Claude Code have synthetic adapter tests only. No desktop GUI or cloud connection was tested.

### 0.6.0-beta.1 acceptance

Windows local Codex app-server and Antigravity CLI each discovered seven tools, verified one deliberate protected change using Quick, returned grouped evidence and corrective prompts, and verified the same baseline after operator repair. Both were disconnected. For this workflow preview with `unbreak connect codex --allow-verify` and repeat with --yes after review. Substitute antigravity as needed. Require separate client-side approval. Antigravity headless mode required session rules such as mcp(unbreak/verify) for each authorized call. An ungranted report request remained blocked. No global approval, script or browser grant was needed. Cursor and Claude Code remain adapter-tested only.
