// Run against prepared builds, using isolated synthetic Git projects.
// Optional --project benchmarks an existing, explicitly trusted disposable fixture.

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const cli = resolve(process.argv[2] ?? "dist/cli.js");
const temp = mkdtempSync(join(tmpdir(), "unbreak-measure-"));
const hook = join(temp, "metrics.cjs"),
	stats = join(temp, "stats.json");
writeFileSync(
	hook,
	`if(require("node:worker_threads").isMainThread)process.on("exit",()=>{const {maxRSS,userCPUTime,systemCPUTime}=process.resourceUsage();require("node:fs").writeFileSync(${JSON.stringify(stats)},JSON.stringify({peakMiB:+(maxRSS/1024).toFixed(1),cpuMs:Math.round((userCPUTime+systemCPUTime)/1000)}))})`,
);
function run(cwd, ...args) {
	const start = performance.now();
	const p = spawnSync(
		process.execPath,
		["--require", hook, cli, ...args, "--json"],
		{ cwd, encoding: "utf8", timeout: 240000, maxBuffer: 8000000 },
	);
	const ms = Math.round(performance.now() - start);
	assert.equal(p.status, 0, p.stderr || p.stdout.slice(-450));
	const r = JSON.parse(p.stdout);
	assert.equal(r.exitCode, 0);
	if (args[0] === "check") assert.equal(r.verification.incomplete, false);
	return {
		ms,
		...JSON.parse(readFileSync(stats)),
		bytes: statSync(join(cwd, ".unbreak/report.json")).size,
		profile: r.verification.profile,
		images: r.visual?.items.length,
		preExisting: r.summary["pre-existing"],
	};
}
async function watch(cwd, n) {
	const start = performance.now();
	const p = spawn(
		process.execPath,
		[
			"--require",
			hook,
			cli,
			"watch",
			"--quick",
			"--debounce",
			"100",
			"--cooldown",
			"0",
		],
		{ cwd },
	);
	let out = "";
	p.stdout.on("data", (s) => {
		out += s;
	});
	p.stderr.on("data", (s) => {
		out += s;
	});
	const until = async (test) => {
		const t = Date.now();
		while (!test()) {
			if (Date.now() - t > 240000) throw Error(out.slice(-200));
			await wait(10);
		}
	};
	try {
		await until(() => out.includes("Verified at"));
		const initial = Math.round(performance.now() - start),
			edits = [];
		for (let i = 0; i < 3; i++) {
			const t = performance.now();
			writeFileSync(join(cwd, "0.js"), String(i));
			await until(() => out.split("Verified at").length >= 3 + i);
			edits.push(Math.round(performance.now() - t));
		}
		const report = join(cwd, ".unbreak/report.json");
		assert.equal(JSON.parse(readFileSync(report)).changes.length, 1);
		p.stdin.write("q\n");
		await until(() => p.exitCode !== null);
		assert.equal(p.exitCode, 0);
		console.log(
			JSON.stringify({
				n,
				initial,
				edits,
				bytes: statSync(report).size,
				...JSON.parse(readFileSync(stats)),
			}),
		);
	} finally {
		if (p.exitCode === null) p.kill();
	}
}
try {
	if (process.argv[3] === "--project") {
		const dir = resolve(process.argv[4]);
		for (const mode of ["standard", "full"]) {
			for (let i = 0; i < 2; i++)
				console.log(
					JSON.stringify({
						project: true,
						i,
						...run(
							dir,
							"check",
							`--${mode}`,
							"--trust",
							...(mode === "full" ? ["--browser", "--visual"] : []),
						),
					}),
				);
		}
	} else {
		for (const n of process.argv[3] === "--large"
			? [50000]
			: [100, 1000, 5000, 10000]) {
			const cwd = mkdtempSync(join(temp, "git-"));
			assert.equal(spawnSync("git", ["init", "-q"], { cwd }).status, 0);
			writeFileSync(
				join(cwd, "package.json"),
				JSON.stringify({ scripts: { test: 'node -e "process.exit(0)"' } }),
			);
			for (let i = 0; i < n - 1; i++)
				writeFileSync(join(cwd, `${i}.js`), `export default ${i}`);
			assert.equal(
				spawnSync(process.execPath, [cli, "init"], { cwd }).status,
				0,
			);
			run(cwd, "snapshot", "--trust");
			for (let i = 0; i < 4; i++)
				console.log(JSON.stringify({ n, i, ...run(cwd, "check", "--quick") }));
			if (n === 100)
				for (let i = 0; i < 2; i++)
					console.log(
						JSON.stringify({
							n,
							i,
							...run(cwd, "check", "--standard", "--trust"),
						}),
					);
			await watch(cwd, n);
		}
	}
} finally {
	rmSync(temp, { recursive: true, force: true, maxRetries: 10 });
}
