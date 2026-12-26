# Unbreak

**Build more. Break less.**

Compare a local project before and after an AI coding session. Unbreak works independently of the agent and requires no account, telemetry or AI service.

## Install from source

Use Node.js 22+ and pnpm. In this checkout run

```sh
pnpm install --frozen-lockfile
pnpm run build
npm link
```

Alternatively invoke `node /absolute/path/to/dist/cli.js` in place of `unbreak`. No registry release yet.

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

Results compare script outcomes only. A failing suite can hide new failures. Run the script directly for diagnostics. See SECURITY.md for coverage limits.

## Optional browser verification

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

Navigation checks verify a unique visible link, exact destination and successful GET. Validation checks inspect the initial native :invalid state of a labelled field. Neither submits forms or invokes click handlers. Both endpoints must be listed routes. Scan and browser-enabled snapshots/checks include flows. The standalone flows command checks source pages and their configured assertions. Browser commands never start a server. Only package scripts require --trust.

Use loopback or authorize a reviewed remote origin on each invocation with e.g. `unbreak scan --allow-origin https://staging.example.org`. Set the exact same origin in config without a trailing slash. Query strings, fragments, credentials, external redirects and arbitrary flow actions are unsupported. See SECURITY.md before testing remote applications.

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
