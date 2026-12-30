import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	closeSync,
	constants,
	existsSync,
	fstatSync,
	lstatSync,
	openSync,
	readdirSync,
	readFileSync,
	readSync,
} from "node:fs";
import { delimiter, dirname, isAbsolute, resolve } from "node:path";
import spawn from "cross-spawn";
import picomatch from "picomatch";
import { type Binding, validateBindings } from "./tests/schema.js";

// Windows subprocess lookup can otherwise prefer executables inside the scanned project.
function executable(name: string) {
	if (process.platform !== "win32") return name;
	for (const entry of (
		process.env.PATH ??
		Object.entries(process.env).find(
			([key]) => key.toUpperCase() === "PATH",
		)?.[1] ??
		""
	).split(delimiter)) {
		const folder = entry.replace(/^"|"$/g, "");
		if (
			!isAbsolute(folder) ||
			resolve(folder).toLowerCase() === process.cwd().toLowerCase()
		)
			continue;
		for (const suffix of [".exe", ".cmd"]) {
			const p = resolve(folder, name + suffix);
			if (existsSync(p)) return p;
		}
	}
	return undefined;
}
function resolveSystem(name: string) {
	return (
		executable(name) ??
		resolve(process.env.SystemRoot ?? "C:/Windows", "System32", `${name}.exe`)
	);
}
export function git(...args: string[]) {
	const bin = executable("git");
	if (!bin) return null;
	const r = spawnSync(
		bin,
		["--no-optional-locks", "-c", "core.fsmonitor=false", ...args],
		{
			encoding: "utf8",
			timeout: 30000,
			maxBuffer: 64 * 1024 * 1024,
			windowsHide: true,
		},
	);
	return r.status === 0 ? r.stdout : null;
}
export function info() {
	const status = git(
		"status",
		"--porcelain=v1",
		"--untracked-files=all",
		"--",
		".",
		":(exclude).unbreak",
	);
	return {
		branch: git("branch", "--show-current")?.trim() || null,
		commit: git("rev-parse", "--verify", "HEAD")?.trim() || null,
		status: status?.trimEnd() ?? null,
	};
}
export const managers = ["npm", "pnpm", "yarn", "bun"];
export function manifest() {
	if (!existsSync("package.json"))
		return { scripts: [] as string[], manager: "npm" };
	if (!lstatSync("package.json").isFile())
		throw Error("Expected regular package.json");
	const p = JSON.parse(readFileSync("package.json", "utf8"));
	const manager = String(p.packageManager ?? "").split("@")[0];
	return {
		scripts: Object.keys(p.scripts ?? {}),
		manager: managers.includes(manager)
			? manager
			: existsSync("pnpm-lock.yaml")
				? "pnpm"
				: existsSync("yarn.lock")
					? "yarn"
					: existsSync("bun.lock") || existsSync("bun.lockb")
						? "bun"
						: "npm",
	};
}

import type { Site } from "./browser.js";
export type Config = {
	testReports?: Record<string, Binding>;
	visual?: import("./visual.js").Visual;
	browser?: Site;
	manager: string;
	checks: string[];
	protected: string[];
	timeoutMs: number;
};
export function normalize(s: string) {
	const path = s.replaceAll("\\", "/").replace(/^\.\//, "");
	if (
		!path ||
		/\p{Cc}/u.test(path) ||
		/^(\/|!|[a-z]:)|(^|\/)\.\.(\/|$)/i.test(path) ||
		path.length > 512
	)
		throw Error("Expected relative path or glob");
	return path;
}
export function validate(c: Config) {
	if (
		!managers.includes(c.manager) ||
		!Array.isArray(c.checks) ||
		!c.checks.every((s) => typeof s === "string" && /^[\w][\w:.-]*$/.test(s)) ||
		c.checks.length > 64 ||
		new Set(c.checks).size !== c.checks.length ||
		!Array.isArray(c.protected) ||
		!Number.isInteger(c.timeoutMs) ||
		c.timeoutMs < 1 ||
		c.timeoutMs > 3600000
	)
		throw Error("Invalid configuration");
	return {
		testReports: validateBindings(c.testReports, c.checks),
		visual: c.visual,
		browser: c.browser,
		manager: c.manager,
		checks: c.checks,
		protected: c.protected.map(normalize),
		timeoutMs: c.timeoutMs,
	};
}
export const skip =
	/^(?:\.git|\.unbreak|node_modules|dist|build|out|coverage|target|vendor|\.next|\.nuxt|\.cache|\.turbo|\.venv|__pycache__|\.ssh|\.aws|\.gnupg|\.npmrc|\.yarnrc.*|\.netrc|\.pypirc|\.gitconfig|\.docker|\.kube|\.env.*|.*\.env\..*|\.yarn|\.pnpm-store|\.git-credentials|auth\.json|\.htpasswd|\.config|\.npm|\.azure|\.gcloud|\.envrc|\.tokens?|id_(?:rsa|dsa|ed25519|ecdsa).*|.*(?:secret|credential|password|token[s]?\.(?:json|txt|yaml|yml)|private[-_]?key).*|.*\.(?:pem|key|crt|p12|pfx|ppk|der|kdbx|jks|env|log|keystore))$/i;
function gitMetadata() {
	let current = process.cwd();
	while (true) {
		if (
			existsSync(resolve(current, ".git")) ||
			existsSync(resolve(current, ".gitignore"))
		)
			return true;
		const parent = dirname(current);
		if (parent === current) return false;
		current = parent;
	}
}
export function identity(s: import("node:fs").BigIntStats) {
	if (!s.isFile()) throw Error("Expected regular file");
	return [
		s.dev,
		s.ino,
		s.mode,
		s.nlink,
		s.size,
		s.birthtimeNs,
		s.ctimeNs,
		s.mtimeNs,
	].join("/");
}
export const readFlags =
	constants.O_RDONLY |
	(constants.O_NOFOLLOW ?? 0) |
	(constants.O_NONBLOCK ?? 0);
export function hashFile(
	path: string,
	buffer: Buffer,
	expected?: string,
	opened?: number,
) {
	const fd = opened ?? openSync(path, readFlags);
	try {
		const before = fstatSync(fd, { bigint: true });
		if (!before.isFile() || before.size > BigInt(Number.MAX_SAFE_INTEGER))
			throw Error("Expected regular file");
		if (expected && identity(before) !== expected) throw Error("Replaced file");
		const size = Number(before.size);
		const hash = createHash("sha256");
		let total = 0;
		while (total < size) {
			const n = readSync(
				fd,
				buffer,
				0,
				Math.min(buffer.length, size - total),
				null,
			);
			if (!n) break;
			hash.update(buffer.subarray(0, n));
			total += n;
		}
		const after = fstatSync(fd, { bigint: true });
		if (
			total !== size ||
			identity(before) !== identity(after) ||
			(expected && identity(lstatSync(path, { bigint: true })) !== expected)
		)
			throw Error("File changed during snapshot. Retry when writes finish.");
		return hash.digest("hex");
	} finally {
		closeSync(fd);
	}
}
export function files(
	visit?: (dir: string) => void,
	read = hashFile,
	scope?: (listing: string | null) => void,
) {
	const buffer = Buffer.allocUnsafe(128 * 1024);
	const entries: [string, string][] = [];
	const tracked = git("rev-parse", "--is-inside-work-tree")?.trim() === "true";
	const listing = tracked
		? git(
				"ls-files",
				"-z",
				"--cached",
				"--others",
				"--exclude-standard",
				"--",
				".",
			)
		: null;
	if (!tracked && gitMetadata())
		throw Error(
			"Git unavailable or outside working tree; cannot safely apply ignore rules",
		);
	if (tracked && listing === null) throw Error("Cannot enumerate Git files");
	scope?.(listing);
	const allowed = listing === null ? null : new Set(listing.split("\0"));
	const dirs = new Set<string>();
	for (const file of allowed ?? []) {
		let i = file.indexOf("/");
		while (i >= 0) {
			dirs.add(file.slice(0, i));
			i = file.indexOf("/", i + 1);
		}
	}
	function walk(dir: string) {
		visit?.(dir || ".");
		for (const e of readdirSync(dir || ".", { withFileTypes: true })) {
			if (!tracked && (e.name === ".git" || e.name === ".gitignore"))
				throw Error("Git unavailable for nested project");
			if (skip.test(e.name) || e.isSymbolicLink()) continue;
			const path = dir + e.name;
			if (e.isDirectory() && (!allowed || dirs.has(path))) walk(`${path}/`);
			else if (e.isFile() && (!allowed || allowed.has(path)))
				entries.push([path, read(path, buffer)]);
		}
	}
	walk("");
	// Directory iteration order is filesystem-dependent. Stable ordering also
	// keeps comparison-context hashes identical across independent processes.
	return Object.fromEntries(
		entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
	);
}
export function compare(
	a: Record<string, string>,
	b: Record<string, string>,
	patterns: string[],
) {
	const protectedPath = picomatch(patterns, {
		dot: true,
		nocase: process.platform === "win32",
		noext: true,
	});
	return [...new Set([...Object.keys(a), ...Object.keys(b)])]
		.sort()
		.filter((k) => a[k] !== b[k])
		.map((path) => ({
			path,
			kind: !Object.hasOwn(a, path)
				? "added"
				: !Object.hasOwn(b, path)
					? "deleted"
					: "modified",
			protected: protectedPath(path),
		}));
}
export type Result = {
	script: string;
	code: number | null;
	state: "missing" | "timeout" | "error" | "passed" | "failed";
};
export async function run(
	c: Config,
	script: string,
	reportPath?: string,
	signal?: AbortSignal,
): Promise<Result> {
	signal?.throwIfAborted();
	if (!manifest().scripts.includes(script))
		return { script, code: null, state: "missing" };
	return new Promise((resolve) => {
		const win = process.platform === "win32";
		const bin = executable(c.manager);
		if (!bin) {
			resolve({ script, state: "error", code: null });
			return;
		}
		const env = { ...process.env };
		for (const key of Object.keys(env))
			if (key.toUpperCase() === "UNBREAK_TEST_REPORT") delete env[key];
		if (reportPath) env.UNBREAK_TEST_REPORT = reportPath;
		const child = spawn(bin, ["run", script], {
			env,
			stdio: "ignore",
			windowsHide: true,
			detached: !win,
		});
		let expired = false;
		const terminate = () => {
			if (expired) return;
			expired = true;
			if (child.pid) {
				if (win) {
					const killed = spawnSync(
						resolveSystem("taskkill"),
						["/pid", String(child.pid), "/T", "/F"],
						{
							windowsHide: true,
							timeout: 5000,
						},
					);
					if (killed.status !== 0) {
						const fallback = spawnSync(
							resolveSystem("pwsh"),
							[
								"-NoProfile",
								"-NonInteractive",
								"-Command",
								`[System.Diagnostics.Process]::GetProcessById(${child.pid}).Kill($true)`,
							],
							{ windowsHide: true, timeout: 5000 },
						);
						if (fallback.status !== 0)
							console.error("Could not confirm child process termination");
					}
				} else
					try {
						process.kill(-child.pid, "SIGKILL");
					} catch {}
				child.kill();
			}
		};
		const timer = setTimeout(terminate, c.timeoutMs);
		signal?.addEventListener("abort", terminate, { once: true });
		child.once("error", () => {
			clearTimeout(timer);
			signal?.removeEventListener("abort", terminate);
			resolve({ script, code: null, state: "error" });
		});
		child.once("close", (code) => {
			clearTimeout(timer);
			signal?.removeEventListener("abort", terminate);
			resolve({
				script,
				code,
				state: expired
					? "timeout"
					: code === null
						? "error"
						: code === 0
							? "passed"
							: "failed",
			});
		});
	});
}
