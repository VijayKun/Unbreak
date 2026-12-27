# Beta verification evidence

## Codex and the Next.js fixture

On 2026-12-26, the installed Codex CLI 0.180.0-alpha.5.1 connected to the development MCP server over stdio on Windows with Node 24.20.0. The disposable fixture used Next.js 16.5.3, React 19.3.1, a build check, a test check and one protected file. The initial snapshot completed with exit 0. The test used a specific operator-authorized stdio server and synthetic content.

The first attempt discovered the MCP tools, but the noninteractive client could not approve calls. A second attempt used the client's documented server approval setting. Codex successfully invoked status, baseline, diff, verify, regressions and corrective_prompt. Its sandbox blocked the requested fixture edit. The operator introduced a protected-file change, then launched Codex against that fixture. The following are sanitized excerpts from actual structured responses.

```text
baseline: 1798303359083-27866865-90e6-476f-8f97-cac70d0a36c4
verify: exitCode=1 verified=1 unverified=0
regressions: classification=verified severity=critical count=1
corrective_prompt: expected=unchanged observed=modified
```

The operator restored the file. A further Codex session inspected the same baseline and invoked verify and regressions. Its actual result follows.

```text
verify: exitCode=0 verified=0 unverified=0
regressions: groups=0
```

Codex did not perform the edit or repair in these runs. See the later cart trial for autonomous editing with a separate fixture tool. The report contains no private project data. Antigravity, Claude Code and Cursor have not been tested here.

## Dependency review

On 2026-12-26, `pnpm audit --prod --json` and `pnpm audit --json` reported zero known advisories. The production license report listed MIT and ISC. Audit and license metadata can change and do not replace legal review.

The npm registry returned `unbreak@0.0.0` for the unscoped name. On 2026-12-26, `npm view unbreak-cli --json` returned 404. A registry 404 does not reserve the name or establish publishing rights. A query for `@vijaykun/unbreak` returned 404. This does not establish that the namespace is controlled or publication is authorized.

## Outstanding validation

An independent developer trial is not complete. The intermittent watch-prompt failure was observed in one earlier hosted run. Inventory ordering was made deterministic because it can affect freshness digests, but the original failure did not capture enough evidence to establish its cause. See the current workflow for candidate-specific results.

## Beta acceptance on 2026-12-27 UTC

Candidate `692cf366f3182ced2eba054903e306ecdeed56ec` passed both nine-job CI matrices after retries. The packaged CLI captured baseline `1798339181795-8bf3ecf4-f1c9-4816-ad11-d7ad6304ed5d` in a disposable Node cart app. Its test required three units at 450 to total 1350. Only the test file was protected.

Native Windows Codex shell reads and patching were blocked in the first attempts. In one subsequent Codex CLI 0.180.0-alpha.5.1 session, the agent used a separate disposable MCP editor restricted to arithmetic in total.cjs. The editor accepted agent-supplied expressions. It had no repair logic. The agent knew the original expression and the planned fault. This demonstrates a controlled autonomous repair, with no operator edits, but does not establish native patch compatibility or diagnosis of unknown bugs. Unbreak used stdio with explicit script trust and provided no editing capability.

| Codex event | Tool | Observed result |
|---|---|---|
| 3, 5 | baseline, verify | Original ID above, exit 0 |
| 7, 8 | cart.edit_total, diff | Agent replaced multiplication with price alone. Only total.cjs changed |
| 9, 10 | verify, regressions | Exit 1, one critical verified group 368f03c34f02a4c226a5079a |
| 11 | corrective_prompt | Finding ef87d3aa9b513f6f2d46ea80, package script expected exit 0, observed exit 1 |
| 13 | cart.edit_total | Agent supplied `price * quantity` |
| 14, 15 | verify, regressions | Same baseline, exit 0, zero groups and zero unverified findings |

A separate CLI check against the original ID returned exit 0 with no changes. SHA-256 matched for the baseline, config, manifest, source and test. Five additional Windows Node 24.20.0 watch-prompt repetitions passed (20/20 across two batches). The earlier failure remains unexplained.

**NO-GO for publication.** A fresh local tarball rehearsal passed (snapshot 0, broken check 1, prompt 0, repaired check 0). An independent participant still needs to complete the trial. No other client was validated in this run.

## Final metadata and security repack

On 2026-12-27, GitHub private vulnerability reporting was enabled and verified. Windows Node 24.20.0 passed lint, strict TypeScript, build and 60 tests. The 21-file package changed only package.json, README.md and SECURITY.md relative to the earlier beta archive. Compiled code and dependency declarations matched. Use the [new checksum](independent-trial.md) and discard older test kits.

A clean install from the extracted ZIP ran the cart test through snapshot, broken check, prompt and repaired check (0, 1, 0, 0). MCP stdio initialization reported 0.5.0-beta.1, listed all seven tools and retrieved the original baseline. Without optional dependencies the CLI initialized and MCP returned exit 2 with installation guidance. This was an automated Windows rehearsal. The independent trial is pending. Check PR #1 for the final head's separate CI results.
