# Verification performance and reporting

Phase 3 is b1ba7ad2512a207f4c26d03270d9baf3edcfe02f. Phase 4 uses the development archive built alongside this document. Both identify as 0.6.0-dev.0. No publication.

## Method

Windows 10.0.26300, Ryzen 7 7735U, 16 GB RAM, Node 24.20.0, npm 11.19.0. See [repeat measurements](profiles.md#repeat-measurements). Each Git fixture has one manifest and the remaining files are tiny JavaScript sources. These are separate invocations of installed CLIs. The first process after snapshot is a cold process only, with potentially warm disk caches. Three additional runs determine the warm median. Three edits per running watch include debounce and publication. Nearest-rank p95 is the maximum with these small samples. Treat tail measurements as observations, not population estimates.

Peak CLI RSS includes threads. CPU is process user plus system time in ms, excluding external Git, script and browser processes. JSON sizes are on-disk reports. The 100 through 10,000 Phase 3 records are retained measurements, 50,000 was added for both versions. The first two Phase 4 sizes overlapped the tail of the test suite. Background activity and filesystem cache state vary. Watch has no new inventory algorithm. Differences in unchanged code paths cannot be attributed to this patch.

## Profiling

An external Node preload timed filesystem, hash, JSON, Git and worker calls on a separate 5,000-file scan. Durations below are cumulative per operation and overlap across threads. They must not be summed as wall time.

| Stage | Phase 3 ms | Phase 4 ms |
|---|---:|---:|
| Four Git subprocesses | 299 | 266 |
| Worker online, four launches summed | 283 | 0 |
| Directory reads | 10 | 6 |
| JSON parse including baseline | 4 | 2 |
| JSON stringify including digests | 5 | 3 |
| Writes and rename | 2 | 3 |

One original worker spent 1,024 ms opening files, 95 ms checking paths, 57 ms checking handles, 40 ms reading, 37 ms closing and 9 ms hashing 1,250 files. The replacement overlaps up to ten opens through the filesystem pool. A standalone open strategy experiment on 5,000 paths took 809 and 877 ms with ten pending opens. This excluded inventory and CLI work. In the new instrumented full scan, path and handle checks took 245 and 151 ms, reads 120 ms, closes 78 ms and hash updates and digests 20 ms across the process. Async open wait overlaps these operations. The original synchronous hook does not time that wait. A single shared reader may be less efficient for large files on highly parallel storage.

Every eligible file is still hashed. The 5,000-file median fell 40.6% and peak RSS fell 51.7%. The one-second target remains open. These fixtures do not establish performance on network drives or repositories dominated by binary assets.

## Synthetic repositories


| Files | Phase | First ms | Warm median / p95 ms | Peak MiB | Warm CPU ms | Watch median / p95 ms | Watch peak MiB / session CPU ms | JSON B |
|---|---|---|---|---|---|---|---|---|
| 100 | 3 | 781 | 781 / 805 | 57.8 | 390 | 505 / 556 | 79.7 / 733 | 1315 |
| 100 | 4 | 439 | 410 / 426 | 60.2 | 218 | 365 / 386 | 80.3 / 499 | 1335 |
| 1000 | 3 | 1486 | 1278 / 1363 | 129.2 | 1374 | 502 / 521 | 88.9 / 1327 | 1315 |
| 1000 | 4 | 577 | 601 / 606 | 65.7 | 499 | 473 / 489 | 89 / 905 | 1335 |
| 5000 | 3 | 2585 | 2064 / 2116 | 151.5 | 2733 | 789 / 798 | 138.2 / 3827 | 1315 |
| 5000 | 4 | 1308 | 1225 / 1227 | 73.2 | 1484 | 610 / 636 | 139.1 / 2609 | 1336 |
| 10000 | 3 | 3745 | 3565 / 3592 | 158.1 | 4858 | 1100 / 1119 | 178.6 / 7640 | 1315 |
| 10000 | 4 | 2042 | 1983 / 2027 | 80.6 | 2562 | 727 / 871 | 179.2 / 4639 | 1336 |
| 50000 | 3 | 14646 | 11275 / 12935 | 197.3 | 15124 | 3365 / 3610 | 505.2 / 26328 | 1315 |
| 50000 | 4 | 7923 | 7840 / 7980 | 174.9 | 11936 | 2843 / 3049 | 500.8 / 21812 | 1336 |

## Portfolio

| Profile | Phase | Runs ms | Median / p95 ms | Peak MiB | Median CPU ms | JSON B |
|---|---|---|---|---|---|---|
| standard | 3 | 18942, 16275 | 17608.5 / 18942 | 54.9 | 233.5 | 1580 |
| standard | 4 | 16576, 16628 | 16602 / 16628 | 55 | 280.5 | 1602 |
| full | 3 | 37301, 39003 | 38152 / 39003 | 285.5 | 9179 | 78234 |
| full | 4 | 37961, 37155 | 37558 / 37961 | 253.6 | 8202.5 | 78256 |

Both installations used the same disposable Next.js static export, snapshot, typecheck, lint and build scripts. Full recorded seven functional pages, 40 probes, four visual routes, page and header comparisons across desktop, tablet and mobile, 16 pre-existing observations and no new failures. The two traced runs had identical visual items. No individual test reporter was configured. The small Full median difference (594 ms) is within run variability. No reliable speedup is established for the whole portfolio.

| Additional traced Full run | Phase 3 ms | Phase 4 ms |
|---|---:|---:|
| Launch (3 processes to 1) | 295 | 103 |
| Browser close | 170 | 71 |
| 17 contexts | 86 | 75 |
| 15 new pages | 1208 | 1103 |
| 15 navigations | 2463 | 2436 |
| 12 page captures | 2317 | 2321 |
| 12 component captures | 869 | 827 |
| Standard HTML file write only | 45 | 44 |

An isolated replay of the 24 unchanged PNG pairs through difference (decode, compare and encode, excluding disk I/O) took 1,563 and 1,033 ms on Phase 3 and 1,156 and 1,008 ms on Phase 4 in ABBA order. Every generated difference PNG matched its stored digest. Separate navigation and context work remains necessary for responsive coverage and storage isolation.

## Offline exports

| Portfolio | Reference bytes | New default bytes | Compact bytes | Reduction vs reference |
|---|---:|---:|---:|---:|
| Original edited report, eight reviews | 14,647,447 | 14,650,932 | 13,240,175 | 9.6% |
| Unchanged replay | 14,634,127 | 14,636,968 | 9,058,263 | 38.1% |

The edited fixture was regenerated from copied JSON and PNGs. One local export measured 1,664 ms default and 1,607 ms compact including startup. Chromium with networking disabled decoded all 72 compact image slots and matched their SHA-256 digests against the JSON. All five filters worked. Gains depend on image duplication. Compact requires JavaScript for repeated images and filters, retains the same sensitive pixels and does not shrink the on-disk evidence store. Use standard HTML where scripts are disabled.
