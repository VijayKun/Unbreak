// Synthetic payloads isolate adapter overhead from the test framework's own runtime.
import { spawnSync } from "node:child_process";
import {
	mkdtempSync,
	readFileSync,
	writeFileSync,
	statSync,
	rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { vitest } from "../dist/tests/vitest.js";
import { deltas } from "../dist/tests/compare.js";
import { guardedJSON } from "../dist/tests/collect.js";
import { truncateSync } from "node:fs";

function synthetic(n) {
	return {
		startTime: Date.now(),
		success: true,
		numTotalTestSuites: 1,
		numPassedTestSuites: 1,
		numFailedTestSuites: 0,
		numPendingTestSuites: 0,
		numTotalTests: n,
		numPassedTests: n,
		numFailedTests: 0,
		numPendingTests: 0,
		numTodoTests: 0,
		testResults: [
			{
				status: "passed",
				name: "bench.test.js",
				assertionResults: Array.from({ length: n }, (_, i) => ({
					title: `case ${i}`,
					fullName: `case ${i}`,
					ancestorTitles: [],
					status: "passed",
					failureMessages: [],
				})),
			},
		],
	};
}
const median = (a) => [...a].sort((a, b) => a - b)[Math.floor(a.length / 2)];
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const previous = process.argv[2] && resolve(process.argv[2]);
const cwd = mkdtempSync(join(tmpdir(), "unbreak-perf-"));
const put = (p, x) => writeFileSync(join(cwd, p), x);
function run(bin, args) {
	const start = performance.now();
	const p = spawnSync(process.execPath, [bin, ...args], {
		cwd,
		encoding: "utf8",
		timeout: 45000,
		maxBuffer: 16000000,
	});
	assert.equal(p.status, 0, p.stderr || p.stdout?.slice(0, 300));
	return [Math.round(performance.now() - start), JSON.parse(p.stdout)];
}
try {
	put("oversized", "");
	const huge = join(cwd, "oversized");
	truncateSync(huge, 16777217);
	const times = [];
	for (let i = 0; i < 5; i++) {
		const start = performance.now();
		assert.throws(() => guardedJSON(huge), /oversized/);
		times.push(performance.now() - start);
	}
	console.log(
		JSON.stringify({
			rejectedBytes: statSync(huge).size,
			ms: median(times),
			maxKiB: process.resourceUsage().maxRSS,
		}),
	);
	rmSync(huge);
	assert.equal(spawnSync("git", ["init", "-q"], { cwd }).status, 0);
	put("package.json", JSON.stringify({ scripts: { test: "node make.cjs" } }));
	put("bench.test.js", "");
	put(
		"make.cjs",
		`${synthetic.toString()};if(process.env.UNBREAK_TEST_REPORT)require("node:fs").writeFileSync(process.env.UNBREAK_TEST_REPORT,JSON.stringify(synthetic(Number(require("node:fs").readFileSync("size","utf8")))))`,
	);
	put(
		"measure.cjs",
		'process.on("exit",()=>require("node:fs").writeFileSync(".unbreak/rss",String(process.resourceUsage().maxRSS)))',
	);
	run(cli, ["init"]);
	for (const n of [100, 1000, 10000]) {
		put("size", String(n));
		const fixture = synthetic(n),
			samples = [];
		const cases = vitest.parse(fixture, "unit", 0, 0);
		for (let i = 0; i < 5; i++) {
			const a = performance.now();
			const b = vitest.parse(fixture, "unit", 0, 0);
			const mid = performance.now();
			assert.equal(deltas({ cases }, { cases: b }).length, n);
			const end = performance.now();
			samples.push([mid - a, end - mid]);
		}
		const modes = [
			...(previous ? [["alpha", previous]] : []),
			["off", cli],
			["on", cli],
		];
		const config = (mode) =>
			put(
				".unbreak/config.json",
				JSON.stringify({
					manager: "npm",
					checks: ["test"],
					timeoutMs: 30000,
					protected: [],
					...(mode === "on"
						? {
								testReports: { test: { scope: "unit", format: "vitest-json" } },
							}
						: {}),
				}),
			);
		const stats = {};
		for (const [mode, bin] of modes) {
			config(mode);
			const [, snap] = run(bin, ["snapshot", "--trust", "--json"]);
			stats[mode] = { baseline: snap.baseline, ms: [], rss: [] };
		}
		for (let i = 0; i < 5; i++)
			for (const [mode, bin] of i % 2 ? [...modes].reverse() : modes) {
				config(mode);
				const stat = stats[mode];
				const start = performance.now();
				const p = spawnSync(
					process.execPath,
					[
						"--require",
						"./measure.cjs",
						bin,
						"check",
						"--baseline",
						stat.baseline,
						"--trust",
					],
					{ cwd, encoding: "utf8", timeout: 45000 },
				);
				assert.equal(p.status, 0, p.stderr || p.stdout.slice(0, 180));
				stat.ms.push(Math.round(performance.now() - start));
				stat.rss.push(Number(readFileSync(join(cwd, ".unbreak/rss"), "utf8")));
				stat.bytes = statSync(join(cwd, ".unbreak/report.json")).size;
			}
		const summary = {
			n,
			raw: Buffer.byteLength(JSON.stringify(fixture)),
			parse: median(samples.map((p) => p[0])),
			compare: median(samples.map((p) => p[1])),
		};
		for (const [mode] of modes)
			summary[mode] = {
				ms: median(stats[mode].ms),
				maxKiB: Math.max(...stats[mode].rss),
				bytes: stats[mode].bytes,
			};
		console.log(JSON.stringify(summary));
	}
} finally {
	rmSync(cwd, { recursive: true, force: true, maxRetries: 10 });
}
