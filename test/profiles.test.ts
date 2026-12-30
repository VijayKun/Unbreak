import { spawnSync } from "node:child_process";
import {
	mkdtempSync,
	readdirSync,
	readFileSync,
	renameSync,
	statSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

let cwd: string;
const put = (p: string, s: string) => writeFileSync(join(cwd, p), s);
function call(...args: string[]) {
	const r = spawnSync(
		process.execPath,
		[
			resolve("dist/cli.js"),
			...args,
			...(args[0] === "init" ? [] : ["--json"]),
		],
		{ cwd, encoding: "utf8", timeout: 20000 },
	);
	if (r.error) throw r.error;
	return { code: r.status, data: JSON.parse(r.stdout) };
}
beforeEach(() => {
	cwd = mkdtempSync(join(tmpdir(), "profiles-"));
	spawnSync("git", ["init", "-q"], { cwd });
	put("package.json", JSON.stringify({ scripts: { test: "node test.cjs" } }));
	put("test.cjs", "require('fs').appendFileSync('.unbreak/calls','x')");
	put("index.html", "safe");
	expect(call("init").code).toBe(0);
	put(
		".unbreak/config.json",
		JSON.stringify({
			manager: "npm",
			checks: ["test"],
			protected: ["index.html"],
			timeoutMs: 15000,
			browser: { origin: "http://127.0.0.1:1", routes: [{ path: "/" }] },
			visual: { routes: [{ path: "/", public: true }] },
		}),
	);
});
afterEach(async () => {
	await rm(cwd, { recursive: true, force: true, maxRetries: 10 });
}, 20000);
it("rejects conflicting and elevated profile options", () => {
	for (const args of [
		["--standard", "--quick"],
		["--full", "--standard"],
		["--quick", "--trust"],
		["--standard", "--browser"],
		["--quick", "--visual"],
	])
		expect(call("check", ...args).code).toBe(2);
	expect(readdirSync(join(cwd, ".unbreak"))).toEqual(["config.json"]);
}, 20000);
it("records an incomplete named check without a baseline", () => {
	const r = call("check", "--quick");
	expect(r.code).toBe(2);
	expect(r.data.verification.layers.inventory).toBe("missing snapshot");
	expect(call("prompt").code).toBe(2);
});
it("Quick never runs scripts and produces scoped, fresh evidence", () => {
	const id = call("snapshot", "--trust").data.baseline;
	expect(call("check", "--quick").code).toBe(0);
	put("index.html", "edit");
	const r = call("check", "--quick");
	expect(r.code).toBe(1);
	expect(r.data.verification).toMatchObject({
		profile: "quick",
		incomplete: false,
		layers: {
			scripts: "outside profile",
			browser: "outside profile",
			visual: "outside profile",
		},
	});
	expect(r.data.baseline).toBe(id);
	expect(call("report").data.verification).toEqual(r.data.verification);
	expect(call("prompt").data.prompt).toContain("--quick");
	put("index.html", "more");
	expect(call("prompt").code).toBe(2);
	expect(readFileSync(join(cwd, ".unbreak/calls"), "utf8")).toBe("x");
}, 30000);
it("refuses missing grants and distinguishes missing functional and visual baselines", () => {
	call("snapshot", "--trust");
	const standard = call("check", "--standard");
	expect(standard.code).toBe(2);
	expect(standard.data.verification.layers.scripts).toBe("requires --trust");
	expect(call("check", "--full").data.verification.layers).toMatchObject({
		browser: "requires --browser",
		visual: "requires --visual",
	});
	const full = call("check", "--full", "--browser", "--visual");
	expect(full.code).toBe(2);
	expect(full.data.verification.layers).toMatchObject({
		browser: "missing browser baseline",
		visual: "missing visual baseline",
	});
	expect(readFileSync(join(cwd, ".unbreak/calls"), "utf8")).toBe("x");
	put("index.html", "changed");
	const both = call("check", "--full");
	expect(both.code).toBe(1);
	expect(both.data.verification.incomplete).toBe(true);
}, 30000);
it("runs every authorized script once, keeps legacy behavior and classifies failures", () => {
	expect(call("snapshot", "--trust").code).toBe(0);
	expect(call("check", "--trust").data.verification.profile).toBe("legacy");
	expect(call("check", "--standard", "--trust").code).toBe(0);
	expect(readFileSync(join(cwd, ".unbreak/calls"), "utf8")).toBe("xxx");
	put("test.cjs", "process.exit(1)");
	expect(call("check", "--standard", "--trust").code).toBe(1);
	expect(call("prompt").data.prompt).toContain('"script":"test"');
}, 30000);

it("rehashes warm large inventories and detects same-size edits", () => {
	for (let i = 0; i < 770; i++) put(`item${i}.js`, "a");
	expect(call("snapshot", "--trust").code).toBe(0);
	put("item12.js", "b");
	expect(call("check", "--quick").data.changes).toEqual([
		{ path: "item12.js", kind: "modified", protected: false },
	]);
	put("item12.js", "c");
	put("item13.js", "b");
	expect(call("check", "--quick").data.changes).toHaveLength(2);
}, 60000);

it("checks the full inventory after rename and preserved timestamp writes", () => {
	for (let i = 0; i < 780; i++) put("p" + i + ".js", "a");
	expect(call("snapshot", "--trust").code).toBe(0);
	const path = join(cwd, "p5.js"),
		time = statSync(path).mtime;
	put("p5.js", "b");
	utimesSync(path, time, time);
	renameSync(join(cwd, "p6.js"), join(cwd, "renamed.js"));
	put(".env", "synthetic");
	const r = call("check", "--quick").data;
	expect(r.elapsedMs).toBeGreaterThan(0);
	expect(r.changes.map((x: { path: string }) => x.path).sort()).toEqual([
		"p5.js",
		"p6.js",
		"renamed.js",
	]);
}, 60000);
