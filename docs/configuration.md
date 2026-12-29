# Configuration and CLI reference

[Quick start](../README.md)

## Workflow

Run from the project root. Review package scripts, dependencies and hooks before every trusted invocation, especially after an agent edits them.

```sh
unbreak init
unbreak protect add "src/auth/**" package.json
unbreak protect list
unbreak snapshot --trust
# Let your agent work
unbreak status
unbreak diff
unbreak diff --json
unbreak check --trust
unbreak protect remove "src/auth/**"
```

The newest snapshot is active. Use `--baseline <id>` with diff or check to select an older one. IDs are the snapshot filenames without .json. Diff reports paths and change categories. Protection flags changes without reverting them.

Edit .unbreak/config.json to choose package script names, package manager, per-script timeout (1 to 3600000 milliseconds) and relative protected globs. Quote globs to prevent shell expansion. Example

```json
{"manager":"npm","checks":["build","typecheck","test"],"timeoutMs":120000,"protected":["src/auth/**"]}
```

Init detects npm, pnpm, yarn or bun and available build, typecheck, type-check and test scripts. Existing configuration is preserved. With an empty checks array, snapshot and diff work without trust and check reports incomplete verification.

## CI

Retain .unbreak locally between steps and exclude it from commits. Save the original ID and use it explicitly. Only run trusted code on isolated runners.

- Check exits 0 for no new failures, including continuing failures, 1 for a protected change or passing script that now fails, and 2 for incomplete verification or operational errors. Detected violations take priority over incomplete results after checks run.
- Snapshot saves failed results too. It returns 1 for script failure and 2 for missing, timed-out or unavailable checks. An empty snapshot check list returns 0.
- Diff exits 0 even when files changed. Invalid CLI syntax can exit 1.

Results compare script outcomes only. A failing suite can hide new failures. Run the script directly for diagnostics. See [the security policy](../SECURITY.md) for coverage limits.

## Optional browser verification

Run `unbreak browser install` to install the pinned Playwright runtime if needed and download the Chromium shell. On npm 11, a parent process can pass an allow list through `npm_config_allow_scripts`. Project installs reject this option with EALLOWSCRIPTS. Unbreak removes this single inherited option only for the cache install and still passes `--ignore-scripts`. No npm configuration file is changed. If installation fails, distinguish npm registry access from browser download access and check cache permissions. Do not disable script policy.

Run `unbreak browser install` once. Source builds use the development Playwright package. Packaged installs fetch the pinned Playwright version with npm into a user cache when needed. Both use the Chromium headless shell. Core commands require neither. Linux hosts may need Chromium system libraries.

Start your application separately. Add the following **browser** property alongside manager, checks, protected and timeoutMs in .unbreak/config.json. Use public, stable labels and static paths only.

```json
{
  "browser": {
    "origin": "http://127.0.0.1:3000",
    "routes": [
      {"path": "/", "required": [{"role": "link", "name": "Sign in"}]},
      {"path": "/login", "title": "Login", "required": [
        {"role": "button", "name": "Login"},
        {"role": "textbox", "name": "Email"},
        {"testId": "login-panel"}
      ]},
      {"path": "/settings"},
      {"path": "/dashboard"}
    ],
    "apis": ["/api/health"],
    "timeoutMs": 8000
  }
}
```

```sh
unbreak flows add login-link --from / --link "Sign in" --to /login
unbreak flows add email-required --from /login --invalid Email
unbreak flows list
unbreak flows run --json
unbreak scan
unbreak snapshot --browser --trust
# Make changes, then review scripts again
unbreak check --browser --trust --json
unbreak report
unbreak report --json
```

Navigation checks verify a unique visible link, exact destination and successful GET. Validation checks inspect the initial native :invalid state of a labelled field. Neither submits forms or invokes click handlers. Both endpoints must be listed routes. A source page with configured required controls gets a shared hydration grace period of up to 1200 ms after the initial load delay. Scan and browser-enabled snapshots/checks include flows. The standalone flows command checks source pages and their configured assertions. Browser commands never start a server. Only package scripts require --trust.

Use loopback or authorize a reviewed remote origin on each invocation with e.g. `unbreak scan --allow-origin https://staging.example.org`. Set the exact same origin in config without a trailing slash. Query strings, fragments, credentials, external redirects and arbitrary flow actions are unsupported. See [the security policy](../SECURITY.md) before testing remote applications.

### Static exports and trailing slashes

Start with the actual canonical path in both `browser.routes` and the flow. If Next.js emits `/work/` and your server redirects `/work`, configure `/work/` exactly. A redirect is still a failed direct route check.

When both spellings are served directly, you can opt in per read-only link in .unbreak/config.json. This example is the browser section.

```json
{
  "origin": "http://127.0.0.1:3000",
  "routes": [{"path": "/"}, {"path": "/work"}],
  "flows": [{"name": "portfolio", "from": "/", "link": "Work", "to": "/work", "allowTrailingSlash": true}]
}
```

The default is exact. Only one terminal slash may differ. The actual link must pass a GET without redirects. Origin, credentials, query, fragment and all other path differences still matter. Interactive clicks and direct route checks remain exact. After changing the configuration, review a scan and capture a new browser baseline. Do not replace a trusted baseline just to silence a finding.

## Reading reports

Scan, flows run, snapshot and check accept --json and replace .unbreak/report.json after completion. Report reads that last result without rerunning checks. Always check its timestamp and command. Errors before completion leave the earlier report intact.

- Critical findings are observed failures. Check compares them to a matching baseline. Exit 1 means a verified failure or protection violation.
- Warnings distinguish suspected issues such as console or network errors from unverified checks such as timeouts. Suspicions alone do not fail CI. Incomplete comparisons return 2 unless a verified regression takes precedence.
- Informational findings identify pre-existing failures. Compare runs with an unchanged browser configuration. Take a new baseline after changing routes, assertions or flows.
- A browser-only project can use an empty checks array with --browser. Omitting browser checks after a browser baseline gives incomplete coverage. A failed snapshot is still saved. Select a known-good baseline explicitly if needed.

Each finding includes route (also used for file paths), method, expected, actual, evidence, severity and classification. Dynamic names, titles and error messages appear as fingerprints. Configured public names and matching titles are readable. Cosmetic DOM changes alone do not drive classification.

## Visual regression checks

Visual checks are optional. Install Chromium with `unbreak browser install`, start your reviewed application yourself, and add a visual section beside browser. Example project configuration for a public demo page follows.

```json
{
  "manager": "npm", "checks": [], "protected": [], "timeoutMs": 120000,
  "browser": {
    "origin": "http://127.0.0.1:3000",
    "timeoutMs": 15000,
    "routes": [
      {"path": "/", "required": [{"role": "button", "name": "Menu"}]},
      {"path": "/docs"}
    ]
  },
  "visual": {
    "maxMB": 256, "threshold": 0.1, "sensitivity": 0.1,
    "settleMs": 200, "fullPage": false,
    "views": ["desktop", "mobile", "tablet",
      {"name":"compact","width":360,"height":740,"threshold":0.2}],
    "routes": [
      {"path": "/", "public": true, "ready": "main",
       "mask": ["#clock", ".advertisement"],
       "components": {"header": "header"}},
      {"path": "/docs", "public": true, "fullPage": true, "threshold": 0.3}
    ]
  }
}
```

Replace the example selectors with actual CSS selectors. Each configured mask must match. Every visual route must exist in browser.routes and be explicitly marked public. Default views are desktop 1440 × 900, mobile 390 × 844 and tablet 768 × 1024. Custom objects require a unique name and integer width and height. These are viewport sizes, without touch or physical device emulation.

```sh
unbreak visual capture --name release
unbreak visual list --json
# Change the application
unbreak visual check --name release
unbreak visual diff --json
unbreak report --html
# After inspecting the images, use the displayed run ID and selected shot keys
unbreak visual approve --run RUN_ID SHOT_KEY ANOTHER_SHOT_KEY
unbreak visual check --name release --revision REVISION_ID
unbreak visual prune
unbreak visual prune --confirm
```

Capture creates the first baseline under a new name. Default name is default. Existing names cannot be overwritten by capture. Approval creates a revision containing just the selected updates combined with unchanged baseline images. Only the latest successful comparison against the active revision is eligible. Missing components cannot be approved as images. Capture a new name for changed route, viewport-name or component sets. History is retained. Prune previews unreferenced PNGs and only removes them with --confirm. Keep .unbreak/ in .gitignore.

For a combined file, script, browser and screenshot baseline, use a fresh name.

```sh
unbreak snapshot --browser --visual --name before-change --trust
unbreak check --browser --visual --trust --json
unbreak report --html
```

Use --trust only for reviewed scripts. Combined checks use the snapshot's visual name and its latest approved revision unless overridden using --name or --revision. The first configured viewport supplies the browser observations. Visual-only commands inspect public screenshot routes without executing flows or package scripts. Browser and visual flags are independent. Review visual.items[].review in JSON to gate screenshot changes separately in CI.

A visual difference is a review warning. It does not independently set exit 1. A verified functional regression returns 1. Incomplete checks return 2 in the absence of a verified failure. A failed combined snapshot can still record the Phase 1 baseline but does not establish a visual baseline.

Threshold is the maximum changed area in percent, from 0 to 100. Route values override viewport values, followed by the project setting. Sensitivity sets pixelmatch's color distance tolerance from 0 to 1, with lower values detecting smaller changes. Both default to 0.1. Dimensions and structural changes independently trigger review. Rendering engines, fonts, responsive layout, ads, delayed hydration and moving masks may introduce false positives. Use the same browser build and OS, deterministic fixture data and a readiness selector.

The offline HTML report is written to a unique .unbreak/report-*.html file. It embeds screenshots and must be kept private. Generated reports stay local and are excluded from Git.

### Reading subtle changes

A threshold of 1 means one percent, not a fraction of one pixel. Review starts strictly above the threshold. A change can be intentional or accidental regardless of size. Lower sensitivity **values** pick up subtler color differences. To inspect every counted pixel set threshold to 0, then calibrate sensitivity separately. Neither setting suppresses independent structural checks.

In the portfolio fixture, changing a one-pixel border altered 1,424 pixels. At 1440 × 900 this was 0.1099% of the page but 2.0408% of the header. A 1% threshold requested review only for the header. Add `"components": {"header": "header"}` to the route to compare both. Check `unbreak visual diff` or `unbreak visual diff --json` for the last visual comparison. Every comparable item retains changed and percent, even within tolerance. Run `unbreak report --html` immediately after the check, before a different command replaces the report.

Mask only unstable content such as `"mask": ["time", "#decorative-canvas"]`. Each selector must exist on every applicable route. Keep the masked area fixed in size and position. A mask also hides real changes inside it. For a canvas whose rendering matters, use deterministic data and a visible readiness selector instead. Use a new named baseline when changing capture scope.

The standalone HTML embeds base64 PNGs for comparisons, including before, after and diff images. Base64 adds about one third to binary image size. Components add images alongside page captures. Reduce viewports or routes where appropriate and avoid fullPage on very long pages. Local PNG storage limits do not guarantee a small exported HTML file.

## Explicit interactions

Add an interactions array inside browser only after reviewing the application. The following sequence opens a menu, switches tabs, expands a panel and follows a client-side link. Adapt it to your page.

```json
[
  {"from":"/","role":"button","name":"Menu","visible":"menu-panel"},
  {"from":"/","role":"tab","name":"Resources","visible":"resources-panel"},
  {"from":"/","role":"button","name":"Examples","visible":"example-list"},
  {"from":"/","role":"link","name":"Docs","to":"/docs"}
]
```

Run `unbreak flows run --interact` or pass --interact to scan and browser-enabled snapshot/check. Configuration alone cannot authorize clicks. Controls must be uniquely identified by role and exact accessible name. Visible is a data-testid expected to transition from hidden or absent to visible. Destinations must be configured routes. Interactions execute in order on the same source page after screenshots. Place navigation last. Keep ordinary link and native validity checks in flows. Review SECURITY.md before enabling clicks.

## Individual Vitest cases

Use a reviewed, single-run Vitest script such as `vitest run`. After init, merge this field into .unbreak/config.json with "test" in checks. Keep your other settings.

```json
{
  "testReports": {
    "test": { "format": "vitest-json", "scope": "unit" }
  }
}
```

Merge the conditional settings into the existing Vitest test options. A minimal vitest.config.mjs looks like this.

```js
const file = process.env.UNBREAK_TEST_REPORT
export default { test: file ? { reporters: ["json"], outputFile: file } : {} }
```

Unbreak never edits scripts. Each mapped script gets its own temporary destination. Give each a distinct scope of 1–64 letters, digits, underscores or hyphens starting with a letter or digit. Use one full project per script. Change scope and take a fresh snapshot whenever filters, project selection or sharding change. A structurally valid partial run cannot always be distinguished from a complete run. Avoid watch mode and concurrent writers.

```sh
unbreak snapshot --trust
# Save the baseline ID even if existing tests failed. Edit the project.
unbreak check --trust --baseline <id>
unbreak report --html
unbreak prompt
unbreak prompt --group <group-id> --json
unbreak prompt --finding <finding-id>
```

A snapshot with known failures can exit 1. A comparison exits 1 for a verified regression, 2 for incomplete verification without a verified regression, otherwise 0. A new failing case without a prior pass is unverified at case level. A previously passing script that now fails still provides independent regression evidence. Matching failures are pre-existing, changed signatures are suspected and fixes are resolved. Missing, skipped or renamed previously executed cases lose coverage. A rename appears as removal and addition. Old snapshots support script comparisons. Capture a new baseline to enable case comparisons.

Validated with Vitest 4.1.12 JSON. Other formats including Jest, TAP and JUnit retain exit checks when left unmapped. Missing project names use the configured scope for separation. Duplicate identities, collection errors, empty suites, inconsistent counts, stale reports and inputs above 16 MiB or 50,000 assertions per script prevent comparison. Retry instability can only be flagged if the reporter exposes attempts.

For a case ID, rerun the named test file privately to inspect failures. To match a local Vitest JSON assertion exactly, compute the following in Node with the same scope, result, assertion and normalized project-relative file (forward slashes, lowercase on Windows). Keep any temporary reporter output private and remove it afterwards.

```js
import { createHash } from "node:crypto"
const key = [1, "vitest-json", scope, result.projectName ?? "", file, assertion.ancestorTitles, assertion.title]
const id = createHash("sha256").update(JSON.stringify(key)).digest("hex")
```

Prompt reads the latest check only. Rerun check after changes or another command that replaces the report. Selectors focus the repair while retaining uncertainty and prior failures as context. Review the omitted count, the full local JSON and any required authorization before following the suggested commands.

## Watch mode

Run `unbreak watch` after init and snapshot. It compares immediately, then watches for changes. It pins the newest baseline at startup unless you pass an ID. Taking another snapshot cannot move that selection. Changing or removing the pinned baseline prevents valid comparisons.

| Option | Effect |
|---|---|
| `-b, --baseline <id>` | Pin an explicit snapshot |
| `--debounce <ms>` | Quiet period after changes, default 300. Sustained changes trigger a scan after the greater of two seconds or this interval |
| `--cooldown <ms>` | Minimum wait after verification, default 1000 |
| `--trust` | Allow configured scripts to execute repeatedly |
| `--browser` | Check the configured running site |
| `--allow-origin <origin>` | Authorize this exact remote origin with browser mode |
| `--interact` | Permit reviewed read-only interactions with browser mode |

Both intervals accept whole milliseconds from 0 to 60000. Watch uses the existing script timeout. Visual checks and approvals remain separate commands.

File counts compare to the pinned baseline. Active, new, previously reported and resolved counts track verified finding groups in this session. The first comparison treats all active groups as new. A changed finding identity can close one group and open another. Incomplete checks do not establish recovery for previous script or browser failures. The resolved test count compares to the baseline. After completion use `unbreak report --json` or `unbreak prompt` in another terminal. Avoid concurrent report writers.

Stop with Ctrl+C or q followed by Enter. After a pause, review changes and start a fresh session. Exclude generated output through Git. Three successive runs with mid-check changes pause execution, even when external edits caused them. Server-only changes require a relevant local edit or manual verification.

### Incremental and full verification

Watch starts with an empty, in-memory cache. It checks the Git inventory and metadata of eligible files on every walk. Dirty or replaced files get new content hashes even when length and modification time are unchanged. A full reconciliation reads every eligible file again. The monitor prints its duration. Active verification uses a 15-second full-scan deadline. During idle time the first sweep checks metadata after about 15 seconds. The second sweep reads every byte at about 30 seconds. Active work, debounce and cooldown may defer these timers. A full pass with no new state does not rerun scripts or rewrite reports.

Unexpected changes or unavailable notifications cause full scans. In degraded mode restart watch after repairing watcher limits. Inventory errors prevent publication. If a check is superseded, wait for the next completed report. A large reconciliation may delay a pending edit. For an independent full comparison use `unbreak check --baseline <id>` with the same reviewed verification permissions after stopping the watcher.

## MCP stdio

See the [MCP guide](mcp.md) for configuration, launch permissions and untested client examples. The `mcp` command supports `--root`, `--allow-verify`, `--trust`, `--browser`, `--interact` and `--allow-origin`. Agent-supplied tool arguments cannot enable these permissions. Run one writer per project and inspect stale or incomplete results.

## Onboarding

See [setup profiles and read-only diagnostics](onboarding.md). Existing configurations retain their original format.

See [project-local client settings](connect.md) for stdio configuration locations, permissions and recovery.

## Verification scope

[Quick, Standard and Full](profiles.md) select per-invocation coverage. No settings migration is required.

## Local report options

Run `unbreak report --html --compact` after the desired check. Each unique PNG is integrity checked and embedded once. JavaScript must be enabled to display duplicates and filters. Route, viewport, component and changed/review controls filter comparison cards. Severity filters findings and groups. Totals always describe the original report. Zero changed pixels can still require structural review. Within tolerance means the configured policy accepted a difference. Filters never approve evidence or alter JSON. The default HTML works without scripts.

Named checks add elapsedMs for comparison through assessment, excluding CLI startup and final persistence. Live stages appear on interactive stderr outside CI, except with --json. The concise view counts pre-existing observations and unchanged images. Use report --json for individual records.
