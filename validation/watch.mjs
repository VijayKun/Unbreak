import { spawn, spawnSync } from "node:child_process";
import {
	mkdtempSync,
	writeFileSync,
	readFileSync,
	mkdirSync,
	rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
const bin = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
for (const n of [100, 5000]) {
	const cwd = mkdtempSync(join(tmpdir(), "watch-bench-"));
	const put = (p, v) => writeFileSync(join(cwd, p), v);
	let proc;
	try {
		assert.equal(spawnSync("git", ["init", "-q"], { cwd }).status, 0);
		put(".gitignore", ".unbreak/\n");
		for (let i = 0; i < n; i++) {
			const d = String(Math.floor(i / 100));
			if (i % 100 === 0) mkdirSync(join(cwd, d));
			put(join(d, String(i)), "a".repeat(1024));
		}
		for (const arg of ["init", "snapshot"]) {
			const p = spawnSync(process.execPath, [bin, arg], {
				cwd,
				encoding: "utf8",
			});
			assert.equal(p.status, 0, p.stderr);
		}
		put(
			".unbreak/sample.cjs",
			'setInterval(()=>require("node:fs").writeFileSync(".unbreak/usage",JSON.stringify([Date.now(),process.cpuUsage(),process.memoryUsage().rss])),250).unref()',
		);
		const start = performance.now();
		proc = spawn(
			process.execPath,
			[
				"-r",
				"./.unbreak/sample.cjs",
				bin,
				"watch",
				"--debounce",
				"100",
				"--cooldown",
				"100",
			],
			{ cwd },
		);
		let log = "";
		proc.stdout.on("data", (x) => {
			log += x;
		});
		proc.stderr.on("data", (x) => {
			log += x;
		});
		const until = async (fn) => {
			const end = Date.now() + 90000;
			while (!fn()) {
				if (Date.now() > end) throw Error(log);
				await wait(10);
			}
		};
		const count = () => log.split("Verified at").length - 1;
		await until(() => count() === 1);
		const startup = Math.round(performance.now() - start);
		await wait(600);
		const sample = () =>
			JSON.parse(readFileSync(join(cwd, ".unbreak/usage"), "utf8"));
		const [a, cpu] = sample();
		await wait(18000);
		const [b, after, rss] = sample();
		assert.equal(count(), 1);
		const timings = [];
		for (let i = 0; i < 5; i++) {
			await wait(200);
			const t = performance.now();
			for (let j = 0; j < 10; j++) put("0/0", String(i * 10 + j));
			await until(() => count() === i + 2);
			timings.push(Math.round(performance.now() - t));
		}
		proc.stdin.write("q\n");
		await until(() => proc.exitCode !== null);
		assert.equal(proc.exitCode, 0);
		console.log(
			JSON.stringify({
				n,
				startup,
				idleMs: b - a,
				idleCPUms: (after.user + after.system - cpu.user - cpu.system) / 1000,
				rss,
				timings,
				verified: count(),
			}),
		);
	} finally {
		if (proc?.exitCode === null) proc.kill();
		rmSync(cwd, { recursive: true, force: true, maxRetries: 10 });
	}
}
