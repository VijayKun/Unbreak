# Phase 5.5 watch measurements

## Final idle policy

The active inventory implementation initially used 15-second full scans even when no edits occurred. A matched 61-second idle measurement at 5,000 files showed **6,173 ms CPU** compared with 5,797 ms for Phase 5. The final policy checks metadata after 15 seconds of inactivity and reads all files at approximately 30 seconds. Active verification retains a 15-second deadline. A metadata inconsistency, missing watcher or ambiguous observation forces a full read. A silent event loss combined with unchanged metadata can delay detection until the next full pass.

For the repeat, an otherwise idle workstation ran the two builds serially on the same fixture with a 61-second wait after initial verification and no edits. To repeat with a trusted checkout, build the earlier revision separately and run `node validation/watch.mjs --idle-against /path/to/phase5/dist/cli.js 5000`.

| Build | CPU ms / idle wall ms | One core | Peak RSS MiB | Startup ms | Shutdown ms |
|---|---:|---:|---:|---:|---:|
| Phase 5 (8219bca) | 5861 / 61011 | 9.61% | 72.0 | 10588 | 31 |
| Phase 5.5 final idle schedule | 2891 / 61018 | 4.74% | 97.8 | 7161 | 37 |

Both produced one report and no idle re-verification. The updated monitor recorded 5,779 ms for the first full hash and 5,685 ms for the next. The CPU saving comes with higher memory usage. A single paired run does not quantify variability across machines or over hours.

### Final edit verification

With the final idle policy, `node validation/watch.mjs 5000` produced two launches with 11 reports each. The first overlapped local tests. Across 20 bursts the median was **897.5 ms**, versus 8,418 ms in Phase 5, and p95 was **1,046 ms**. The old sample used only five bursts. These numbers describe this fixture and workstation.

| Run | Startup ms | Idle CPU / wall ms | Peak MiB | Quit ms | Full ms | Burst times in ms |
|---|---:|---:|---:|---:|---|---|
| 1 | 8580 | 2125 / 34629 | 155.9 | 61 | 6876, 5172 | 895, 874, 859, 737, 820, 798, 878, 968, 881, 916 |
| 2 | 5626 | 2798 / 35723 | 155.2 | 38 | 4555, 5856 | 939, 900, 923, 1046, 1046, 908, 922, 845, 845, 905 |

## Repeated size sweep before idle tuning

These data measure the incremental implementation with 15-second full hashing before the final idle scheduling change. The following timings do not represent the final idle policy. The 5,000-file edit target is also checked under the final policy separately.

Windows 10.0.26300, AMD Ryzen 7 7735U, Node 24.20.0. For the original cadence use the implementation at cf518f1. After a build, run `node validation/watch.mjs 100 1000 5000 10000 50000`. Omit the last argument for a shorter run. This creates disposable Git repositories, 100 files per directory, 1 KiB per file plus .gitignore, with no package scripts or browser. Debounce and cooldown were both 100 ms.

Each size gets two process launches. Round 1 starts cold with an empty Unbreak cache. Round 2 reuses the same fixture with a new process and potentially warmer OS caches. OS caches were never forcibly cleared. Each launch times its initial verification, waits through one complete idle reconciliation, then measures ten bursts of ten writes to one file. Each burst waits for a published report. Median averages the middle two values. Nearest-rank p95 is the maximum of ten, a small sample. All ten launches produced exactly eleven reports each.

All times are milliseconds. CPU is process user plus system time divided by measured idle wall time, expressed as a share of one core. It includes the inventory worker and excludes Git subprocesses. RSS is the process high-water mark in MiB before shutdown. Quit measures sending q and waiting for exit from an idle monitor. Full lists the worker-reported durations of all full scans, starting with initialization. File preparation and snapshot creation are outside the timings.

| Files | Run | Startup | Median | p95 | Idle CPU / wall | CPU | Peak RSS | Quit | Full |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 100 | 1 | 1090 | 463 | 484 | 235 / 15325 | 1.53% | 79.1 | 30 | 270, 277 |
| 100 | 2 | 950 | 476 | 576 | 249 / 15305 | 1.63% | 79.1 | 48 | 246, 229 |
| 1000 | 1 | 3158 | 756 | 810 | 719 / 15992 | 4.50% | 88.7 | 33 | 1949, 1427 |
| 1000 | 2 | 2603 | 600.5 | 709 | 703 / 16077 | 4.37% | 90.8 | 38 | 1515, 1458 |
| 5000 | 1 | 6440 | 1006.5 | 1077 | 2391 / 19778 | 12.09% | 171.5 | 45 | 5103, 5368 |
| 5000 | 2 | 5338 | 853 | 963 | 1672 / 18447 | 9.06% | 172.1 | 26 | 4074, 4055 |
| 10000 | 1 | 12919 | 1355.5 | 10922 | 4250 / 24263 | 17.52% | 247.0 | 51 | 10938, 10261, 10005 |
| 10000 | 2 | 11889 | 917 | 1447 | 4625 / 25489 | 18.15% | 247.4 | 47 | 9896, 11475 |
| 50000 | 1 | 51149 | 6421.5 | 54916 | 17452 / 55079 | 31.69% | 558.3 | 99 | 45825, 43754, 40683, 50962, 42111 |
| 50000 | 2 | 45975 | 4450 | 44809 | 15343 / 49742 | 30.85% | 578.9 | 116 | 41408, 37312, 42104, 39316 |

## Combined edit results

Each row pools 20 edit bursts. Nearest-rank p95 selects the 19th ordered sample. The per-run table and raw data retain the slower outliers.

| Files | Median ms | p95 ms |
|---:|---:|---:|
| 100 | 463 | 512 |
| 1,000 | 694 | 801 |
| 5,000 | 943 | 1,031 |
| 10,000 | 1,316.5 | 1,447 |
| 50,000 | 5,001 | 45,429 |

## Comparison with Phase 5

At 5,000 files the [old fixture](watch-validation.md) recorded 8,418 ms median and 14,384 ms startup. Both new runs beat the 2,000 ms median target. Startup fell to 6,440 and 5,338 ms. At 100 files the old median was 718 ms. The earlier sample had five bursts per size and reported sampled RSS, so its memory numbers cannot be compared as peaks.

In this original sweep idle CPU did not consistently improve. The earlier 5,000-file sample was 1,610 / 15,617 ms (10.3% of a core), versus 12.09% and 9.06% here. The old timer sampled late during synchronous work. This run samples via IPC after full reconciliation. Other local validation and fixture preparation overlapped parts of the measurements. These are workstation observations, not controlled hardware guarantees. The later trust polling optimization affects authorized sessions only.

A full reconciliation can dominate p95, as the 10,000-file first run shows. Full hashing still scales with bytes and incremental walks still enumerate Git and stat eligible files. The cache and worker require memory. No claim of constant-time edits, low idle cost on very large trees or performance on remote filesystems is warranted.

## Edit samples

```csv
files,run,ms1,ms2,ms3,ms4,ms5,ms6,ms7,ms8,ms9,ms10
100,1,469,443,438,476,464,451,468,447,462,484
100,2,576,423,398,512,390,497,461,498,491,392
1000,1,801,776,810,751,790,702,761,735,676,686
1000,2,562,613,587,600,593,588,601,604,709,709
5000,1,1020,1031,950,938,1077,994,970,1027,1019,934
5000,2,798,963,833,948,921,691,861,577,845,929
10000,1,1362,1356,1305,1355,1348,1329,1309,1370,1363,10922
10000,2,1447,1324,988,917,866,881,954,880,913,917
50000,1,3368,4013,4085,43982,6723,6997,54916,5356,6120,45429
50000,2,4677,4161,5135,44809,4223,3917,4867,41797,4078,3929
```
