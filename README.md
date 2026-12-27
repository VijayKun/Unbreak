# Unbreak

**Build more. Break less.**　·　v0.5.0-beta.1 · Beta

[![Verification](https://github.com/VijayKun/Unbreak/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/VijayKun/Unbreak/actions/workflows/ci.yml)
[Configuration](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/docs/configuration.md)　·　[Validation results](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/docs/validation.md)　·　[Security](https://github.com/VijayKun/Unbreak/security/policy)　·　[MIT](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/LICENSE)

A coding agent can finish a feature while accidentally removing a button, changing a protected file or breaking another route. Unbreak gives you an independent check. Save a baseline before editing, then compare files, script outcomes, browser assertions and screenshots on your machine.

No account, telemetry, hosted dashboard or AI provider is required. Unbreak works with the resulting project files and running app. It does not need an agent integration.

## Try the beta

Use Git and Node.js 22, 24 or 26 in a disposable npm project with a passing test. The package is `unbreak-cli` and the command is `unbreak`. No browser or AI account is required for file and script checks.

Once the beta is available on npm, install the exact version locally. For private testing, substitute the verified archive path from your kit for `unbreak-cli@0.5.0-beta.1`.

```sh
npm install --save-dev --save-exact unbreak-cli@0.5.0-beta.1
npx --no-install unbreak --version
```

Expect `0.5.0-beta.1`. For a local installation, prefix each `unbreak` command below with `npx --no-install`. Keep the original baseline when checking a repair.

## First check

In the root of a project you control, add `.unbreak/` to its `.gitignore`. Then run

```sh
unbreak init
unbreak protect add package.json
unbreak status
```

Review the detected scripts in `.unbreak/config.json` and their definitions in `package.json`. Use a disposable environment if you don't trust the project. Scripts inherit your user permissions.

```sh
unbreak snapshot --trust
# Edit the project. Review any script changes before continuing.
unbreak diff
unbreak check --trust
```

For a files-only baseline set `checks` to `[]`, run `unbreak snapshot`, then `unbreak diff --json`. With no configured verification, check reports incomplete coverage. Use `-b ID` to compare a specific snapshot. The newest snapshot is the default, even if a script failed.

### Example from a local verification

This fixture changed a protected manifest and made a previously passing test exit 1. The timestamp and baseline ID are omitted.

```text
PROTECTED modified "package.json"
  modified "verify.cjs"
test failed 1
critical verified "package.json" protected file expected unchanged actual modified evidence SHA-256 file inventory
critical verified "package.json" test expected exit 0 actual NEW FAILURE exit 1 evidence baseline exit 0
Regression detected
```

| Check exit | Meaning |
|---|---|
| 0 | No new verified failure. Review warnings and pre-existing failures separately. |
| 1 | New verified failure or protected change. Invalid CLI syntax may also exit 1. |
| 2 | Verification incomplete or an operational error occurred. |

## Watch a working tree

After taking a snapshot run one foreground monitor from the same project root.

```sh
unbreak watch
# Or, after reviewing the project and its scripts
unbreak watch --trust --debounce 300 --cooldown 1000
```

The default compares files and flags omitted checks as incomplete. Trusted scripts execute with your permissions, including changed source and tests. Stop with Ctrl+C or q followed by Enter. Use `unbreak report` or `unbreak prompt` from another terminal after a check finishes.

Watch reuses hashes in memory between full scans. See [performance and limits](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/docs/watch-validation.md). The startup baseline stays pinned. Review [watch options](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/docs/configuration.md#watch-mode) and the [security policy](https://github.com/VijayKun/Unbreak/security/policy) before enabling repeated execution.

## Local agent integration

Unbreak provides an optional local MCP server. See the [setup and authorization guide](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/docs/mcp.md). Codex CLI discovery and verification were tested on a synthetic Next.js fixture. Other client examples remain untested. See [earlier beta evidence](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/docs/beta-validation.md).

## Browser and visual checks

Browser checks are optional. Install Chromium with `unbreak browser install` and start your app separately. Add these settings alongside the existing fields in `.unbreak/config.json`. Adapt the URL, role and selectors to your page.

```json
{
  "browser": {
    "origin": "http://127.0.0.1:3000",
    "routes": [
      {"path": "/", "required": [{"role": "button", "name": "Save article"}]}
    ],
    "apis": ["/api/health"]
  },
  "visual": {
    "views": ["desktop", "mobile"],
    "routes": [{"path": "/", "public": true, "ready": "main", "mask": ["time"]}]
  }
}
```

```sh
unbreak scan
unbreak snapshot --browser --visual --name before-edit --trust
# Review the edits and any scripts before running the comparison.
unbreak check --browser --visual --trust --json
unbreak report --html
```

Open the printed HTML file locally. It contains the findings, before and after images, and highlighted pixel differences. Each named visual baseline keeps revision history. Approve selected images explicitly using their comparison run ID and shot keys.

### Example visual report

The [reading-room fixture](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/validation/static.html) changes a button from 16 px to 26 px. The check reports the typography change for review. That observation alone cannot establish whether the button still works.

| Viewport | Changed pixels | Image area | Outcome |
|---|---:|---:|---|
| Desktop 1440 × 900 | 6,507 | 0.5021% | Review |
| Mobile 390 × 844 | 6,507 | 1.9769% | Review |

From a source checkout, generate the complete synthetic report locally after installing Chromium. The example writes `validation/example.html` once and refuses to replace an existing file.

```sh
node validation/run.mjs static --example
```

### Install a locally built tarball

From the cloned repository, build and pack the candidate. Install the local archive in a disposable project to test that build.

```sh
pnpm run build
npm pack --ignore-scripts
mkdir unbreak-local-test
cd unbreak-local-test
npm init -y
npm install --ignore-scripts ../unbreak-cli-0.5.0-beta.1.tgz
npx --no-install unbreak --version
```

The npm registry package has not been published. The package name is `unbreak-cli`, and its executable remains `unbreak`.

## What the checks cover

| Layer | Evidence and limits |
|---|---|
| Files | SHA-256 of working bytes, including uncommitted edits. Protected paths and globs flag changes without reverting them. Ignored files, links and sensitive-name exclusions limit coverage. |
| Scripts | Compares package-script exits, including pre-existing failures. Enable Vitest JSON for individual cases. Other runners provide exit evidence only. |
| Browser | Configured HTTP routes, API GETs, required controls, links, native form validity, console and exception evidence. Explicit read-only interactions require `--interact`. Late hydration and blocked external resources can affect results. |
| Visual | Viewport, full-page and component comparisons with configurable tolerances. Fonts, OS and motion can affect results. Mobile means viewport size only. |

## When the suite already fails

If one test recovers while another breaks, the exit code and failure count can stay identical. [Configure Vitest JSON](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/docs/configuration.md#individual-vitest-cases) before the snapshot to see both transitions. Review the grouped findings and use the ID printed beside a group to focus a repair request.

```sh
unbreak snapshot --trust
# Make changes
unbreak check --trust
unbreak prompt
unbreak prompt --group <id> --json
```

Prompts are generated locally for review. They preserve uncertainty and existing failures. No repair is executed. See the [candidate measurements](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/docs/phase-4-validation.md).

## Privacy and trust

[Report vulnerabilities privately on GitHub](https://github.com/VijayKun/Unbreak/security/advisories/new). Use public issues only for non-sensitive bugs.

Keep the data directory, images and HTML reports private. Use synthetic data on public test routes. A public declaration and masks cannot guarantee that screenshots are free of personal information. Do not use real accounts. Unbreak does not start a server, upload reports, or restore files. Project scripts and visited applications can independently access the network.

Remote checks require `--allow-origin` with the exact reviewed origin. Request filtering cannot guarantee harmless GETs or click handlers. Review the [security policy](https://github.com/VijayKun/Unbreak/security/policy) before enabling scripts, screenshots or interactions.

## Development

From a source checkout, use pnpm 12.14.0. Run `pnpm install --frozen-lockfile` and `pnpm run build`. Use `node /absolute/path/to/Unbreak/dist/cli.js` from a disposable project or run `npm link` in the checkout for a global command.

After building and installing Chromium, run `pnpm run lint`, `pnpm run typecheck`, `pnpm test` and `pnpm run build`. See [Contributing](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/CONTRIBUTING.md) for fixture conventions and [validation](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/docs/validation.md) for reproducible measurements.

Next priorities include independent onboarding and browser calibration. See the [roadmap](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/ROADMAP.md) and [architecture](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/ARCHITECTURE.md).

Licensed under the [MIT License](https://github.com/VijayKun/Unbreak/blob/692cf366f3182ced2eba054903e306ecdeed56ec/LICENSE).
