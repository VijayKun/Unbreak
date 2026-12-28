# Reliability checks for 0.5.0-beta.3

The development branch starts at 8f38b1ac6ad28582cb666e09a0a80f9640566cf2. The published comparator is unbreak-cli@0.5.0-beta.2. Windows measurements used Node 24.20.0, npm 11.19.0 and Playwright 1.66.1. No live portfolio, personal data or remote navigation is required.

## Installer

In separate empty npm projects install either the exact published comparator or a locally packed archive with npm install --ignore-scripts. Run each probe with a fresh profile and browser cache. PowerShell example for a disposable terminal in the project:

```powershell
$env:USERPROFILE = Join-Path $PWD 'fresh-home'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $PWD 'fresh-browsers'
$env:npm_config_allow_scripts = 'example'
node node_modules/unbreak-cli/dist/cli.js browser install
```

The default beta.2 install succeeded. With the inherited allow list beta.2 exited 2 with EALLOWSCRIPTS before downloading Chromium. npm 11.19.0's resolve-allow-scripts.js reads the CLI and environment layers together for this check. [npm configuration reference](https://docs.npmjs.com/cli/v11/using-npm/config/#allow-scripts). The origin of that setting on the reported machine is unknown. The candidate installed the exact runtime and shell with the conflicting environment option present. The child still receives --ignore-scripts. With an empty offline npm cache the packaged CLI returned 2 (ENOTCACHED). A separate unavailable loopback download endpoint returned 2 with Chromium download guidance. Unit tests simulate npm nonzero and spawn failures, browser download failure and a clean runtime. The Windows Node 24 workflow additionally tests a real tarball with empty caches.

## Portfolio rehearsal

From a trusted clone with Git, Node and pnpm, run:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm --dir validation install --frozen-lockfile --ignore-scripts
pnpm run build
node dist/cli.js browser install
node validation/portfolio.mjs
```

Alternatively pass an absolute installed dist/cli.js path as the first argument. Append --before only for the beta.2 control. Install Chromium for the selected CLI beforehand. The runner creates a disposable Next.js 16.5.3 App Router static export using trailingSlash, serves the generated files on loopback and cleans up. The server deliberately serves both spellings directly. A separate browser regression test checks a redirect and verifies its destination receives no request.

Both builds reject /work/ when the configured destination is /work under exact matching. The comparator uses the canonical slash for subsequent checks. The candidate opts in to allowTrailingSlash for the read-only link. The fixture reviews build and test scripts, compares browser snapshots and captures desktop/mobile page and header shots. It masks a clock and canvas. Changing a red one-pixel header border to blue produced these results at a 1% threshold.

| Capture | Changed pixels | Percent | Review |
|---|---:|---:|---|
| Desktop page | 1,424 | 0.1099 | No |
| Desktop header | 1,424 | 2.0408 | Yes |
| Mobile page | 374 | 0.1136 | No |
| Mobile header | 374 | 1.3699 | Yes |

The controlled comparison returned 0 because visual reviews are suspected changes. The terminal, JSON and HTML retained within-tolerance counts. The original and first candidate HTML reports were 55,156 and 55,155 bytes. In a separate earlier static example, six base64 payloads accounted for 122,012 of 126,824 bytes. Image content and dimensions strongly affect size. This exercise did not establish a maximum or reproduce an oversized personal report.

## MCP

Real stdio sessions against beta.2 returned a common error for non-check reports, missing authorization, stale comparisons, busy verification and revoked execution. A browser check against the script-only snapshot returned exit 2 without explaining the missing scope in the tool summary. The new responses distinguish these cases without echoing exceptions or command output. For the combined baseline, CLI --visual is still required. MCP reports incomplete coverage rather than approving unseen images. See the [diagnostic reference](mcp.md#verification-diagnostics).
