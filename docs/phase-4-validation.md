# Phase 4 candidate measurements

Windows, Node 24.20.0, npm script runner, local disposable Git project. Build both revisions and run `node validation/evidence.mjs <path-to-alpha-dist/cli.js>`. Five paired checks per size with alternating order. Wall times include CLI startup, Git, npm and synthetic report production. The disabled script emits no cases. Parser and comparator medians use in-memory passed assertions. Peak RSS is the maximum for the CLI process alone. Bytes refer to the raw fixture and persisted report.json.

| Cases | Input bytes | Parse ms | Compare ms | Alpha / off / on ms | Peak KiB alpha / off / on | Report bytes on |
|---:|---:|---:|---:|---|---|---:|
| 100 | 10,295 | 0.85 | 0.11 | 1463 / 1499 / 1504 | 51260 / 51616 / 52356 | 40,814 |
| 1,000 | 102,097 | 6.10 | 0.50 | 1853 / 1654 / 1735 | 51340 / 51724 / 55212 | 396,317 |
| 10,000 | 1,038,099 | 72.37 | 12.16 | 1835 / 1759 / 2068 | 52412 / 52716 / 89184 | 3,951,320 |

Alpha reports occupied 280 bytes and disabled candidate reports 958 bytes. A 16,777,217-byte sparse input was rejected in 0.052 ms median over five attempts with harness peak RSS 45,212 KiB. The 10,000-case comparator and roughly 36 MiB peak increase met their proposed budgets. The isolated repeat stayed within the 10% disabled budget. An earlier run overlapping other validation measured 1984/2147, 1438/1515 and 1143/1375 ms for alpha/off respectively. The last pair exceeded 10%. Treat the timing budget as provisional until measured on a quiet dedicated runner.

## Detection checks

The compiled CLI ran Vitest 4.1.12 against five synthetic cases. Two failed both before and after, with identical nonzero exits. The comparison identified one regression, one resolution, one continuing failure, and two unchanged cases. The test also verifies group and finding selection, HTML output, stale context refusal and exclusion of the synthetic secret.

The [existing application matrix](validation.md) was rerun with `node validation/run.mjs next static react`. All 12 expected outcomes per fixture matched, with zero recorded false positives or negatives across those 36 cases. Neither this matrix nor the synthetic timing sample estimates accuracy on arbitrary projects.

## Package

The 0.3.0 archive measured 26,536 bytes compressed and 84,308 unpacked. The 0.4.0 candidate measured 35,018 and 115,287 respectively (+8,482 and +30,979). Its 18 entries comprised compiled modules, manifest, README, security policy and license. Installation into a fresh npm project with lifecycle scripts disabled succeeded. The installed binary compared two real Vitest runs with one failure each and emitted one verified regression, one resolution and a JSON prompt. This automated smoke test does not satisfy the independent developer trial.

## Final candidate follow-up

On Windows Node 24.20.0 the five-pair follow-up on a1ef8f9 used the same alpha comparator and synthetic inputs. The 100 / 1,000 / 10,000 case median times in ms were 1586 / 1584 / 1612 for alpha, 1612 / 1613 / 1642 with evidence off and 1787 / 1693 / 2092 with evidence on. The disabled increase was below 2% in each set. At 10,000 cases parsing took 84.89 ms, comparison took 13.67 ms and peak CLI RSS increased from 52,380 to 88,312 KiB. The 16 MiB plus one byte rejection took 0.060 ms median. These observations meet the proposed local targets on this workstation. Dedicated-hardware replication remains outstanding.

Use the [independent task sheet](independent-trial.md) for separate human verification. The automated package trial is insufficient for this gate.
