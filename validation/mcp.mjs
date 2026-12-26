import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const cwd = mkdtempSync(join(tmpdir(), "mcp-bench-")),
	bin = resolve("dist/cli.js");
try {
	assert.equal(spawnSync("git", ["init", "-q"], { cwd }).status, 0);
	writeFileSync(join(cwd, "package.json"), "{}");
	assert.equal(spawnSync(process.execPath, [bin, "init"], { cwd }).status, 0);
	const samples = [];
	for (let i = 0; i < 5; i++) {
		const client = new Client({ name: "measurement", version: "1" });
		const t = performance.now();
		await client.connect(
			new StdioClientTransport({
				command: process.execPath,
				args: [bin, "mcp", "--root", cwd],
				stderr: "pipe",
			}),
		);
		await client.listTools();
		samples.push(Math.round(performance.now() - t));
		await client.close();
	}
	console.log(
		JSON.stringify({
			node: process.version,
			platform: process.platform,
			samples,
		}),
	);
} finally {
	rmSync(cwd, { recursive: true, force: true, maxRetries: 10 });
}
