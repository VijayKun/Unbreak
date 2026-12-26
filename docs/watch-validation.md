# Phase 5 watch validation

For the incremental implementation see [Phase 5.5 measurements](inventory-validation.md). The following measurements and harness description are historical.

Windows 10.0.26300, AMD Ryzen 7 7735U, Node 24.20.0. At commit 8219bca, run `pnpm run build` then `node validation/watch.mjs`. The harness creates disposable Git projects with 1 KiB files in batches of 100 per directory, one .gitignore, no configured scripts or browser and 100 ms debounce and cooldown. Each burst rewrites one file ten times. Latency includes inventory checks, report publication and console observation.

| Data files | First report | Idle CPU / wall (ms) | Sampled RSS | Median burst | All five burst times (ms) |
|---:|---:|---:|---:|---:|---|
| 100 | 965 ms | 407 / 18,076 | 47.4 MiB | 718 ms | 718, 709, 770, 707, 757 |
| 5,000 | 14,384 ms | 1,610 / 15,617 | 50.7 MiB | 8,418 ms | 12883, 8853, 8418, 6143, 6211 |

Each project completed exactly six reports including startup, with no extra idle verification. The CPU counter covers the monitor process only, including a reconciliation, and excludes Git subprocesses. RSS is a sample, not peak usage. A 250 ms sampling preload writes into the excluded .unbreak directory. The intended idle wait was 18 seconds. Actual sampled intervals differ because synchronous scans delay the sampler.

Large trees showed substantial latency. The implementation rehashes eligible files before and after verification to detect concurrent changes. This can delay shutdown and consume a significant share of idle CPU. Benchmark an incremental inventory with periodic full reconciliation before claiming low overhead on large repositories.

The Windows run passed 52 tests across five suites. The seven watch tests cover interval validation, bursts, ignores, file replacement and renames, fixed snapshots, prompt staleness, serialization, execution pauses, timeout, shutdown and self-trigger limits. The Next.js, static HTML and React fixtures matched all 36 previously defined expectations.
