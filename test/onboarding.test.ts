import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "unbreak setup "));
	spawnSync("git", ["init", "-q"], { cwd: dir });
});
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10 }));
const put = (p: string, s: string) => writeFileSync(join(dir, p), s);
function run(args: string, input = "") {
	const r = spawnSync(
		process.execPath,
		[resolve("dist/cli.js"), ...args.split(" ")],
		{ cwd: dir, encoding: "utf8", input, timeout: 25000 },
	);
	if (r.error) throw r.error;
	return { code: r.status, out: r.stdout + r.stderr };
}
const setup = "setup --non-interactive";
const config = () => readFileSync(join(dir, ".unbreak/config.json"), "utf8");
const risky = () =>
	put("package.json", JSON.stringify({ scripts: { test: "node bad.cjs" } }));
it("protects static entry points without browser installation and preserves snapshots", () => {
	put("index.html", "work");
	expect(run(`${setup} --snapshot`).out).toContain("Static HTML");
	const saved = config(),
		before = readdirSync(join(dir, ".unbreak"));
	expect(run(`${setup} --snapshot`).code).toBe(2);
	expect(config()).toBe(saved);
	expect(readdirSync(join(dir, ".unbreak"))).toEqual(before);
	put("index.html", "edit");
	expect(run("diff").out).toContain("PROTECTED");
}, 30000);
it("guides profile selection and refuses execution on denial", () => {
	risky();
	put("bad.cjs", "require('fs').writeFileSync('ran','yes')");
	expect(run("setup", "standard\ny\ny\nn\n").code).toBe(0);
	expect(JSON.parse(config()).checks).toEqual(["test"]);
	expect(existsSync(join(dir, "ran"))).toBe(false);
	expect(readdirSync(join(dir, ".unbreak"))).toEqual(["config.json"]);
});
it("handles EOF and cancelled confirmation before creating files", () => {
	expect(run("setup", "basic\n").code).toBe(2);
	expect(run("setup", "basic\nn\n").code).toBe(2);
	expect(existsSync(join(dir, ".unbreak"))).toBe(false);
});
it("does not grant script trust in automation or accept a failed baseline", () => {
	risky();
	put("bad.cjs", "process.exit(1)");
	const args = `${setup} --profile standard --snapshot`;
	expect(run(args).code).toBe(2);
	expect(existsSync(join(dir, ".unbreak"))).toBe(false);
	expect(run(`${args} --trust`).code).toBe(1);
	expect(readdirSync(join(dir, ".unbreak")).sort()).toEqual([
		"config.json",
		"report.json",
	]);
}, 30000);
it("discovers scripts and dependencies without executing scripts or writing diagnostics", () => {
	put(
		"package.json",
		JSON.stringify({
			packageManager: "pnpm@12.14.0",
			dependencies: { next: "*", vite: "*", vue: "*", svelte: "*", react: "*" },
			scripts: {
				typecheck: "exit 1",
				build: "exit 1",
				lint: "exit 1",
				test: "exit 1",
			},
		}),
	);
	const r = run(`${setup} --profile standard`);
	for (const name of ["Next.js", "React", "Vue", "Vite", "Svelte", "pnpm"])
		expect(r.out).toContain(name);
	expect(JSON.parse(config()).checks).toEqual([
		"typecheck",
		"lint",
		"build",
		"test",
	]);
	const d = run("doctor --json");
	expect(JSON.parse(d.out).checks).toContainEqual(
		expect.objectContaining({ name: "dependencies", state: "incomplete" }),
	);
	expect(readdirSync(join(dir, ".unbreak"))).toEqual(["config.json"]);
});
it("rejects remote browser setup and requires explicit full on reuse", () => {
	expect(run(`${setup} --profile full --origin https://example.com`).code).toBe(
		2,
	);
	expect(
		run(`${setup} --profile full --visual --origin http://127.0.0.1:3000`).code,
	).toBe(0);
	expect(JSON.parse(config()).visual.routes[0].public).toBe(true);
	expect(run(`${setup} --snapshot`).out).toContain("--profile full");
});
it("diagnoses malformed configuration without disclosing values or creating files", () => {
	expect(run("doctor --json").code).toBe(2);
	expect(existsSync(join(dir, ".unbreak"))).toBe(false);
	run(setup);
	put(".unbreak/config.json", "secret-value");
	const d = run("doctor --json");
	expect(d.out).not.toContain("secret-value");
	expect(JSON.parse(d.out).exitCode).toBe(2);
	expect(config()).toBe("secret-value");
});
it("detects a Node project and completes an interactive basic capture", () => {
	risky();
	const r = run("setup", "\ny\ny\n");
	expect(r.out).toContain("Node.js");
	expect(r.code).toBe(0);
	expect(JSON.parse(config()).checks).toEqual([]);
});

it("accepts the interactive full choice without starting the app or installing browsers", () => {
	const r = run("setup", "full\nhttp://127.0.0.1:3000\ny\ny\nn\n");
	expect(r.code).toBe(0);
	expect(JSON.parse(config()).visual.routes[0].path).toBe("/");
	expect(readdirSync(join(dir, ".unbreak"))).toEqual(["config.json"]);
});
it("requires consent before probing and reports MCP configuration without printing commands", () => {
	put(
		".mcp.json",
		JSON.stringify({
			mcpServers: { unbreak: { command: "private-value", args: ["mcp"] } },
		}),
	);
	run(setup + " --profile full --origin http://127.0.0.1:1");
	const d = run("doctor --json");
	expect(d.out).not.toContain("private-value");
	expect(JSON.parse(d.out).checks).toContainEqual(
		expect.objectContaining({ name: "application", state: "optional" }),
	);
	expect(JSON.parse(run("doctor --probe --json").out).checks).toContainEqual(
		expect.objectContaining({ name: "application", state: "incomplete" }),
	);
});
