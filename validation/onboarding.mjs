// Measure Basic with a prepared 100-file Git fixture. Exclude fixture preparation.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const cli = resolve(process.argv[2] ?? "dist/cli.js");
for (const combined of [false, true]) {
	const cwd = mkdtempSync(join(tmpdir(), "unbreak-basic-"));
	try {
		execFileSync("git", ["init", "-q"], { cwd });
		writeFileSync(join(cwd, "index.html"), "<h1>hello</h1>");
		for (let i = 1; i < 100; i++)
			writeFileSync(join(cwd, String(i) + ".js"), "export default 1");
		const times = {};
		function run(key, ...args) {
			const start = performance.now();
			const result = execFileSync(process.execPath, [cli, ...args], {
				cwd,
				encoding: "utf8",
			});
			times[key] = Math.round(performance.now() - start);
			return result;
		}
		const start = performance.now();
		if (combined)
			run("setupWithCapture", "setup", "--non-interactive", "--snapshot");
		else {
			run("configure", "setup", "--non-interactive");
			run("baseline", "snapshot");
		}
		writeFileSync(join(cwd, "index.html"), "changed");
		const diff = JSON.parse(run("compare", "diff", "--json"));
		const totalMs = Math.round(performance.now() - start);
		assert.equal(diff.changes.length, 1);
		assert.equal(diff.changes[0].protected, true);
		console.log({ commands: Object.keys(times).length, times, totalMs });
	} finally {
		rmSync(cwd, { force: true, recursive: true, maxRetries: 5 });
	}
}
