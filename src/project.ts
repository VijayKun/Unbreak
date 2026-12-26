import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import spawn from "cross-spawn";
import picomatch from "picomatch";

export function git(...args: string[]) {
	const r = spawnSync(
		"git",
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
		!Array.isArray(c.protected) ||
		!Number.isInteger(c.timeoutMs) ||
		c.timeoutMs < 1 ||
		c.timeoutMs > 3600000
	)
		throw Error("Invalid configuration");
	return {
		visual: c.visual,
		browser: c.browser,
		manager: c.manager,
		checks: c.checks,
		protected: c.protected.map(normalize),
		timeoutMs: c.timeoutMs,
	};
}
const skip =
	/^(?:\.git|\.unbreak|node_modules|dist|build|out|coverage|target|vendor|\.next|\.nuxt|\.cache|\.turbo|\.venv|__pycache__|\.ssh|\.aws|\.gnupg|\.npmrc|\.yarnrc.*|\.netrc|\.pypirc|\.gitconfig|\.docker|\.kube|\.env.*|.*\.env\..*|\.yarn|\.pnpm-store|\.git-credentials|auth\.json|\.htpasswd|\.config|\.npm|\.azure|\.gcloud|\.envrc|\.tokens?|id_(?:rsa|dsa|ed25519|ecdsa).*|.*(?:secret|credential|password|token[s]?\.(?:json|txt|yaml|yml)|private[-_]?key).*|.*\.(?:pem|key|crt|p12|pfx|ppk|der|kdbx|jks|env|log|keystore))$/i;
export function files() {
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
	if (!tracked && (existsSync(".git") || existsSync(".gitignore")))
		throw Error(
			"Git unavailable or outside working tree; cannot safely apply ignore rules",
		);
	if (tracked && listing === null) throw Error("Cannot enumerate Git files");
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
		for (const e of readdirSync(dir || ".", { withFileTypes: true })) {
			if (skip.test(e.name) || e.isSymbolicLink()) continue;
			const path = dir + e.name;
			if (e.isDirectory() && (!allowed || dirs.has(path))) walk(`${path}/`);
			else if (e.isFile() && (!allowed || allowed.has(path)))
				entries.push([
					path,
					createHash("sha256").update(readFileSync(path)).digest("hex"),
				]);
		}
	}
	walk("");
	return Object.fromEntries(entries);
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
export async function run(c: Config, script: string): Promise<Result> {
	if (!manifest().scripts.includes(script))
		return { script, code: null, state: "missing" };
	return new Promise((resolve) => {
		const win = process.platform === "win32";
		const child = spawn(c.manager, ["run", script], {
			stdio: "ignore",
			windowsHide: true,
			detached: !win,
		});
		let expired = false;
		const timer = setTimeout(() => {
			expired = true;
			if (child.pid) {
				if (win) {
					const killed = spawnSync(
						"taskkill",
						["/pid", String(child.pid), "/T", "/F"],
						{
							windowsHide: true,
							timeout: 5000,
						},
					);
					if (killed.status !== 0) {
						const fallback = spawnSync(
							"pwsh",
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
		}, c.timeoutMs);
		child.once("error", () => {
			clearTimeout(timer);
			resolve({ script, code: null, state: "error" });
		});
		child.once("close", (code) => {
			clearTimeout(timer);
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
