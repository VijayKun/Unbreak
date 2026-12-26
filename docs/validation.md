# Alpha validation • v0.3.0

The final local run matched 36 of 36 expected scenario outcomes across three small synthetic projects. Each project ran nine introduced changes and three controls. No unexpected scored signals, missing signals, incomplete results or extra suspected functional warnings were observed. These results describe these fixtures only. They are not an estimate of accuracy in arbitrary projects.

## Reproduce from the checkout

```sh
pnpm install --frozen-lockfile
pnpm run build
node dist/cli.js browser install
pnpm --dir validation install --frozen-lockfile --ignore-scripts
node validation/run.mjs next static react
```

The runner creates disposable Git projects inside validation/run-*, listens on ephemeral loopback ports, disables Next telemetry and closes and removes its projects on exit. Each RESULT line is JSON with the input sizes, timing, signals and per-case exit codes. A mismatch gives a nonzero runner exit. To run only the static fixture, skip the separate validation installation and use `node validation/run.mjs static`. Add `--example` to retain the offline typography comparison in validation/example.html if it does not already exist. Reports are ignored by Git.

## Measurement conditions

Windows 10.0.26300, AMD Ryzen 7 7735U, Node 24.20.0, pnpm 12.14.0, Playwright 1.66.1 Chromium headless shell. Next.js 16.5.3 uses App Router, a client component and a webpack static export. React 19.3.1 uses esbuild 0.28.2 and a client-rendered path selection. The static site uses HTML, CSS and native JavaScript. A shared Node loopback server serves each build and provides scenario state and health endpoints.

All three expose / and /details, a collection link, a required email form, a counter and a variable clock. Browser checks cover two routes, one explicit API GET, one link destination, one validity assertion and one required button. Visual checks cover the public home page on desktop 1440 × 900 and mobile 390 × 844 at DPR 1 with a masked clock.

Each number is **one elapsed wall-clock sample in milliseconds** measured around a separate CLI process, including startup and any browser launch. Installation and fixture construction are excluded. Machines, caching and scheduling affect timing. Sizes are counts and bytes of the files hashed at the first snapshot, excluding dependencies, build outputs, Git and Unbreak data. PNG bytes count deduplicated files at the initial visual baseline and after all cases, before cleanup.

| App | Files / bytes | Init | Snapshot | Core | Scan | Visual | Combined snapshot | Combined check | HTML | PNG bytes initial / final |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Next.js | 10 / 2316 | 344 | 12455 | 9431 | 1350 | 2075 | 3189 | 3131 | 292 | 27539 / 183417 |
| Static HTML | 7 / 2001 | 346 | 1765 | 1648 | 1219 | 2096 | 3109 | 3112 | 293 | 27538 / 183409 |
| React SPA | 9 / 2542 | 367 | 1907 | 1774 | 1275 | 1987 | 3183 | 3207 | 291 | 27539 / 183417 |

Snapshot and core checks run the actual build and syntax test. The Next core check benefits from the previous build cache. The runner switches to just the syntax test for subsequent browser and combined checks so those checks do not rebuild a site while serving it. Scan measures functional inspection. Visual measures a clean visual comparison. Combined includes file hashing, the syntax test, browser checks and both screenshot comparisons. HTML reads the combined result and embeds the images.

## Detection matrix

The scorer compares unique verified methods or visual property categories against the expected signal. Type, shift and overflow refer to font size, x coordinate and horizontal scroll evidence. Visual changes are suspected differences and exit 0. An unexpected category, incomplete coverage or wrong exit is a false positive (FP) in this table. A missing expected positive signal is a false negative (FN). Warnings outside visual review are counted separately in the runner. This is scenario-level scoring and does not assess every pixel, repeated error or element.

| App | Controlled change | Expected | Observed | FP | FN | Exit | ms |
|---|---|---|---|---:|---:|---:|---:|
| Next.js | Build preflight throws | build | build | 0 | 0 | 1 | 1680 |
| Next.js | Protected policy edited | protected file | protected file | 0 | 0 | 1 | 2174 |
| Next.js | Save button removed | required | required | 0 | 0 | 1 | 3249 |
| Next.js | Wrong Collection href | navigation collection | navigation collection | 0 | 0 | 1 | 2195 |
| Next.js | Health GET returns 503 | API GET | API GET | 0 | 0 | 1 | 2166 |
| Next.js | Uncaught render error | exception | exception | 0 | 0 | 1 | 2148 |
| Next.js | Harmless copy edit | none | none | 0 | 0 | 0 | 2093 |
| Next.js | 650 ms delayed render | none | none | 0 | 0 | 0 | 2651 |
| Next.js | Button 16 → 26 px | type | type | 0 | 0 | 0 | 2116 |
| Next.js | Button moved 60 px | shift | shift | 0 | 0 | 0 | 2123 |
| Next.js | Mobile content widened | overflow | overflow | 0 | 0 | 0 | 2064 |
| Next.js | Masked clock changes | none | none | 0 | 0 | 0 | 2069 |
| Static HTML | Build preflight throws | build | build | 0 | 0 | 1 | 1550 |
| Static HTML | Protected policy edited | protected file | protected file | 0 | 0 | 1 | 1971 |
| Static HTML | Save button removed | required | required | 0 | 0 | 1 | 3237 |
| Static HTML | Wrong Collection href | navigation collection | navigation collection | 0 | 0 | 1 | 1984 |
| Static HTML | Health GET returns 503 | API GET | API GET | 0 | 0 | 1 | 1993 |
| Static HTML | Uncaught render error | exception | exception | 0 | 0 | 1 | 2026 |
| Static HTML | Harmless copy edit | none | none | 0 | 0 | 0 | 1976 |
| Static HTML | 650 ms delayed render | none | none | 0 | 0 | 0 | 2520 |
| Static HTML | Button 16 → 26 px | type | type | 0 | 0 | 0 | 2026 |
| Static HTML | Button moved 60 px | shift | shift | 0 | 0 | 0 | 2060 |
| Static HTML | Mobile content widened | overflow | overflow | 0 | 0 | 0 | 2000 |
| Static HTML | Masked clock changes | none | none | 0 | 0 | 0 | 1987 |
| React SPA | Build preflight throws | build | build | 0 | 0 | 1 | 1666 |
| React SPA | Protected policy edited | protected file | protected file | 0 | 0 | 1 | 2286 |
| React SPA | Save button removed | required | required | 0 | 0 | 1 | 3400 |
| React SPA | Wrong Collection href | navigation collection | navigation collection | 0 | 0 | 1 | 2029 |
| React SPA | Health GET returns 503 | API GET | API GET | 0 | 0 | 1 | 1945 |
| React SPA | Uncaught render error | exception | exception | 0 | 0 | 1 | 2024 |
| React SPA | Harmless copy edit | none | none | 0 | 0 | 0 | 2005 |
| React SPA | 650 ms delayed render | none | none | 0 | 0 | 0 | 2742 |
| React SPA | Button 16 → 26 px | type | type | 0 | 0 | 0 | 2132 |
| React SPA | Button moved 60 px | shift | shift | 0 | 0 | 0 | 2190 |
| React SPA | Mobile content widened | overflow | overflow | 0 | 0 | 0 | 2029 |
| React SPA | Masked clock changes | none | none | 0 | 0 | 0 | 2006 |

The build case uses a valid preflight script that throws at runtime. An earlier trial used a syntax error and also failed the syntax test, so the final fixture isolates build failure. Protected edits, route assertions, API, exceptions, copy and delay use browser-enabled checks. The last four rows per app use visual checks only. The copy control therefore tests functional classification, not visual equivalence.

## Boundaries

No authenticated routes, server rendering under production load, destructive workflows, client-side API payload validation, large repositories or other browser engines were tested here. The Next export is served by the fixture server, not a Next production server. A link probe checks its destination and GET status. Explicit clicks are covered separately by Vitest. Some visually harmless changes legitimately trigger review. Mask movement, fonts, late hydration and browser differences remain sources of noise.
