# 0.6 onboarding field notes

Windows, Node 24.20.0, npm 11.19.0. These are assisted engineering runs. No human configuration time or independent acceptance was measured.

## Basic

Run `node validation/onboarding.mjs` after building. The prepared 100-file Git project includes index.html. The harness changes that file and requires a protected diff. After removing a hard-link requirement in restricted Windows environments, configuration took 268 ms, standalone snapshot 740 ms and diff 501 ms (1,509 ms total). A separate run combining setup with capture took 525 ms plus 483 ms for diff (1,008 ms total, two commands). No downloads. A disposable copy of the portfolio also detected a protected next.config.ts edit in the restricted environment.

## Full

Two development builds used clean copies of the prior Next.js portfolio source, prepared with the typecheck script and Git ignore rules. Both used a previously reviewed seven-route configuration with the loopback port adapted automatically. The second run used the code at dc241e4 before the fresh-config write was simplified. This path reuses settings and never executes that write.

| Stage | First run, seconds | Repeat, seconds |
|---|---:|---:|
| npm ci --ignore-scripts | 32.17 | 30.27 |
| Local tarball install | 4.62 | 4.13 |
| Empty-cache browser install | 58.03 | 92.93 |
| Wait for server and adapt config | 0.19 | 0.20 |
| Full setup including baseline | 43.28 | 47.93 |
| First unchanged check | 36.80 | 39.75 |
| Wall time | 175.23 | 215.42 |

Seven operations from the prepared checkout include a separate server start, configuration import and the five CLI operations in the table. The measured workflow used `setup --non-interactive --profile full --trust --visual --snapshot` then `check --trust --browser --visual --json`. The disposable server was started before the trusted build populated its static export. A separate doctor --probe succeeded after timing. Neither run copied node_modules, snapshots or browser caches.

Both runs returned zero. Three scripts, seven routes, two API checks and two navigation assertions passed. All 24 page and header comparisons were unchanged. Sixteen pre-existing console and network observations remain. The earlier beta.3 test recorded nine essential commands and 282 seconds including checksum verification, a failed first capture and loopback recovery. Different downloads, concurrent workloads, reused configuration and recovery time prevent attributing the timing difference to setup alone. A new Full profile covers only / until expanded by the operator.
