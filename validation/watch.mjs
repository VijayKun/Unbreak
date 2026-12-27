import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
const bin = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const reference =
	process.argv[2] === "--idle-against" ? resolve(process.argv[3]) : undefined;
const sizes = process.argv.slice(reference ? 4 : 2).map(Number);
assert.ok(sizes.every((n) => Number.isSafeInteger(n) && n > 0 && n <= 50000));
for (const n of sizes.length ? sizes : [100, 1000, 5000, 10000]) {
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
			const p = spawnSync(process.execPath, [reference ?? bin, arg], {
				cwd,
				encoding: "utf8",
			});
			assert.equal(p.status, 0, p.stderr);
		}
		put(
			".unbreak/sample.cjs",
			'process.on("message",()=>process.send([Date.now(),process.cpuUsage(),process.resourceUsage().maxRSS]));process.channel.unref()',
		);
		for (let round = 1; round <= 2; round++) {
			const start = performance.now();
			proc = spawn(
				process.execPath,
				[
					"-r",
					"./.unbreak/sample.cjs",
					reference && round === 1 ? reference : bin,
					"watch",
					"--debounce",
					"100",
					"--cooldown",
					"100",
				],
				{ cwd, stdio: ["pipe", "pipe", "pipe", "ipc"] },
			);
			let log = "";
			proc.stdout.on("data", (x) => {
				log += x;
			});
			proc.stderr.on("data", (x) => {
				log += x;
			});
			const until = async (fn) => {
				const end = Date.now() + 600000;
				while (!fn()) {
					if ((proc.exitCode !== null && !fn()) || Date.now() > end)
						throw Error(log);
					await wait(10);
				}
			};
			const count = () => log.split("Verified at").length - 1;
			await until(() => count() === 1);
			const startup = Math.round(performance.now() - start);
			const sample = () =>
				new Promise((resolve) => {
					proc.once("message", resolve);
					proc.send("sample");
				});
			const [a, cpu] = await sample();
			const full = () =>
				[...log.matchAll(/Full reconciliation (\d+) ms/g)].map((m) =>
					Number(m[1]),
				);
			const initial = full();
			if (reference) await wait(61000);
			else await until(() => full().length > initial.length);
			const [b, after] = await sample();
			assert.equal(count(), 1);
			console.log(
				JSON.stringify({ n, round, startup, idle: b - a, full: full() }),
			);
			const timings = [];
			for (let i = 0; i < (reference ? 0 : 10); i++) {
				await wait(200);
				const t = performance.now();
				for (let j = 0; j < 10; j++) put("0/0", String(i * 10 + j));
				await until(() => count() === i + 2);
				timings.push(Math.round(performance.now() - t));
			}
			const [, , maxKiB] = await sample();
			const stop = performance.now();
			proc.stdin.write("q\n");
			await until(() => proc.exitCode !== null);
			assert.equal(proc.exitCode, 0);
			console.log(
				JSON.stringify({
					n,
					startup,
					idleMs: b - a,
					idleCPUms: (after.user + after.system - cpu.user - cpu.system) / 1000,
					round,
					maxKiB,
					shutdown: Math.round(performance.now() - stop),
					full: full(),
					timings,
					verified: count(),
				}),
			);
		}
	} finally {
		if (proc?.exitCode === null) proc.kill();
		rmSync(cwd, { recursive: true, force: true, maxRetries: 10 });
	}
}
