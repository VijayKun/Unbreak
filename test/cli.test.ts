import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { compare, normalize, validate } from "../src/project.js";

let cwd: string;
function exec(bin: string, ...args: string[]) {
	const p = spawnSync(bin, args, { cwd, encoding: "utf8", timeout: 15000 });
	if (p.error) throw p.error;
	return { code: p.status, out: p.stdout + p.stderr };
}
const cli = (...args: string[]) =>
	exec(process.execPath, resolve("dist/cli.js"), ...args);
const put = (path: string, value = "") => writeFileSync(join(cwd, path), value);
function git(...args: string[]) {
	expect(exec("git", ...args).code).toBe(0);
}
beforeEach(() => {
	cwd = mkdtempSync(join(tmpdir(), "unbreak sample "));
	git("init", "-q");
	put("app.js", "original");
	git("add", "app.js");
	git(
		"-c",
		"user.name=Fixture",
		"-c",
		"user.email=test@example.org",
		"commit",
		"-qm",
		"initial",
	);
});
afterEach(() =>
	rmSync(cwd, {
		recursive: true,
		force: true,
		maxRetries: 12,
		retryDelay: 100,
	}),
);
it("normalizes portable globs and rejects executable input", () => {
	expect(
		compare({}, { "src/a.ts": "x" }, [normalize("src\\**\\*.ts")])[0].protected,
	).toBe(true);
	expect(() => normalize("../x")).toThrow();
	expect(() =>
		validate({
			manager: "npm",
			timeoutMs: 1,
			protected: [],
			checks: ["run & echo"],
		}),
	).toThrow();
});
it("requires configuration and preserves it", () => {
	expect(cli("status").code).toBe(2);
	expect(cli("init").code).toBe(0);
	expect(JSON.parse(cli("status").out).git.status).toBe("");
	cli("protect", "add", "app.js");
	expect(cli("init").code).toBe(2);
	expect(cli("protect", "list").out).toContain("app.js");
	expect(cli("protect", "remove", "app.js").out).toContain("No protected");
});
it("compares dirty baselines, filters sensitive files and selects older snapshots", () => {
	put("app.js", "dirty");
	put("gone");
	cli("init");
	cli("protect", "add", "*.js");
	expect(cli("snapshot").code).toBe(0);
	const b = JSON.parse(cli("status").out).baseline.id;
	expect(
		JSON.parse(readFileSync(join(cwd, ".unbreak", `${b}.json`), "utf8")).git
			.status,
	).toContain("app.js");
	put("app.js", "original");
	put("new file");
	put(".env.local", "dummy");
	put("credentials.json");
	put("test.pem");
	rmSync(join(cwd, "gone"));
	expect(cli("check").code).toBe(1);
	cli("snapshot");
	expect(JSON.parse(cli("diff", "--json").out).changes).toEqual([]);
	expect(JSON.parse(cli("diff", "--json", "-b", b).out).changes).toEqual([
		{ path: "app.js", kind: "modified", protected: true },
		{ path: "gone", kind: "deleted", protected: false },
		{ path: "new file", kind: "added", protected: false },
	]);
}, 20000);
it("records actual script outcomes and distinguishes failures", () => {
	put("package.json", JSON.stringify({ scripts: { build: "node build.cjs" } }));
	put("build.cjs", "process.exit(0)");
	cli("init");
	expect(cli("snapshot").code).toBe(2);
	expect(cli("snapshot", "--trust").code).toBe(0);
	put("build.cjs", "process.exit(7)");
	const result = cli("check", "--trust");
	expect(result.out).toContain("NEW FAILURE exit 7");
	expect(result.code).toBe(1);
	expect(cli("snapshot", "--trust").code).toBe(1);
	expect(cli("check", "--trust").out).toContain("pre-existing failure");
	put("package.json", "{}");
	expect(cli("check", "--trust").code).toBe(2);
}, 30000);
it("times out a subprocess", async () => {
	put("package.json", JSON.stringify({ scripts: { test: "node wait.cjs" } }));
	put(
		"wait.cjs",
		"setTimeout(()=>require('fs').writeFileSync('late','yes'),3500)",
	);
	cli("init");
	put(
		".unbreak/config.json",
		JSON.stringify({
			manager: "npm",
			checks: ["test"],
			protected: [],
			timeoutMs: 1500,
		}),
	);
	expect(cli("snapshot", "--trust").out).toContain("timeout");
	await new Promise((resolve) => setTimeout(resolve, 4000));
	expect(() => readFileSync(join(cwd, "late"))).toThrow();
}, 20000);
it("excludes tracked credentials and ignored files", () => {
	put(".gitignore", "ignored.txt");
	put("ignored.txt");
	for (const file of [
		".env.production",
		".npmrc",
		"vault.kdbx",
		"auth.json",
		"server.key",
		"id_ed25519",
		"credentials.csv",
	]) {
		put(file, "synthetic");
		git("add", "--", file);
	}
	cli("init");
	cli("snapshot");
	const id = JSON.parse(cli("status").out).baseline.id;
	expect(
		Object.keys(
			JSON.parse(readFileSync(join(cwd, ".unbreak", `${id}.json`), "utf8"))
				.files,
		).sort(),
	).toEqual([".gitignore", "app.js"]);
}, 20000);
it("keeps baseline protections and correctly encodes unusual filenames", () => {
	cli("init");
	cli("protect", "add", "*.js");
	cli("snapshot");
	cli("protect", "remove", "*.js");
	put("a & b.js");
	expect(JSON.parse(cli("diff", "--json").out).changes).toEqual([
		{ path: "a & b.js", kind: "added", protected: true },
	]);
	expect(cli("check").code).toBe(1);
}, 20000);
it("rejects traversal, corrupt metadata and incomplete checks", () => {
	cli("init");
	cli("snapshot");
	expect(cli("check").code).toBe(2);
	expect(cli("diff", "-b", "../config").code).toBe(2);
	const id = JSON.parse(cli("status").out).baseline.id;
	put(
		`.unbreak/${id}.json`,
		JSON.stringify({
			id,
			time: new Date(),
			files: ["oops"],
			results: [],
			patterns: [],
		}),
	);
	expect(cli("diff", "--json").code).toBe(2);
}, 20000);
it("refuses to include ignored files when Git is unavailable", () => {
	put(".gitignore", "local.txt");
	put("local.txt", "dummy");
	cli("init");
	const res = spawnSync(
		process.execPath,
		[resolve("dist/cli.js"), "snapshot", "--json"],
		{
			cwd,
			encoding: "utf8",
			env: { PATH: cwd, SystemRoot: process.env.SystemRoot },
		},
	);
	expect(res.status).toBe(2);
	expect(JSON.parse(res.stdout).error).toContain("Git unavailable");
}, 15000);
it("reports script outcomes and protected file evidence together", () => {
	put("package.json", JSON.stringify({ scripts: { test: "node app.js" } }));
	put("app.js", "process.exit(0)");
	cli("init");
	cli("protect", "add", "app.js");
	expect(cli("snapshot", "--trust").code).toBe(0);
	put("app.js", "process.exit(4)");
	const result = cli("check", "--trust", "--json");
	expect(result.code).toBe(1);
	const parsed = JSON.parse(result.out);
	expect(parsed.findings).toHaveLength(2);
	expect(parsed.results[0].code).toBe(4);
	expect(parsed.findings[0].route).toBe("app.js");
	expect(parsed.findings[1].severity).toBe("critical");
}, 30000);
it("does not overwrite a busy configuration or discard its lock", () => {
	const init = JSON.parse(cli("init").out);
	expect(init.created).toBe(".unbreak/config.json");
	put(".unbreak/config.lock", "writer");
	expect(cli("protect", "add", "app.js").code).toBe(2);
	expect(readFileSync(join(cwd, ".unbreak/config.lock"), "utf8")).toBe(
		"writer",
	);
	expect(cli("protect", "list").out).toContain("No protected");
}, 15000);
it("hashes multiple chunks including the last partial chunk", () => {
	const prefix = "x".repeat(1024 * 1024);
	put("large.txt", `${prefix}x`);
	cli("init");
	expect(cli("snapshot").code).toBe(0);
	expect(JSON.parse(cli("diff", "--json").out).changes).toEqual([]);
	put("large.txt", `${prefix}y`);
	expect(JSON.parse(cli("diff", "--json").out).changes).toEqual([
		{ path: "large.txt", kind: "modified", protected: false },
	]);
}, 15000);
it("refuses duplicate script execution and malformed success metadata", () => {
	cli("init");
	cli("snapshot");
	const id = JSON.parse(cli("status").out).baseline.id;
	const path = `.unbreak/${id}.json`;
	const b = JSON.parse(readFileSync(join(cwd, path), "utf8"));
	b.results = [{ script: "build", state: "failed", code: 0 }];
	put(path, JSON.stringify(b));
	expect(cli("diff").code).toBe(2);
	expect(() =>
		validate({
			manager: "npm",
			checks: ["test", "test"],
			protected: [],
			timeoutMs: 500,
		}),
	).toThrow();
}, 15000);
it("produces sorted stable inventories regardless of file creation order", () => {
	put("z-last.js", "z");
	put("a-first.js", "a");
	expect(cli("init").code).toBe(0);
	const snap = JSON.parse(cli("snapshot", "--json").out);
	const data = JSON.parse(
		readFileSync(join(cwd, ".unbreak", snap.baseline + ".json"), "utf8"),
	);
	const names = Object.keys(data.files);
	expect(names).toEqual([...names].sort());
}, 30000);
