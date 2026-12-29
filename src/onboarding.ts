import { existsSync, lstatSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join, relative } from "node:path";
import { createInterface } from "node:readline";
import { authorize, playwrightVersion, validateSite } from "./browser.js";
import { type Config, manifest, validate } from "./project.js";
import { guardedJSON } from "./tests/collect.js";
import { plan } from "./visual.js";

const stat = (p: string) => lstatSync(p, { throwIfNoEntry: false });
function detect() {
	const p = manifest();
	const pkg = stat("package.json") ? guardedJSON("package.json") : {};
	const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
	const frameworks = Object.entries({
		next: "Next.js",
		react: "React",
		vite: "Vite",
		vue: "Vue",
		svelte: "Svelte",
		"@sveltejs/kit": "Svelte",
	})
		.filter(([key]) => deps.includes(key))
		.map(([, label]) => label);
	if (!frameworks.length)
		frameworks.push(
			stat("index.html")?.isFile()
				? "Static HTML"
				: stat("package.json")
					? "Node.js"
					: "Files",
		);
	const paths = [
		"package.json",
		"package-lock.json",
		"pnpm-lock.yaml",
		"bun.lock",
		"bun.lockb",
		"yarn.lock",
		"tsconfig.json",
		"index.html",
		".gitignore",
		...["next", "vite", "svelte", "vue"].flatMap((n) =>
			["js", "mjs", "ts", "cjs"].map((ext) => `${n}.config.${ext}`),
		),
	].filter((f) => stat(f)?.isFile());
	const checks = ["typecheck", "type-check", "lint", "build", "test"].filter(
		(k) => p.scripts.includes(k),
	);
	return {
		...p,
		checks,
		paths,
		deps,
		frameworks: [...new Set(frameworks)],
		pin: pkg.packageManager,
	};
}
export function inspect(c: Config) {
	if (c.browser) validateSite(c.browser);
	if (c.visual) {
		if (!c.browser) throw Error("Visual capture requires browser settings");
		plan(c.browser, c.visual);
	}
	return c;
}
export type Setup = {
	profile?: string;
	nonInteractive?: boolean;
	snapshot?: boolean;
	trust?: boolean;
	origin?: string;
	visual?: boolean;
	protect?: string[];
};
export async function guide(o: Setup, existing?: Config) {
	if (!o.nonInteractive && !process.stdin.isTTY && o.snapshot)
		throw Error("Use --non-interactive with --snapshot in automation.");
	const p = detect();
	console.log(
		p.frameworks.join(", ") +
			" | " +
			(existing?.manager ?? p.manager) +
			" | Available checks: " +
			(p.checks.join(", ") || "none"),
	);
	console.log(
		"Suggested protection: " +
			(p.paths.join(", ") || "none; use --protect <path>"),
	);
	const rl = o.nonInteractive
		? undefined
		: createInterface({ input: process.stdin, output: process.stdout });
	const lines = rl?.[Symbol.asyncIterator]();
	async function ask(message: string) {
		if (!lines) return "";
		process.stdout.write(`${message} `);
		const answer = await lines.next();
		if (answer.done)
			throw Error("Setup interrupted. No configuration written.");
		return answer.value.trim();
	}
	rl?.on("SIGINT", () => rl.close());
	const yes = async (msg: string) =>
		/^y(es)?$/i.test(await ask(`${msg} [y/N]`));
	try {
		const profile =
			o.profile ??
			(existing
				? existing.browser
					? "full"
					: existing.checks.length
						? "standard"
						: "basic"
				: (await ask(
						"basic (files), standard (+ scripts), full (+ browser) [basic]",
					)) || "basic");
		if (!["basic", "standard", "full"].includes(profile))
			throw Error("Choose basic, standard or full");
		const full = profile === "full";
		if (existing && (o.origin || o.protect))
			throw Error(
				"Existing configuration preserved. Use unbreak protect or review settings separately.",
			);
		if (!full && (o.origin || o.visual))
			throw Error("Browser options require --profile full");
		const c =
			existing ??
			validate({
				manager: p.manager,
				checks: profile === "basic" ? [] : p.checks,
				protected: o.protect ?? p.paths,
				timeoutMs: 120000,
			});
		if (
			existing &&
			((profile === "basic" && c.checks.length) || (!full && c.browser))
		)
			throw Error(
				"Profile conflicts with existing configuration. Omit --profile to reuse settings.",
			);
		if (full && !existing) {
			const origin =
				o.origin ??
				(await ask("Local application origin (e.g. http://127.0.0.1:3000)"));
			if (!origin)
				throw Error(
					"Full requires --origin <local-origin>. Start your application separately.",
				);
			c.browser = { origin, routes: [{ path: "/" }] };
		}
		if (full) {
			if (!c.browser)
				throw Error(
					"Existing configuration has no browser routes. Review browser configuration first.",
				);
			authorize(c.browser);
			if (c.browser.interactions?.length)
				throw Error(
					"Review interactions separately and use unbreak snapshot --browser --interact",
				);
		}
		const visual =
			full &&
			(o.visual ||
				(!o.nonInteractive &&
					(await yes("Capture screenshots of public pages only?"))));
		if (visual && !c.visual) {
			if (existing)
				throw Error(
					"Existing configuration preserved. Configure visual routes first.",
				);
			c.visual = { routes: [{ path: "/", public: true }] };
		}
		inspect(c);
		console.log(
			(existing ? "Reusing" : "Proposed") +
				" configuration | Files enabled | Protected: " +
				JSON.stringify(c.protected),
		);
		console.log(
			"Scripts: " +
				(c.checks.join(", ") ||
					(profile === "basic" ? "omitted" : "incomplete (none discovered)")) +
				" | Browser: " +
				(full ? "enabled" : "omitted") +
				" | Visual: " +
				(visual ? "enabled" : "omitted"),
		);
		if (full)
			console.log(
				"Review local target: " +
					c.browser?.origin +
					" (" +
					c.browser?.routes.length +
					" routes). Start it separately. Chromium requires unbreak browser install.",
			);
		if (
			!existing &&
			!o.nonInteractive &&
			!(await yes("Create .unbreak/config.json with these settings?"))
		)
			throw Error("Setup cancelled. No changes made.");
		let capture = o.snapshot || (await yes("Capture an initial baseline now?"));
		if (capture && full && existing && !o.profile)
			throw Error(
				"Explicitly select --profile full to authorize local browser capture.",
			);
		let trust = !!o.trust;
		if (capture && c.checks.length && !trust) {
			if (o.nonInteractive)
				throw Error(
					"Review scripts first. Pass --trust for this capture or omit --snapshot.",
				);
			trust = await yes(
				"Allow these package scripts and hooks to execute arbitrary code as you for this capture?",
			);
			if (!trust) capture = false;
		}
		return {
			trust,
			c,
			capture,
			flags:
				(c.checks.length ? " --trust" : "") +
				(full ? " --browser" : "") +
				(visual ? " --visual" : ""),
			visual,
			full,
		};
	} finally {
		rl?.close();
	}
}

// Inspect files only. Even a version probe can execute a project-selected manager.
function onPath(name: string) {
	return (process.env.PATH ?? "").split(delimiter).some((dir) => {
		if (
			!isAbsolute(dir) ||
			(!isAbsolute(relative(process.cwd(), dir)) &&
				!relative(process.cwd(), dir).startsWith(".."))
		)
			return false;
		return (process.platform === "win32" ? [".exe", ".cmd"] : [""]).some(
			(ext) => {
				const s = stat(join(dir, name + ext));
				return s?.isSymbolicLink() || s?.isFile();
			},
		);
	});
}
function browserFiles() {
	const cache = join(
		homedir(),
		".cache",
		"unbreak",
		`playwright-${playwrightVersion}`,
	);
	const root =
		process.env.PLAYWRIGHT_BROWSERS_PATH ||
		(process.platform === "win32"
			? join(
					process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"),
					"ms-playwright",
				)
			: process.platform === "darwin"
				? join(homedir(), "Library", "Caches", "ms-playwright")
				: join(
						process.env.XDG_CACHE_HOME || join(homedir(), ".cache"),
						"ms-playwright",
					));
	for (const req of [
		createRequire(import.meta.url),
		createRequire(join(cache, "loader.js")),
	]) {
		try {
			if (
				guardedJSON(req.resolve("playwright/package.json")).version !==
				playwrightVersion
			)
				continue;
			const core = createRequire(
				req.resolve("playwright/package.json"),
			).resolve("playwright-core/package.json");
			const revision = guardedJSON(
				join(core, "..", "browsers.json"),
			).browsers.find(
				(b: { name: string }) => b.name === "chromium-headless-shell",
			).revision;
			if (!/^\d+$/.test(revision)) continue;
			const base = join(root, `chromium_headless_shell-${revision}`);
			if (
				readdirSync(base).some(
					(d) =>
						stat(join(base, d))?.isDirectory() &&
						[
							"chrome-headless-shell",
							"chrome-headless-shell.exe",
							"headless_shell",
							"headless_shell.exe",
						].some((n) => stat(join(base, d, n))?.isFile()),
				)
			)
				return true;
		} catch {}
	}
	return false;
}
export async function diagnose(
	settings: () => Config,
	baseline: () =>
		| {
				id: string;
				browser?: unknown;
				visual?: string;
				results: { script: string; state: string }[];
		  }
		| undefined,
	probe: boolean,
	json: boolean,
) {
	const checks: { name: string; state: string; detail: string }[] = [];
	function check(
		name: string,
		ok: boolean,
		detail: string,
		fix: string,
		optional = false,
	) {
		checks.push({
			name,
			state: ok ? "ok" : optional ? "optional" : "incomplete",
			detail: ok ? detail : fix,
		});
	}
	check(
		"node",
		Number(process.versions.node.split(".")[0]) >= 22,
		process.version,
		"Install Node.js 22 or newer.",
	);
	let p: ReturnType<typeof detect> | undefined, c: Config | undefined;
	try {
		p = detect();
	} catch {}
	check(
		"project",
		!!p,
		p?.frameworks.join(", ") ?? "",
		"Review package.json and project file permissions.",
	);
	const safe = stat(".unbreak")?.isDirectory();
	try {
		if (safe) c = inspect(settings());
	} catch {}
	check(
		"configuration",
		!!c,
		"Valid",
		safe
			? "Review .unbreak/config.json or run setup if absent."
			: "Run unbreak setup in the project root. Avoid symlinks.",
	);
	const manager = c?.manager ?? p?.manager ?? "npm";
	const compatible = !p?.pin || String(p.pin).split("@")[0] === manager;
	check(
		"manager",
		onPath(manager) && compatible,
		`${manager} found on PATH. Check the pinned version separately.`,
		`Install ${manager} and check packageManager against configuration.`,
		!c?.checks.length,
	);
	check("git", onPath("git"), "Git available", "Install Git and check PATH.");
	if (p?.pin) {
		const pin = String(p.pin).split("@")[1]?.split("+")[0];
		let installed: string | undefined;
		for (const dir of (process.env.PATH ?? "").split(delimiter)) {
			if (
				!isAbsolute(dir) ||
				!stat(
					join(dir, process.platform === "win32" ? `${manager}.cmd` : manager),
				)
			)
				continue;
			for (const base of ["node_modules", "../lib/node_modules"]) {
				try {
					installed = guardedJSON(
						join(dir, base, manager, "package.json"),
					).version;
					break;
				} catch {}
			}
			break;
		}
		check(
			"manager pin",
			!!pin && compatible && installed === pin,
			"Installed metadata matches packageManager.",
			"Verify the installed manager version against packageManager. Shims may hide the version.",
			!installed || !c?.checks.length,
		);
	}
	if (p) {
		const missing = p.deps.filter(
			(n) =>
				n === ".." ||
				n.endsWith("/..") ||
				!/^(@[\w.-]+\/)?[\w.-]+$/.test(n) ||
				!existsSync(join("node_modules", n, "package.json")),
		);
		check(
			"dependencies",
			!missing.length,
			"Direct package manifests present",
			missing.length +
				" dependencies unresolved. Review the lockfile and install dependencies or check workspace hoisting.",
			!c?.checks.length,
		);
		check(
			"scripts",
			!!c?.checks.length && c.checks.every((n) => p.scripts.includes(n)),
			"Configured names present; execution untested",
			c?.checks.length
				? "Review missing package scripts."
				: "Omitted. No configured scripts.",
			!c?.checks.length,
		);
	}
	let b: ReturnType<typeof baseline>;
	try {
		if (safe) b = baseline();
	} catch {}
	check(
		"baseline",
		!!b,
		b?.id ?? "",
		"No valid snapshot. Review settings and capture a baseline.",
	);
	if (c?.checks.length)
		check(
			"script baseline",
			c.checks.every((n) =>
				b?.results.some((r) => r.script === n && r.state === "passed"),
			),
			"Passed at capture",
			"Review failed or missing checks before a trusted snapshot.",
		);
	check(
		"browser",
		browserFiles(),
		"Playwright and Chromium shell files found; launch untested",
		"Run unbreak browser install for Chromium.",
		!c?.browser,
	);
	if (c?.browser) {
		check(
			"browser baseline",
			!!b?.browser,
			"Capture present",
			"Review routes and snapshot with --browser.",
		);
		if (c.visual)
			check(
				"visual baseline",
				!!b?.visual,
				"Snapshot references visual capture",
				"Review public routes and snapshot with --visual.",
			);
	}
	let reachable = false;
	if (probe && c?.browser)
		try {
			authorize(c.browser);
			const response = await fetch(
				c.browser.origin + c.browser.routes[0].path,
				{
					method: "HEAD",
					redirect: "manual",
					signal: AbortSignal.timeout(2500),
				},
			);
			reachable = response.ok;
		} catch {}
	check(
		"application",
		reachable,
		"First route answered HEAD successfully",
		!c?.browser
			? "Omitted. No browser configuration."
			: probe
				? "Check local server, first route and HEAD support. Remote requests are blocked."
				: "Skipped. Use doctor --probe for a reviewed loopback target.",
		!probe || !c?.browser,
	);
	let sdk = false;
	try {
		const req = createRequire(import.meta.url);
		req.resolve("@modelcontextprotocol/server");
		req.resolve("zod");
		sdk = true;
	} catch {}
	check(
		"mcp",
		sdk,
		"Dependencies resolved. Use unbreak mcp from this root. Client connection untested.",
		"Install optional dependencies before connecting MCP.",
		true,
	);

	let declared = false;
	let configured = false;
	const client = stat(".mcp.json");
	if (client)
		try {
			const entry = guardedJSON(".mcp.json", 1024 * 1024).mcpServers?.unbreak;
			declared = entry !== undefined;
			configured =
				typeof entry?.command === "string" &&
				!!entry.command &&
				Array.isArray(entry.args) &&
				entry.args.includes("mcp");
		} catch {}
	check(
		"mcp configuration",
		configured,
		"Project stdio entry detected; review command, root and permissions.",
		client
			? "Check .mcp.json mcpServers.unbreak command and args."
			: "No project .mcp.json. Configure unbreak mcp in your client if needed.",
		!declared,
	);
	const exitCode = checks.some((x) => x.state === "incomplete") ? 2 : 0;
	console.log(
		json
			? JSON.stringify({ checks, exitCode })
			: checks.map((x) => `${x.name} [${x.state}] ${x.detail}`).join("\n"),
	);
	process.exitCode = exitCode;
}
