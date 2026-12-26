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

Codex did not perform the edit or repair in these runs. The complete autonomous editing workflow remains unverified. The report contains no private project data. Antigravity, Claude Code and Cursor have not been tested here.

## Dependency review

On 2026-12-26, `pnpm audit --prod --json` and `pnpm audit --json` reported zero known advisories. The production license report listed MIT and ISC. Audit and license metadata can change and do not replace legal review.

The npm registry returned `unbreak@0.0.0` for the unscoped name. On 2026-12-26, `npm view unbreak-cli --json` returned 404. A registry 404 does not reserve the name or establish publishing rights. A query for `@vijaykun/unbreak` returned 404. This does not establish that the namespace is controlled or publication is authorized.

## Outstanding validation

An independent developer trial is not complete. The intermittent watch-prompt failure was observed in one earlier hosted run. Inventory ordering was made deterministic because it can affect freshness digests, but the original failure did not capture enough evidence to establish its cause. See the current workflow for candidate-specific results.
