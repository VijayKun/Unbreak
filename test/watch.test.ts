import {
	spawn,
	spawnSync,
	type ChildProcessWithoutNullStreams,
} from "node:child_process";
import {
	mkdtempSync,
	writeFileSync,
	readFileSync,
	renameSync,
	rmSync,
	existsSync,
	mkdirSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { it, expect, afterEach } from "vitest";
import { interval } from "../src/watch.js";
const bin = resolve("dist/cli.js");
let cwd = "",
	out = "",
	child: ChildProcessWithoutNullStreams | undefined;
const path = (file: string) => join(cwd, file);
const put = (file: string, data: string) => writeFileSync(path(file), data);
const read = (file: string) => readFileSync(path(file), "utf8");
const result = () => JSON.parse(read(".unbreak/report.json"));
function cli(...args: string[]) {
	return spawnSync(process.execPath, [bin, ...args], {
		cwd,
		encoding: "utf8",
		timeout: 30000,
	});
}
function fixture() {
	cwd = mkdtempSync(join(tmpdir(), "watch-"));
	expect(spawnSync("git", ["init", "-q"], { cwd }).status).toBe(0);
	put(".gitignore", "ignored\n.unbreak/\n");
	put("package.json", JSON.stringify({ scripts: { test: "node runner.cjs" } }));
	put("runner.cjs", 'require("node:fs").appendFileSync(".unbreak/calls","x")');
	put("app.js", "a");
	expect(cli("init").status).toBe(0);
	put(
		".unbreak/config.json",
		JSON.stringify({
			manager: "npm",
			checks: ["test"],
			protected: ["app.js"],
			timeoutMs: 15000,
		}),
	);
	return JSON.parse(cli("snapshot", "--trust", "--json").stdout).baseline;
}
function start(...args: string[]) {
	out = "";
	child = spawn(
		process.execPath,
		[bin, "watch", "--debounce", "120", "--cooldown", "100", ...args],
		{ cwd },
	);
	for (const s of [child.stdout, child.stderr])
		s.on("data", (v) => {
			out += v;
		});
}
async function until(test: () => boolean) {
	const end = Date.now() + 30000;
	while (!test()) {
		if (Date.now() > end) throw Error(out);
		await wait(50);
	}
}
const count = () => out.split("Verified at").length - 1;
async function stop() {
	if (!child) return;
	if (child.exitCode === null) {
		child.stdin.write("q\n");
		await until(() => child?.exitCode !== null);
	}
	expect(child.exitCode, out).toBe(0);
	expect(out).toContain("Monitoring stopped");
	child = undefined;
}
afterEach(async () => {
	try {
		await stop();
	} finally {
		child?.kill();
		child = undefined;
		if (cwd) rmSync(cwd, { recursive: true, force: true, maxRetries: 10 });
		cwd = "";
	}
}, 40000);
it("bounds watch timing options", () => {
	expect(interval("0")).toBe(0);
	for (const x of ["-1", "1.5", "NaN", "60001"])
		expect(() => interval(x)).toThrow();
});
it("coalesces saves, ignores artifacts, pins the snapshot and refreshes prompts without trust", async () => {
	const id = fixture(),
		file = `.unbreak/${id}.json`,
		original = read(file);
	start();
	await until(() => count() === 1);
	put("ignored", "x");
	put(".env", "private");
	mkdirSync(path("dist"));
	put("dist/bundle.js", "x");
	put(".unbreak/report.html", "x");
	await wait(1100);
	expect(count()).toBe(1);
	for (let i = 1; i <= 30; i++) put("app.js", String(i));
	await until(() => count() === 2);
	expect(result().summary.verified).toBe(1);
	expect(cli("prompt").status).toBe(0);
	put(".unbreak/9999999999999-00000000-0000-0000-0000-000000000000.json", "{}");
	put("extra", "x");
	await until(() => count() === 3);
	expect(out).toContain("already reported 1");
	expect(result().baseline).toBe(id);
	renameSync(path("app.js"), path("moved.js"));
	await until(() => count() === 4);
	expect(
		result().changes.some((d: { kind: string }) => d.kind === "deleted"),
	).toBe(true);
	put("swap", "a");
	renameSync(path("swap"), path("app.js"));
	await until(() => count() === 5);
	expect(out).toContain("resolved 1");
	expect(result().summary.verified).toBe(0);
	expect(read(".unbreak/calls")).toBe("x");
	expect(read(file)).toBe(original);
	put(file, "{}");
	await until(() => out.includes("Verification incomplete"));
	expect(cli("prompt").status).toBe(2);
}, 90000);
it("serializes slow jobs and pauses permanently after script changes", async () => {
	fixture();
	put(
		"runner.cjs",
		'const f=require("node:fs");f.appendFileSync(".unbreak/calls","s");setTimeout(()=>f.appendFileSync(".unbreak/calls","e"),850)',
	);
	start("--trust");
	await until(() => read(".unbreak/calls") === "xs");
	put("app.js", "b");
	put("more", "c");
	await until(() => count() === 1);
	expect(read(".unbreak/calls")).toBe("xsese");
	expect(out).toContain("Queued latest");
	put("package.json", '{"scripts":{"test":"node runner.cjs changed"}}');
	await until(() => out.includes("Execution paused") && count() >= 2);
	expect(result().summary.unverified).toBeGreaterThan(0);
	put("app.js", "c");
	await until(() => count() >= 3);
	expect(read(".unbreak/calls")).toBe("xsese");
}, 90000);
it("aborts active process trees on config edits and shutdown", async () => {
	fixture();
	put(
		"runner.cjs",
		'const f=require("node:fs");f.appendFileSync(".unbreak/calls","s");setTimeout(()=>f.writeFileSync(".unbreak/orphan","x"),2400)',
	);
	start("--trust");
	await until(() => read(".unbreak/calls") === "xs");
	put(".unbreak/config.json", `${read(".unbreak/config.json")} `);
	await until(() => out.includes("Execution paused") && count() >= 1);
	await stop();
	start("--trust");
	await until(() => read(".unbreak/calls") === "xss");
	await stop();
	await wait(2700);
	expect(existsSync(path(".unbreak/orphan"))).toBe(false);
}, 90000);
it("reports timeout as incomplete and keeps watching", async () => {
	fixture();
	put("runner.cjs", "setTimeout(()=>{},10000)");
	put(
		".unbreak/config.json",
		read(".unbreak/config.json").replace("15000", "350"),
	);
	start("--trust");
	await until(() => count() === 1);
	expect(result().results[0].state).toBe("timeout");
	put("next", "x");
	await until(() => count() === 2);
	expect(result().exitCode).toBe(2);
}, 90000);
it("pauses when a local script entry point is replaced", async () => {
	fixture();
	start("--trust");
	await until(() => count() === 1);
	put("runner.cjs", 'require("node:fs").writeFileSync(".unbreak/unsafe","x")');
	await until(() => out.includes("Execution paused") && count() >= 2);
	expect(existsSync(path(".unbreak/unsafe"))).toBe(false);
}, 60000);
it("bounds self-triggering scripts and falls back to observation", async () => {
	fixture();
	put("runner.cjs", 'require("node:fs").appendFileSync("generated.txt","x")');
	start("--trust");
	await until(() => out.includes("Execution paused") && count() === 1);
	expect(read("generated.txt")).toBe("xxx");
	expect(result().summary.unverified).toBeGreaterThan(0);
}, 90000);
