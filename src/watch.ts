import { label } from "./profiles.js";
import { type FSWatcher, lstatSync, readdirSync, watch } from "node:fs";
import { Worker } from "node:worker_threads";
import type { Request, Response } from "./inventory.js";
import { skip } from "./project.js";
import type { Report } from "./report.js";
import { guardedJSON } from "./tests/collect.js";
import { digest } from "./tests/schema.js";

export type Session = {
	incremental?: boolean;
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
	const worker = new Worker(new URL("./inventory.js", import.meta.url), {
		execArgv: [],
	});
	let pending: ((r: Response | null) => void) | undefined;
	worker.on("message", (r) => pending?.(r));
	worker.on("error", () => {
		console.error("Inventory worker failed. Restart watch.");
		stop();
		process.exitCode = 2;
	});
	worker.on("exit", () => {
		pending?.(null);
		if (!stopped) {
			stop();
			process.exitCode = 2;
		}
	});
	let generation = 0,
		force = true,
		deadline = Infinity,
		sweep = Infinity,
		idleProbe = false;
	const changed = new Set<string>();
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
		if (stopped) return;
		stopped = true;
		void worker.terminate();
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
	function invalidate(path?: string) {
		idleProbe = false;
		generation++;
		if (!path || path.endsWith(".gitignore") || changed.size >= 8192)
			force = true;
		else changed.add(path);
		event();
	}
	function lost(dir: string) {
		force = true;
		if (!fallback) invalidate();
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
					invalidate();
					return;
				}
				if (dir === ".unbreak") {
					if (name === "config.json" || name === `${baseline}.json`)
						invalidate();
					return;
				}
				if (_kind === "rename") {
					const key = `${(dir === "." ? "" : dir) + name}/`;
					if (handles.has(key)) force = true;
					handles.get(key)?.close();
					handles.delete(key);
				}
				if (!skip.test(name) || control.test(name)) {
					const path = (dir === "." ? "" : dir) + name;
					if (
						handles.has(`${path}/`) ||
						name.includes("/") ||
						name.includes("\\")
					)
						invalidate();
					else invalidate(path);
				}
			});
			handles.set(dir, h);
			h.on("error", () => lost(dir));
		} catch {
			lost(dir);
		}
	}
	let incremental = false;
	async function scan(idle = false) {
		validate();
		const request: Request = {
			full: force || fallback || Date.now() >= deadline + (idle ? 15000 : 0),
			dirty: [...changed],
		};
		changed.clear();
		force = false;
		const result = await new Promise<Response | null>((resolve) => {
			pending = resolve;
			worker.postMessage(request);
		});
		pending = undefined;
		if (!result || stopped) {
			force = true;
			throw Error("Incomplete scan");
		}
		validate();
		const dirs = new Set([".unbreak", ...result.dirs]);
		for (const [dir, h] of handles)
			if (!dirs.has(dir)) {
				h.close();
				handles.delete(dir);
			}
		for (const dir of dirs) attach(dir);
		if (result.full) {
			deadline = Date.now() + 15000;
			sweep = deadline;
			console.log(
				"Full reconciliation",
				result.ms,
				"ms",
				result.hashed,
				"files",
			);
		}
		if (idle && !result.full) sweep = deadline + 15000;
		incremental = !result.full;
		return result.inventory;
	}
	// Include ignored root configuration without reading sensitive file contents.
	let nested: string[] = [];
	function trustState(includeNested = true) {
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
		if (includeNested) for (const p of nested) paths.push(p);
		return digest(paths.sort().map((p) => [p, stamp(p)]));
	}
	let latest: Record<string, string> = {};
	// Trust polling should scale with control paths, not every source file.
	function accept(inventory: Record<string, string>) {
		latest = inventory;
		if (allowed && !paused)
			nested = Object.keys(latest).filter(
				(p) => p.includes("/") && control.test(p.slice(p.lastIndexOf("/") + 1)),
			);
	}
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
		if (!dirty && !active && !pending && Date.now() >= sweep) {
			idleProbe = true;
			event();
		}
	}, 500);
	const poll = setInterval(() => {
		if (allowed && reviewed && !paused)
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
		attach(".");
		attach(".unbreak");
		if (allowed) reviewed = trustState();
		accept(await scan());
		if (allowed && !paused) {
			if (trustState(false) !== reviewed) pause();
			else reviewed = trustState();
		}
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
				const before = generation;
				const idle = idleProbe;
				idleProbe = false;
				accept(await scan(idle));
				guard();
				if (
					before !== generation &&
					(force || [...changed].some((path) => Object.hasOwn(latest, path)))
				) {
					event();
					continue;
				}
				const key = digest([latest, stamp(".unbreak/config.json"), paused]);
				if (key === last) continue;
				// Never publish a changed state from a deferred idle probe.
				if (idle && Date.now() >= deadline) {
					force = true;
					event();
					continue;
				}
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
					incremental,
				});
				guard();
				job.signal.throwIfAborted();
				const post = generation;
				const changedDuringCheck =
					before !== post &&
					(force || [...changed].some((path) => Object.hasOwn(latest, path)));
				const after = await scan();
				guard();
				if (
					changedDuringCheck ||
					post !== generation ||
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
					label(r),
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
					force = true;
					if (!dirty) {
						event();
						due = Date.now() + 1500;
					}
				}
			} finally {
				if (active) next = Date.now() + opts.cooldown;
				active = undefined;
			}
		}
	} catch (e) {
		if (!stopped) throw e;
	} finally {
		stop();
		await worker.terminate();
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
