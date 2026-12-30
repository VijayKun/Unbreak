import { spawnSync } from "node:child_process";
import {
	existsSync,
	linkSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parse } from "smol-toml";
import { afterEach, beforeEach, expect, it } from "vitest";

let cwd: string;
beforeEach(() => {
	cwd = mkdtempSync(join(tmpdir(), "client fixture ü "));
	mkdirSync(join(cwd, ".unbreak"));
	put(
		".unbreak/config.json",
		JSON.stringify({
			checks: [],
			manager: "npm",
			timeoutMs: 10000,
			protected: [],
		}),
	);
});
afterEach(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 8 }));
const put = (p: string, v: string) => writeFileSync(join(cwd, p), v);
const get = (p: string) => readFileSync(join(cwd, p), "utf8");
function run(cmd: string, extra: Record<string, string> = {}) {
	const r = spawnSync(
		process.execPath,
		[resolve("dist/cli.js"), ...cmd.split(" "), "--json"],
		{
			cwd,
			encoding: "utf8",
			timeout: 15000,
			env: { ...process.env, TMPDIR: cwd, TEMP: cwd, TMP: cwd, ...extra },
		},
	);
	if (r.error) throw r.error;
	expect(r.stdout + r.stderr).not.toContain("synthetic-private-value");
	return { code: r.status, data: JSON.parse(r.stdout) };
}
for (const [name, path] of Object.entries({
	codex: ".codex/config.toml",
	antigravity: ".agents/mcp_config.json",
	cursor: ".cursor/mcp.json",
	claude: ".mcp.json",
})) {
	it(`${name} previews, preserves private settings, avoids duplicates and disconnects`, () => {
		const toml = name === "codex";
		const old = toml
			? '# private\n[mcp_servers.other]\ncommand = "test"\n[mcp_servers.other.env]\nKEY = "synthetic-private-value"\n'
			: JSON.stringify(
					{
						unrelated: true,
						mcpServers: {
							other: {
								command: "test",
								env: { KEY: "synthetic-private-value" },
							},
						},
					},
					null,
					4,
				);
		if (path.includes("/")) mkdirSync(join(cwd, path.split("/")[0]));
		put(path, old);
		const cmd = `connect ${name}`;
		expect(run(cmd).data.written).toBe(false);
		expect(run(`${cmd} --dry-run --yes`).data.written).toBe(false);
		expect(get(path)).toBe(old);
		const { data } = run(`${cmd} --yes`);
		expect(data.written).toBe(true);
		expect(get(data.backup)).toBe(old);
		expect(data.server.args.slice(1)).toEqual([
			"mcp",
			"--root",
			data.server.args[3],
		]);
		expect(data.server.args[3]).toContain("client fixture ü ");
		const saved = get(path);
		expect(run(`${cmd} --yes`).data.change).toBe("unchanged");
		expect(run(`${cmd} --allow-verify --yes`).code).toBe(2);
		expect(run(`disconnect ${name}`).data.written).toBe(false);
		expect(get(path)).toBe(saved);
		expect(run(`disconnect ${name} --yes`).data.change).toBe("remove");
		if (toml) expect(get(path)).toBe(old);
		else expect(JSON.parse(get(path))).toEqual(JSON.parse(old));
		expect(run(`disconnect ${name} --yes`).data.change).toBe("absent");
	}, 30000);
}
it("uses distinct explicit grants and labels static checks as unverified", () => {
	expect(run("connect claude --trust --yes").code).toBe(2);
	expect(run("connect claude --browser --yes").code).toBe(2);
	expect(existsSync(join(cwd, ".mcp.json"))).toBe(false);
	const preview = run("connect claude --allow-verify");
	expect(preview.data.server.args).not.toContain("--trust");
	const { data } = run("connect claude --allow-verify --browser --yes");
	expect(data.server.args.slice(4)).toEqual(["--allow-verify", "--browser"]);
	const doc = run("doctor").data;
	expect(doc.clients).toContainEqual(
		expect.objectContaining({
			client: "claude",
			configuration: "configured",
			dependencies: true,
			native: "unverified",
		}),
	);
	expect(run("connect --list").data).toHaveLength(4);
}, 20000);
it("rejects invalid or duplicate entries and never prints their secrets", () => {
	for (const v of [
		'{"x":"synthetic-private-value",',
		'{"mcpServers":[]}',
		'{"mcpServers":{},"mcpServers":{}}',
		'{"mcpServers":{"unbreak":{"command":"synthetic-private-value"}}}',
		'{"mcpServers":{"old":{"command":"unbreak","args":["mcp"]}}}',
	]) {
		put(".mcp.json", v);
		expect(run("connect claude --yes").code).toBe(2);
		expect(get(".mcp.json")).toBe(v);
	}
	mkdirSync(join(cwd, ".codex"));
	put(".codex/config.toml", '[bad\nkey="synthetic-private-value"');
	expect(run("connect codex --yes").code).toBe(2);
	expect(run("doctor").data.clients[0].configuration).toBe("invalid");
}, 20000);
it("refuses traversal, directory symlinks and hard-linked client files", () => {
	expect(run("connect ../claude --yes").code).toBe(2);
	mkdirSync(join(cwd, "target"));
	symlinkSync(join(cwd, "target"), join(cwd, ".cursor"), "junction");
	expect(run("connect cursor --yes").code).toBe(2);
	expect(readdirSync(join(cwd, "target"))).toEqual([]);
	put("linked", "{}");
	linkSync(join(cwd, "linked"), join(cwd, ".mcp.json"));
	expect(run("connect claude --yes").code).toBe(2);
	expect(get("linked")).toBe("{}");
});
it("refuses interrupted writes, busy locks and unavailable backup destinations", () => {
	put(".mcp.json", "{}");
	put(".mcp.json.unbreak.lock", "busy");
	expect(run("connect claude --yes").code).toBe(2);
	rmSync(join(cwd, ".mcp.json.unbreak.lock"));
	const bad = join(cwd, "missing", "directory");
	expect(
		run("connect claude --yes", { TMPDIR: bad, TMP: bad, TEMP: bad }).code,
	).toBe(2);
	expect(get(".mcp.json")).toBe("{}");
	expect(existsSync(join(cwd, ".mcp.json.unbreak.lock"))).toBe(false);
});
it("keeps unrelated TOML added after registration and refuses modified grants", () => {
	const path = ".codex/config.toml";
	expect(
		run("connect codex --yes --allow-verify --trust").data.server.args.at(-1),
	).toBe("--trust");
	const block = get(path);
	put(path, `${block}enabled = false\n`);
	expect(run("disconnect codex --yes").code).toBe(2);
	put(path, `${block}[mcp_servers.other]\ncommand = "other"\n`);
	expect(run("disconnect codex --yes").data.written).toBe(true);
	expect(parse(get(path))).toMatchObject({
		mcp_servers: { other: { command: "other" } },
	});
});

it("preserves the original and clears staging files if replacement is interrupted", () => {
	put(
		".mcp.json",
		'{"mcpServers":{"existing":{"command":"synthetic-private-value"}}}',
	);
	const old = get(".mcp.json");
	put(
		"interrupt.cjs",
		"require('node:fs').renameSync=()=>{throw Error('simulated interruption')}; require('node:module').syncBuiltinESMExports()",
	);
	expect(
		run("connect claude --yes", { NODE_OPTIONS: "--require=./interrupt.cjs" })
			.code,
	).toBe(2);
	expect(get(".mcp.json")).toBe(old);
	expect(
		readdirSync(cwd).filter((f) => f.endsWith(".tmp") || f.endsWith(".lock")),
	).toEqual([]);
});
it("refuses existing client entries with no transport", () => {
	put(".mcp.json", '{"mcpServers":{"bad":{}}}');
	expect(run("connect claude --yes").code).toBe(2);
});
