import { watch, readdirSync, lstatSync, type FSWatcher } from "node:fs";
import { guardedJSON } from "./tests/collect.js";
import { files, skip } from "./project.js";
import { digest } from "./tests/schema.js";
import type { Report } from "./report.js";

export type Session = {
	signal: AbortSignal;
	guard: () => void;
	authorized: boolean;
	inventory: Record<string, string>;
};
export function interval(value: string) {
	if (!/^\d+$/.test(value) || Number(value) > 60000)
		throw Error("Use milliseconds from 0 to 60000");
	return Number(value);
}
// Treat literal local script entry points as part of the reviewed command.
// Shell expansion and dependencies still require a trusted working tree.
function entryPoints() {
	if (!lstatSync("package.json", { throwIfNoEntry: false })) return [];
	const manifest = guardedJSON("package.json");
	const paths = new Set<string>();
	for (const cmd of Object.values(manifest.scripts ?? {})) {
		if (typeof cmd !== "string") continue;
		for (const token of cmd.replaceAll("\\", "/").split(/[\s"';&|]+/)) {
			const p = token.replace(/^\.\//, "");
			if (
				/^(?:[\w.-]+\/)*[\w.-]+\.(?:[cm]?[jt]sx?|py|sh|ps1|cmd|bat)$/i.test(
					p,
				) &&
				!p.split("/").includes("..")
			)
				paths.add(p);
		}
	}
	return [...paths];
}
const control =
	/^(?:package\.json|bun\.lockb?|\.npmignore|\.gitmodules|\.gitattributes|\.babelrc.*|\.eslintrc.*|\.prettierrc.*|\.tool-versions|\.node-version|.*\.lockb?|.*lock\.json|pnpm-.*\.ya?ml|\.npmrc|\.yarnrc.*|\.pnpmfile.*|.*\.config\.[\w.]+|tsconfig.*\.json|\.gitignore|\.nvmrc|\.node-version|\.env.*|\.pnp.*)$/i;
function stamp(path: string) {
	const s = lstatSync(path, { throwIfNoEntry: false, bigint: true });
	return s
		? [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs, s.mode].join("-")
		: "missing";
}
export async function monitor(
	opts: {
		debounce: number;
		cooldown: number;
		trust?: boolean;
		browser?: boolean;
	},
	baseline: string,
	validate: () => void,
	check: (session: Session) => Promise<Report>,
	save: (r: Report) => void,
) {
	const protectedIds = new Set<string>();
	const entries = opts.trust ? entryPoints() : [];
	const handles = new Map<string, FSWatcher>();
	let first = Date.now();
	let active: AbortController | undefined,
		stopped = false,
		paused = false,
		dirty = true,
		due = 0,
		next = 0,
		last = "",
		previous = new Set<string>(),
		chain = 0;
	let wake: () => void = () => {};
	const stop = () => {
		stopped = true;
		active?.abort();
		wake();
	};
	const pause = () => {
		if (!paused)
			console.error(
				"Execution paused. Review trust files and restart watch. Continuing file comparison.",
			);
		paused = true;
		active?.abort();
	};
	const event = () => {
		if (stopped) return;
		if (!dirty) first = Date.now();
		dirty = true;
		due = Math.min(
			Date.now() + opts.debounce,
			first + Math.max(opts.debounce, 2000),
		);
		wake();
	};
	let fallback = false;
	function lost(dir: string) {
		handles.get(dir)?.close();
		handles.delete(dir);
		if (!fallback)
			console.error(
				"Native watch unavailable. Periodic reconciliation remains active.",
			);
		fallback = true;
	}
	function attach(dir: string) {
		if (handles.has(dir)) return;
		try {
			const h = watch(dir, (_kind, name) => {
				if (!name) {
					event();
					return;
				}
				if (dir === ".unbreak") {
					if (name === "config.json" || name === `${baseline}.json`) event();
					return;
				}
				if (_kind === "rename") {
					const key = `${(dir === "." ? "" : dir) + name}/`;
					handles.get(key)?.close();
					handles.delete(key);
				}
				if (!skip.test(name) || control.test(name)) event();
			});
			handles.set(dir, h);
			h.on("error", () => lost(dir));
		} catch {
			lost(dir);
		}
	}
	function scan() {
		validate();
		const dirs = new Set<string>([".unbreak"]);
		const inventory = files((dir) => dirs.add(dir));
		for (const [dir, h] of handles)
			if (!dirs.has(dir)) {
				h.close();
				handles.delete(dir);
			}
		for (const dir of dirs) attach(dir);
		return inventory;
	}
	// Include ignored root configuration without reading sensitive file contents.
	function trustState() {
		if (!lstatSync(".unbreak").isDirectory())
			throw Error("Unsafe data directory");
		const paths = [
			...entries,
			".unbreak/config.json",
			`.unbreak/${baseline}.json`,
			lstatSync(".git", { throwIfNoEntry: false })?.isDirectory()
				? ".git/config"
				: ".git",
		];
		for (const e of readdirSync(".")) if (control.test(e)) paths.push(e);
		for (const p of Object.keys(latest))
			if (p.includes("/") && control.test(p.split("/").at(-1) ?? ""))
				paths.push(p);
		return digest(paths.sort().map((p) => [p, stamp(p)]));
	}
	let latest: Record<string, string> = {};
	const allowed = !!(opts.trust || opts.browser);
	let reviewed = "";
	const guard = () => {
		if (stopped) throw Error("Stopped");
		if (allowed && !paused && trustState() !== reviewed) {
			pause();
			event();
			throw Error("Review required");
		}
	};
	const tick = setInterval(() => {
		if (!dirty) event();
	}, 15000);
	const poll = setInterval(() => {
		if (allowed && !paused)
			try {
				guard();
			} catch {
				pause();
				event();
			}
	}, 500);
	const quit = (line: Buffer) => {
		if (line.toString().trim() === "q") stop();
	};
	process.stdin.on("data", quit);
	process.on("SIGINT", stop);
	process.on("SIGTERM", stop);
	console.log(
		"Monitoring baseline",
		baseline,
		opts.trust ? "trusted scripts" : "scripts disabled",
		opts.browser ? "browser enabled" : "browser disabled",
		"• Ctrl+C or q then Enter to stop",
	);
	try {
		latest = scan();
		if (allowed) reviewed = trustState();
		while (!stopped) {
			const delay = Math.max(next, due) - Date.now();
			if (!dirty || delay > 0) {
				await new Promise<void>((resolve) => {
					const timer = setTimeout(resolve, dirty ? delay : 15000);
					wake = () => {
						clearTimeout(timer);
						resolve();
					};
				});
				continue;
			}
			dirty = false;
			try {
				latest = scan();
				guard();
				const key = digest([latest, stamp(".unbreak/config.json"), paused]);
				if (key === last) continue;
				const job = new AbortController();
				active = job;
				console.log(
					"Verifying",
					new Date().toISOString(),
					"baseline",
					baseline,
				);
				const r = await check({
					guard,
					signal: job.signal,
					authorized: !paused,
					inventory: latest,
				});
				guard();
				job.signal.throwIfAborted();
				const after = scan();
				guard();
				if (
					digest(after) !== digest(latest) ||
					key !== digest([after, stamp(".unbreak/config.json"), paused])
				) {
					console.log("Changes during verification. Queued latest state.");
					if (++chain >= 3 && allowed && !paused) {
						console.error(
							"Repeated writes during verification. Check generated output exclusions.",
						);
						pause();
					}
					last = "";
					event();
					continue;
				}
				chain = 0;
				save(r);
				last = key;
				const current = new Set(
					r.findings
						.filter((f) => f.classification === "verified")
						.map((f) => String(f.groupId)),
				);
				const retained = [...current].filter((id) => previous.has(id)).length;
				const incomplete = r.findings.filter(
					(f) => f.classification === "unverified",
				).length;
				const resolved = [...previous].filter(
					(id) => !current.has(id) && (!incomplete || protectedIds.has(id)),
				);
				const cleared = resolved.length;
				for (const id of resolved) {
					previous.delete(id);
					protectedIds.delete(id);
				}
				for (const f of r.findings)
					if (f.method === "protected file" && f.groupId)
						protectedIds.add(f.groupId);
				console.log(
					"Verified at",
					new Date().toISOString(),
					"changed files",
					r.changes.length,
					"active",
					current.size,
					"new",
					current.size - retained,
					"already reported",
					retained,
					"resolved",
					cleared,
					"incomplete",
					incomplete,
					"resolved tests",
					r.coverage?.resolved ?? 0,
					"• monitoring",
				);
				for (const f of r.findings)
					if (
						f.classification === "verified" &&
						!previous.has(String(f.groupId))
					)
						console.log(
							"New regression",
							f.groupId,
							JSON.stringify(f.route),
							JSON.stringify(f.method),
						);
				previous = incomplete ? new Set([...previous, ...current]) : current;
			} catch {
				if (!stopped) {
					console.error(
						"Verification incomplete. Check baseline, configuration and access. Previous report may be stale.",
					);
					if (allowed && !paused) {
						pause();
						event();
					}
					last = "";
				}
			} finally {
				if (active) next = Date.now() + opts.cooldown;
				active = undefined;
			}
		}
	} finally {
		clearInterval(tick);
		clearInterval(poll);
		for (const h of handles.values()) h.close();
		process.stdin.off("data", quit);
		process.stdin.pause();
		process.off("SIGINT", stop);
		process.off("SIGTERM", stop);
		console.log("Monitoring stopped.");
	}
}
