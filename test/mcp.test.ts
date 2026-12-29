import { it, expect, vi } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { rm } from "node:fs/promises";
import {
	existsSync,
	mkdtempSync,
	symlinkSync,
	writeFileSync,
	rmSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
it("serves bounded inspection over real MCP stdio and rejects unauthorized execution", async () => {
	const dir = mkdtempSync(join(tmpdir(), "unbreak-mcp-")),
		bin = resolve("dist/cli.js");
	const run = (...args: string[]) =>
		spawnSync(process.execPath, [bin, ...args], { cwd: dir, encoding: "utf8" });
	const client = new Client({ name: "fixture", version: "1" });
	try {
		expect(spawnSync("git", ["init", "-q"], { cwd: dir }).status).toBe(0);
		writeFileSync(
			join(dir, "package.json"),
			'{"scripts":{"test":"node -e \\"process.exit(0)\\""}}',
		);
		writeFileSync(join(dir, ".gitignore"), ".unbreak/\n");
		writeFileSync(join(dir, "app.js"), "safe");
		expect(run("init").status).toBe(0);
		expect(run("snapshot", "--trust").status).toBe(0);
		const transport = new StdioClientTransport({
			command: process.execPath,
			args: [bin, "mcp", "--root", dir],
			stderr: "pipe",
		});
		await client.connect(transport);
		const listing = await client.listTools();
		expect(listing.tools.map((x) => x.name).sort()).toEqual(
			[
				"baseline",
				"corrective_prompt",
				"diff",
				"regressions",
				"report",
				"status",
				"verify",
			].sort(),
		);
		const status = await client.callTool({ name: "status", arguments: {} });
		expect(status.structuredContent).toMatchObject({
			initialized: true,
			scriptExecutionAuthorized: false,
		});
		expect(
			(
				await client.callTool({
					name: "verify",
					arguments: { profile: "quick" },
				})
			).isError,
		).toBe(true);
		const denied = await client.callTool({ name: "verify", arguments: {} });
		expect(denied.isError).toBe(true);
		expect(denied.structuredContent).toMatchObject({
			error: { code: "unauthorized" },
		});
		expect(
			(
				await client.callTool({
					name: "diff",
					arguments: { baseline: "../../secret" },
				})
			).isError,
		).toBe(true);
		expect(
			(await client.callTool({ name: "report", arguments: {} })).isError,
		).toBe(true);
		expect(
			(await client.callTool({ name: "report", arguments: {} }))
				.structuredContent,
		).toMatchObject({ error: { code: "no_report" } });
		const base = await client.callTool({ name: "baseline", arguments: {} });
		expect(base.structuredContent).toHaveProperty("id");
		writeFileSync(join(dir, ".env"), "SYNTHETIC_SECRET_VALUE");
		writeFileSync(join(dir, "app.js"), "changed");
		const diff = await client.callTool({ name: "diff", arguments: {} });
		expect(diff.structuredContent).toMatchObject({ total: 1 });
		expect(JSON.stringify(diff)).not.toContain("SYNTHETIC_SECRET_VALUE");
		expect(run("check", "--trust").status).toBe(0);
		expect(
			(await client.callTool({ name: "report", arguments: {} })).isError,
		).not.toBe(true);
		expect(
			(await client.callTool({ name: "corrective_prompt", arguments: {} }))
				.structuredContent,
		).toHaveProperty("prompt");
		writeFileSync(join(dir, "app.js"), "new state");
		expect(
			(await client.callTool({ name: "report", arguments: {} })).isError,
		).toBe(true);
		const stale = await client.callTool({ name: "report", arguments: {} });
		expect(stale.structuredContent).toMatchObject({ error: { code: "stale" } });
		expect(JSON.stringify(stale)).not.toContain("SYNTHETIC_SECRET_VALUE");
		await client.close();
		const approved = new Client({ name: "approved", version: "1" });
		try {
			const transport2 = new StdioClientTransport({
				command: process.execPath,
				args: [bin, "mcp", "--root", dir, "--trust"],
				stderr: "pipe",
			});
			await approved.connect(transport2);
			const quick = await approved.callTool({
				name: "verify",
				arguments: { profile: "quick" },
			});
			expect(quick.structuredContent).toMatchObject({
				exitCode: 0,
				verification: {
					profile: "quick",
					layers: { scripts: "outside profile" },
				},
			});
			expect(
				(
					await approved.callTool({
						name: "verify",
						arguments: { profile: "full" },
					})
				).structuredContent,
			).toMatchObject({ error: { code: "full_requires_cli" } });
			expect(
				(
					await approved.callTool({
						name: "verify",
						arguments: { profile: "quick", trust: true },
					})
				).isError,
			).toBe(true);
			const verified = await approved.callTool({
				name: "verify",
				arguments: {},
			});
			expect(verified.isError).not.toBe(true);
			expect(verified.structuredContent).toMatchObject({ exitCode: 0 });
			const prompt = await approved.callTool({
				name: "corrective_prompt",
				arguments: {},
			});
			expect(prompt.structuredContent).toHaveProperty("prompt");
			const [first, second] = await Promise.all([
				approved.callTool({ name: "verify", arguments: {} }),
				approved.callTool({ name: "verify", arguments: {} }),
			]);
			expect(
				[first, second].find((x) => x.isError)?.structuredContent,
			).toMatchObject({ error: { code: "busy" } });
			expect([first, second].filter((x) => x.isError).length).toBe(1);
			writeFileSync(
				join(dir, "package.json"),
				JSON.stringify({
					scripts: { test: 'node -e "setTimeout(()=>{},5000)"' },
				}),
			);
			expect(
				(await approved.callTool({ name: "verify", arguments: {} })).isError,
			).toBe(true);
			writeFileSync(
				join(dir, "package.json"),
				JSON.stringify({ scripts: { test: 'node -e "process.exit(0)"' } }),
			);
			expect(
				(await approved.callTool({ name: "verify", arguments: {} })).isError,
			).toBe(true);
		} finally {
			await approved.close();
		}
		writeFileSync(
			join(dir, "package.json"),
			JSON.stringify({
				scripts: { test: 'node -e "setTimeout(()=>{},5000)"' },
			}),
		);
		const cancellable = new Client({ name: "cancel", version: "1" });
		try {
			await cancellable.connect(
				new StdioClientTransport({
					command: process.execPath,
					args: [bin, "mcp", "--root", dir, "--trust"],
					stderr: "pipe",
				}),
			);
			const ctl = new AbortController();
			const pending = cancellable.callTool(
				{ name: "verify", arguments: {} },
				{ signal: ctl.signal },
			);
			const lock = join(dir, ".unbreak/verification.lock");
			const rejected = expect(pending).rejects.toThrow();
			try {
				await vi.waitFor(() => expect(existsSync(lock)).toBe(true), {
					timeout: 10000,
				});
			} finally {
				ctl.abort();
			}
			await rejected;
			await vi.waitFor(() => expect(existsSync(lock)).toBe(false), {
				timeout: 10000,
			});
		} finally {
			await cancellable.close();
		}
	} finally {
		await client.close();
		await rm(dir, {
			recursive: true,
			force: true,
			maxRetries: 20,
			retryDelay: 100,
		});
	}
}, 60000);
it("refuses a symlinked data directory", () => {
	const root = mkdtempSync(join(tmpdir(), "mcp-link-"));
	const outside = mkdtempSync(join(tmpdir(), "mcp-outside-"));
	try {
		symlinkSync(
			outside,
			join(root, ".unbreak"),
			process.platform === "win32" ? "junction" : "dir",
		);
		const p = spawnSync(
			process.execPath,
			[resolve("dist/cli.js"), "mcp", "--root", root],
			{ encoding: "utf8", timeout: 10000 },
		);
		expect(p.status).toBe(2);
	} finally {
		rmSync(root, { recursive: true, force: true, maxRetries: 10 });
		rmSync(outside, { recursive: true, force: true, maxRetries: 10 });
	}
}, 30000);
it("revokes execution when a Git-ignored script entry point changes", async () => {
	const dir = mkdtempSync(join(tmpdir(), "mcp-entry-")),
		bin = resolve("dist/cli.js");
	const run = (...args: string[]) =>
		spawnSync(process.execPath, [bin, ...args], {
			cwd: dir,
			encoding: "utf8",
			timeout: 20000,
		});
	const client = new Client({ name: "fixture", version: "1" });
	try {
		expect(spawnSync("git", ["init", "-q"], { cwd: dir }).status).toBe(0);
		writeFileSync(join(dir, ".gitignore"), ".unbreak/\nrunner.cjs\n");
		writeFileSync(join(dir, "runner.cjs"), "process.exit(0)");
		writeFileSync(
			join(dir, "package.json"),
			JSON.stringify({ scripts: { test: "node runner.cjs" } }),
		);
		expect(run("init").status).toBe(0);
		expect(run("snapshot", "--trust").status).toBe(0);
		await client.connect(
			new StdioClientTransport({
				command: process.execPath,
				args: [bin, "mcp", "--root", dir, "--trust"],
				stderr: "pipe",
			}),
		);
		expect(
			(await client.callTool({ name: "verify", arguments: {} })).isError,
		).not.toBe(true);
		writeFileSync(join(dir, "runner.cjs"), "process.exit(1)");
		expect(
			(await client.callTool({ name: "verify", arguments: {} }))
				.structuredContent,
		).toMatchObject({ error: { code: "revoked" } });
		expect(
			(await client.callTool({ name: "verify", arguments: {} })).isError,
		).toBe(true);
		expect(
			(await client.callTool({ name: "status", arguments: {} }))
				.structuredContent,
		).toMatchObject({ authorizationRevoked: true });
	} finally {
		await client.close();
		rmSync(dir, {
			recursive: true,
			force: true,
			maxRetries: 30,
			retryDelay: 250,
		});
	}
}, 60000);
