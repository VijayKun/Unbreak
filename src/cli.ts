#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import {
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { Command } from "commander";
import { group } from "./groups.js";
import { html } from "./html.js";
import { diagnose, guide, type Setup } from "./onboarding.js";
import {
	describe,
	type Layers,
	type Profile,
	profiles,
	select,
} from "./profiles.js";
import {
	type Config,
	compare,
	files,
	info,
	manifest,
	normalize,
	type Result,
	validate,
} from "./project.js";
import { prompt } from "./prompt.js";
import { approve, load, prune } from "./store.js";
import { guardedJSON, verify } from "./tests/collect.js";
import { compareTests } from "./tests/compare.js";
import { digest, type Suite } from "./tests/schema.js";
import { visual } from "./visual.js";

const cli = new Command()
	.name("unbreak")
	.description("Build more. Break less.")
	.version("0.6.0-beta.1")
	.addHelpText(
		"after",
		"\nStart in the project root with unbreak setup. Diagnose with unbreak doctor. Review scripts before --trust.\nFor optional Chromium checks run unbreak browser install. Use <command> --help for options.",
	);
const dir = ".unbreak",
	config = `${dir}/config.json`;
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
function directory(create = false) {
	if (create) mkdirSync(dir, { recursive: true });
	if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory())
		throw Error("Run unbreak init in the project root first");
}
function read(path: string) {
	if (!lstatSync(path, { throwIfNoEntry: false })?.isFile())
		throw Error(`Missing or unsafe file: ${path}`);
	return guardedJSON(path, 128 * 1024 * 1024);
}
function saveConfig(c: Config) {
	const tmp = `${config}.${randomUUID()}`;
	writeFileSync(tmp, json(c), { flag: "wx", mode: 0o600 });
	renameSync(tmp, config);
}
function settings(): Config {
	directory();
	return validate(read(config));
}

import {
	authorize,
	type Capture,
	capture,
	install,
	validateSite,
} from "./browser.js";
import { add, assess, display, type Report, report } from "./report.js";

type Snapshot = {
	testSuites?: Suite[];
	visual?: string;
	browser?: Capture;
	id: string;
	time: string;
	files: Record<string, string>;
	results: Result[];
	manager: string;
	patterns: string[];
};
function baseline(id?: string): Snapshot | undefined {
	const valid = /^\d{13}-[a-f0-9-]{36}$/;
	const key =
		id ??
		readdirSync(dir)
			.filter((n) => n.endsWith(".json") && valid.test(n.slice(0, -5)))
			.sort()
			.at(-1)
			?.slice(0, -5);
	if (key === undefined) return;
	if (!valid.test(key)) throw Error("Invalid baseline ID");
	if (!lstatSync(`${dir}/${key}.json`, { throwIfNoEntry: false }))
		throw Error(
			"Baseline not found. Run unbreak status for the active ID or inspect .unbreak/*.json.",
		);
	const b = read(`${dir}/${key}.json`);
	if (
		b.id !== key ||
		!b.files ||
		typeof b.files !== "object" ||
		Array.isArray(b.files) ||
		Object.values(b.files).some(
			(v) => typeof v !== "string" || !/^[a-f0-9]{64}$/.test(v),
		) ||
		typeof b.time !== "string" ||
		!Number.isFinite(Date.parse(b.time)) ||
		!Array.isArray(b.results) ||
		b.results.some(
			(r: Result) =>
				!r ||
				typeof r.script !== "string" ||
				!/^[\w][\w:.-]*$/.test(r.script) ||
				(r.code !== null && !Number.isInteger(r.code)) ||
				(r.state === "failed" && (!r.code || r.code < 0)) ||
				!["passed", "failed", "error", "missing", "timeout"].includes(
					r.state,
				) ||
				(r.state === "passed" && r.code !== 0),
		) ||
		!Array.isArray(b.patterns) ||
		b.patterns.some((p: string) => normalize(p) !== p)
	)
		throw Error("Invalid baseline");
	return b;
}
cli
	.command("init")
	.description("Discover scripts and create local configuration")
	.action(() => {
		const p = manifest();
		const checks = ["build", "typecheck", "type-check", "test"].filter((s) =>
			p.scripts.includes(s),
		);
		const c = { manager: p.manager, checks, timeoutMs: 120000, protected: [] };
		directory(true);
		if (lstatSync(config, { throwIfNoEntry: false }))
			throw Error("Existing configuration preserved");
		writeFileSync(config, json(c), { flag: "wx", mode: 0o600 });
		console.log(
			json({
				root: process.cwd(),
				git: info(),
				scripts: p.scripts,
				config: c,
				created: config,
				next: [
					"Add .unbreak/ to .gitignore",
					"unbreak protect add package.json",
					checks.length
						? "Review package scripts, then run unbreak snapshot --trust"
						: "unbreak snapshot (files only)",
					checks.length ? "unbreak check --trust" : "unbreak diff",
				],
			}),
		);
	});
cli
	.command("status")
	.description("Show configuration and working tree")
	.action(() => {
		const c = settings(),
			b = baseline();
		console.log(
			json({
				root: process.cwd(),
				config: c,
				baseline: b ? { id: b.id, time: b.time } : null,
				git: info(),
			}),
		);
	});
cli
	.command("protect [operation] [patterns...]")
	.description("add, remove or list protected paths")
	.action((op = "list", args: string[]) => {
		const c = settings();
		if (op !== "list") {
			if (!["add", "remove"].includes(op) || !args.length)
				throw Error("Use protect add|remove <patterns...> or protect list");
			const set = new Set(c.protected);
			for (const path of args.map(normalize)) {
				if (op === "add") set.add(path);
				else set.delete(path);
			}
			saveConfig({ ...c, protected: [...set] });
			c.protected = [...set];
		}
		console.log(c.protected.join("\n") || "No protected paths");
	});
const trust = "Run reviewed project scripts with your user permissions";
cli
	.command("mcp")
	.description("Serve local MCP tools over stdio")
	.option("--allow-verify", "Authorize verification and local report writes")
	.option("--root <directory>", "Authorized project root", ".")
	.option("--trust", trust)
	.option("--browser", "Authorize browser verification")
	.option("--interact", "Authorize reviewed interactions")
	.option("--allow-origin <origin>", "Authorize this exact remote origin")
	.action(async (o) => {
		const { realpathSync } = await import("node:fs");
		process.chdir(realpathSync(o.root));
		directory();
		settings();
		if (o.interact && !o.browser) throw Error("--interact requires --browser");
		const { serve } = await import("./mcp.js").catch(() => {
			throw Error(
				"MCP dependencies unavailable. Install optional dependencies.",
			);
		});
		await serve(o, {
			settings,
			baseline,
			files,
			compare,
			read,
			version: cli.version() ?? "",
			check: async (id, signal, guardTrust, profile, inventory) => {
				const reviewed = digest([
					settings(),
					lstatSync("package.json", { throwIfNoEntry: false })
						? read("package.json")
						: null,
				]);
				return comparison(
					{
						baseline: id,
						profile,
						trust: profile !== "quick" && o.trust,
						browser: !profile && o.browser,
						interact: !profile && o.interact,
						allowOrigin: profile ? undefined : o.allowOrigin,
					},
					{
						signal,
						guard: () => {
							signal.throwIfAborted();
							guardTrust();
							if (
								reviewed !==
								digest([
									settings(),
									lstatSync("package.json", { throwIfNoEntry: false })
										? read("package.json")
										: null,
								])
							)
								throw Error("Execution settings changed");
						},
						authorized: true,
						inventory,
					},
				);
			},
			save: (r) => finish(r, false, true),
		});
	});
function finish(r: Report, structured: boolean, quiet = false) {
	directory();
	r.verification ??= describe(r);
	if (!r.checksum && !r.groups) group(r);

	const tmp = `${dir}/${randomUUID()}.tmp`;
	writeFileSync(tmp, json(r), { flag: "wx", mode: 0o600 });
	renameSync(tmp, `${dir}/report.json`);
	if (quiet) return;
	display(r, structured);
	process.exitCode = r.exitCode;
}
function site(c: Config) {
	if (!c.browser) throw Error("Configure browser in .unbreak/config.json");
	return validateSite(c.browser);
}
function options(cmd: Command) {
	return cmd
		.option("--interact", "Execute configured read-only interactions")
		.option("--allow-origin <origin>", "Authorize this exact remote origin")
		.option("--json", "Structured output");
}
cli
	.command("browser")
	.description("Install optional browser support")
	.command("install")
	.description("Install optional Playwright and Chromium shell")
	.action(install);
cli
	.command("report")
	.description("Show last completed verification")
	.option("--json")
	.option("--html", "Write a standalone local HTML report")
	.option(
		"--compact",
		"Deduplicate PNGs and enable offline filters with --html",
	)
	.action((opts) => {
		if (opts.compact && !opts.html) throw Error("--compact requires --html");
		directory();
		const data = read(".unbreak/report.json");
		if (opts.html) {
			const file = `.unbreak/report-${randomUUID()}.html`;
			writeFileSync(file, html(data, opts.compact), {
				flag: "wx",
				mode: 0o600,
			});
			console.log(file);
		} else display(data, opts.json);
	});
cli
	.command("prompt")
	.description("Print a local repair request for the last completed check")
	.option("--json")
	.option("--group <id>")
	.option("--finding <id>")
	.action((o) => {
		directory();
		if (o.group && o.finding) throw Error("Choose one group or finding");
		const r: Report = read(`${dir}/report.json`);
		if (r?.command !== "check" || !r.context || !r.baseline)
			throw Error("Run unbreak check before generating a prompt");
		const { checksum, ...rest } = r;
		const ctx = r.context;
		if (
			checksum !== digest(rest) ||
			ctx.version !== cli.version() ||
			ctx.configuration !== digest(settings()) ||
			ctx.inventory !== digest(files()) ||
			ctx.baselineHash !== digest(baseline(r.baseline))
		)
			throw Error("Stale or incompatible comparison. Run unbreak check again.");
		if (r.visual) {
			const db = read(`${dir}/visual/index.json`);
			if (
				db.last?.visual?.run !== r.visual.run ||
				!db.history.some((b: { id: string }) => b.id === ctx.visualRevision) ||
				db.history.at(-1)?.parent === ctx.visualRevision
			)
				throw Error("Stale visual comparison. Run unbreak check again.");
		}
		const result = prompt(r, o.group ?? o.finding);
		console.log(o.json ? JSON.stringify(result) : result.prompt);
	});
const flows = cli
	.command("flows")
	.description("Manage reviewed link and form checks");
flows.command("list").action(() => {
	console.log(json(site(settings()).flows ?? []));
});
flows
	.command("add <name>")
	.requiredOption("--from <path>")
	.option("--link <name>")
	.option("--to <path>")
	.option("--invalid <label>")
	.action((name, o) => {
		const c = settings(),
			s = site(c);
		if (o.invalid && (o.link || o.to)) throw Error("Choose a single assertion");
		s.flows ??= [];
		s.flows.push(
			o.invalid
				? { name, from: o.from, invalid: o.invalid }
				: { name, from: o.from, link: o.link, to: o.to },
		);
		validateSite(s);
		saveConfig(c);
		console.log("Added", name);
	});
for (const [cmd, only] of [
	[cli.command("scan"), false],
	[flows.command("run"), true],
] as const) {
	options(
		cmd.description(
			only ? "Run configured flows" : "Inspect configured routes and APIs",
		),
	).action(async (o) => {
		const s = site(settings());
		if (only && !s.flows?.length && !s.interactions?.length)
			throw Error("No flows configured");
		const r = report(only ? "flows" : "scan");
		r.browser = await capture(s, o.allowOrigin, only, { interact: o.interact });
		assess(r);
		finish(r, o.json);
	});
}
const vcli = cli
	.command("visual")
	.description("Manage local screenshot baselines");
for (const command of ["capture", "check"]) {
	options(
		vcli
			.command(command)
			.description(
				command === "capture"
					? "Create a new named visual baseline"
					: "Compare screenshots with an existing baseline",
			),
	)
		.option("--name <name>", "Visual baseline name (default or snapshot name)")
		.option("--revision <id>", "Compare a revision from visual list")
		.action(async (o) => {
			const c = settings(),
				r = report(`visual ${command}`);
			const persist = await visual(
				r,
				site(c),
				c.visual,
				o,
				command === "capture",
			);
			r.verification = describe(r);
			group(r);
			persist();
			finish(r, o.json);
		});
}
vcli
	.command("diff")
	.option("--json")
	.action((o) => {
		directory();
		const r = load().last;
		if (!r?.visual?.base) throw Error("Run a visual comparison first");
		display(r, o.json);
	});
vcli
	.command("list")
	.option("--json")
	.action((o) => {
		directory();
		const rows = load().history.map((b) => ({
			name: b.name,
			id: b.id,
			time: b.time,
			parent: b.parent,
			shots: b.shots.length,
		}));
		if (o.json) console.log(json(rows));
		else console.table(rows);
	});
vcli
	.command("approve <keys...>")
	.requiredOption("--run <id>")
	.action((keys, o) => {
		directory();
		console.log("Approved revision", approve(keys, o.run));
	});
vcli
	.command("prune")
	.option("--confirm")
	.action((o) => {
		directory();
		console.log(json(prune(!!o.confirm)));
	});
function verification(name: string) {
	return options(cli.command(name))
		.option("--visual", "Include public screenshot routes")
		.option("--name <name>", "Visual baseline name (default or snapshot name)")
		.option("--revision <id>", "Compare a revision from visual list")
		.option("--trust", trust)
		.option("--browser", "Include configured browser checks");
}
verification("snapshot")
	.description("Save a local baseline")
	.action(async (o) => snapshot(settings(), o));
async function snapshot(
	c: Config,
	o: {
		trust?: boolean;
		browser?: boolean;
		visual?: boolean;
		allowOrigin?: string;
		interact?: boolean;
		json?: boolean;
	},
	initial = false,
) {
	const time = new Date(),
		id = `${time.getTime()}-${randomUUID()}`;
	if (o.browser || o.visual) authorize(site(c), o.allowOrigin);
	const r = report("snapshot", id);
	const data = {
		id,
		time: time.toISOString(),
		git: initial ? undefined : info(),
		files: files(),
		manager: c.manager,
		patterns: c.protected,
		...(await verify(c, !!o.trust)),
		browser:
			o.browser && !o.visual
				? await capture(site(c), o.allowOrigin, false, {
						interact: o.interact,
					})
				: undefined,
	};
	r.results = data.results;
	r.testSuites = data.testSuites;
	compareTests(r);
	r.browser = data.browser;
	const persist = o.visual
		? await visual(r, site(c), c.visual, o, true, o.browser)
		: undefined;
	data.browser = r.browser;
	for (const x of r.results)
		if (x.state !== "passed")
			add(
				r,
				"package.json",
				x.script,
				"exit 0",
				x.state,
				`exit ${x.code}`,
				x.state === "failed" ? "verified" : "unverified",
			);
	if (!r.results.length && !r.browser && !r.visual)
		add(
			r,
			"package.json",
			"scripts",
			"configured checks",
			"none",
			"file baseline only",
			"suspected",
		);
	assess(r);
	if (r.results.some((x) => !["passed", "failed"].includes(x.state)))
		r.exitCode = 2;
	r.verification = describe(r);
	directory();
	if (initial && r.exitCode) {
		console.error(
			"Setup incomplete. No baseline saved. Resolve the findings and retry.",
		);
		finish(r, false);
		return;
	}
	persist?.();
	const tmp = `${dir}/${randomUUID()}.tmp`;
	writeFileSync(
		tmp,
		json({ ...data, visual: r.exitCode ? undefined : r.visual?.name }),
		{ flag: "wx", mode: 0o600 },
	);
	try {
		const destination = `${dir}/${id}.json`;
		if (lstatSync(destination, { throwIfNoEntry: false }))
			throw Error("Baseline already exists");
		renameSync(tmp, destination);
	} finally {
		if (lstatSync(tmp, { throwIfNoEntry: false })) unlinkSync(tmp);
	}
	if (initial && !r.results.length && !r.browser && !r.visual) {
		finish(r, false, true);
		console.log(
			"File baseline saved.",
			id,
			"Scripts, browser and visual checks omitted.",
		);
	} else finish(r, !!o.json);
}
for (const cmd of ["connect", "disconnect"]) {
	const action = cli
		.command(`${cmd} [client]`)
		.description(
			cmd === "connect"
				? "Preview project-local MCP registration"
				: "Preview removal of a matching local registration",
		)
		.option("--dry-run", "Preview only, even with --yes")
		.option("--json", "Structured output")
		.option("--yes", "Confirm the previewed change");
	if (cmd === "connect")
		action
			.option("--list", "Inspect local client configurations")
			.option("--allow-verify", "Allow verification and report writes")
			.option("--trust", trust)
			.option("--browser", "Allow configured local browser verification");
	action.action(async (name, o) => {
		const { connect } = await import("./connect.js");
		connect(name, o, cmd === "disconnect", settings);
	});
}
cli
	.command("doctor")
	.description("Read-only readiness checks; no project scripts")
	.option("--json", "Structured diagnostics")
	.option("--probe", "Send HEAD to the first configured loopback route")
	.action((o) => diagnose(settings, baseline, o.probe, o.json));
cli
	.command("setup")
	.description("Guide local configuration and optional first capture")
	.option("--profile <mode>", "basic, standard or full")
	.option(
		"--non-interactive",
		"Accept suggested settings without prompting (default basic)",
	)
	.option(
		"--protect <paths...>",
		"Replace suggested protection for new settings",
	)
	.option("--origin <url>", "Local origin for full mode, default route /")
	.option("--visual", "Include public screenshots with full mode")
	.option("--snapshot", "Capture only when no baseline exists")
	.option("--trust", trust)
	.action(async (o: Setup) => {
		const state = lstatSync(dir, { throwIfNoEntry: false });
		if (state) directory();
		const existing =
			state && lstatSync(config, { throwIfNoEntry: false })
				? settings()
				: undefined;
		const stamp = manifestStamp();
		const {
			c,
			capture,
			flags,
			visual,
			full,
			trust: authorized,
		} = await guide(o, existing);
		if (stamp !== manifestStamp())
			throw Error("Manifest changed during setup. Review and retry.");
		directory(true);
		acquire([
			`${dir}/config.lock`,
			...(capture
				? [
						`${dir}/verification.lock`,
						...(visual ? [`${dir}/visual.lock`] : []),
					]
				: []),
		]);
		if (existing && digest(settings()) !== digest(existing))
			throw Error("Configuration changed. Retry setup.");
		const previous = baseline();
		if (capture && previous)
			throw Error(
				"Existing baseline preserved. Review unbreak status and use unbreak check.",
			);
		if (!existing) writeFileSync(config, json(c), { flag: "wx", mode: 0o600 });
		console.log(
			"Keep .unbreak/ private and Git-ignored. Review scripts before --trust.",
		);
		if (previous?.visual && !visual)
			console.log(
				"Visual baseline present. Include --visual for visual coverage.",
			);
		if (capture)
			await snapshot(c, { trust: authorized, browser: full, visual }, true);
		else
			console.log(
				previous
					? "Existing baseline preserved. Check coverage with unbreak doctor."
					: "No baseline captured.",
			);
		console.log(
			"Next: unbreak " +
				((capture && !process.exitCode) || previous
					? flags
						? "check"
						: "diff"
					: "snapshot") +
				flags,
		);
	});
function manifestStamp() {
	return lstatSync("package.json", { throwIfNoEntry: false })
		? digest(guardedJSON("package.json"))
		: "";
}
cli
	.command("diff")
	.description("Compare project files with a snapshot")
	.option("-b, --baseline <id>", "Snapshot ID from status, defaults to newest")
	.option("--json")
	.action((o) => {
		const c = settings(),
			b = baseline(o.baseline);
		if (!b)
			throw Error(
				"No baseline. Run unbreak snapshot first. Review configured scripts before using --trust.",
			);
		const changes = compare(b.files, files(), [...b.patterns, ...c.protected]);
		if (o.json) {
			console.log(json({ baseline: b.id, changes }));
			return;
		}
		console.log("Baseline", b.id, b.time);
		for (const d of changes)
			console.log(
				d.protected ? "PROTECTED" : " ",
				d.kind,
				JSON.stringify(d.path),
			);
		if (!changes.length) console.log("No file changes");
	});
profiles(verification("check"))
	.description("Compare files, scripts and optional browser checks")
	.option("-b, --baseline <id>", "Snapshot ID from status, defaults to newest")
	.action(async (o) => {
		const profile = select(o);
		const live = profile && process.stderr.isTTY && !o.json && !process.env.CI;
		const start = performance.now();
		const stage = (name: string) => {
			if (live)
				process.stderr.write(
					"\r\x1b[2K" +
						profile +
						" · " +
						name +
						" · " +
						((performance.now() - start) / 1000).toFixed(1) +
						"s",
				);
		};
		try {
			const result = await comparison({ ...o, profile }, undefined, stage);
			finish(result, o.json);
		} finally {
			if (live) process.stderr.write("\r\x1b[2K");
		}
	});

import { interval, monitor, type Session } from "./watch.js";

profiles(cli.command("watch"))
	.description("Monitor files against a fixed baseline until Ctrl+C")
	.option("-b, --baseline <id>", "Pin this baseline instead of the newest")
	.option("--debounce <ms>", "Quiet period", interval, 300)
	.option("--cooldown <ms>", "Minimum wait after verification", interval, 1000)
	.option("--trust", trust)
	.option("--browser", "Include configured browser checks")
	.option("--interact", "Authorize configured read-only interactions")
	.option("--allow-origin <origin>", "Authorize this exact remote origin")
	.action(async (o) => {
		const profile = select(o, true);
		settings();
		if (!o.browser && (o.interact || o.allowOrigin))
			throw Error("Use --browser for browser permissions");
		const b = baseline(o.baseline);
		if (!b) throw Error("No baseline. Run unbreak snapshot first.");
		const pinned = digest(b);
		const validate = () => {
			directory();
			if (digest(baseline(b.id)) !== pinned)
				throw Error("Pinned baseline changed");
		};
		await monitor(
			o,
			b.id,
			validate,
			(session) =>
				comparison(
					{
						...o,
						profile,
						baseline: b.id,
						trust: session.authorized && o.trust,
						browser: session.authorized && o.browser,
						interact: session.authorized && o.interact,
					},
					session,
				),
			(r) => finish(r, false, true),
		);
	});
async function comparison(
	o: {
		profile?: Profile;
		baseline?: string;
		browser?: boolean;
		visual?: boolean;
		trust?: boolean;
		interact?: boolean;
		allowOrigin?: string;
		name?: string;
		revision?: string;
	},
	session?: Session,
	stage?: (name: string) => void,
) {
	const start = performance.now();
	stage?.("Baseline");
	const c = settings(),
		profile = o.profile,
		quick = profile === "quick",
		full = profile === "full";
	const layers: Partial<Layers> = {};
	let b: Snapshot | undefined;
	try {
		b = baseline(o.baseline);
	} catch (e) {
		if (!profile) throw e;
	}
	if (!b && profile) {
		const missing = report("check");
		add(
			missing,
			config,
			"baseline",
			"usable snapshot",
			"missing or incompatible",
			"Review unbreak status and snapshot",
			"unverified",
		);
		missing.verification = describe(missing, profile, {
			inventory: "missing snapshot",
			protectedPaths: "missing snapshot",
			scripts: "missing snapshot",
			individualTests: "missing snapshot",
			browser: "missing snapshot",
			visual: "missing snapshot",
		});
		missing.elapsedMs = Math.round(performance.now() - start);
		return missing;
	}
	if (!b)
		throw Error(
			"No baseline. Run unbreak snapshot first. Review configured scripts before using --trust.",
		);
	if (!profile && (o.browser || o.visual)) authorize(site(c), o.allowOrigin);
	const r = report("check", b.id);
	if (session?.incremental) layers.inventory = "incremental scan";
	function gap(key: keyof Layers, why: Layers[keyof Layers]) {
		layers[key] = why;
		add(
			r,
			config,
			`${key} coverage`,
			"requested comparison",
			why,
			"Review profile, permissions and snapshot",
			"unverified",
		);
	}
	if (full) {
		if (!o.browser) gap("browser", "requires --browser");
		else if (!c.browser) gap("browser", "not configured");
		else if (!b.browser) gap("browser", "missing browser baseline");
		else if (c.browser.interactions?.length && !o.interact)
			gap("browser", "requires --interact");
		else
			try {
				authorize(site(c), o.allowOrigin);
			} catch {
				gap("browser", "requires authorized origin or valid routes");
			}
		if (!o.visual) gap("visual", "requires --visual");
		else if (!c.visual) gap("visual", "not configured");
		else if (!b.visual && !o.name) gap("visual", "missing visual baseline");
		else if (layers.browser) gap("visual", "unavailable or incompatible");
		o = { ...o, browser: !layers.browser, visual: !layers.visual };
	}
	stage?.("File inventory");
	const inventory =
		session?.inventory ??
		(profile && Object.keys(b.files).length >= 768
			? await (await import("./parallel.js")).parallelFiles()
			: files());
	r.context = {
		version: cli.version() ?? "",
		run: randomUUID(),
		inventory: digest(inventory),
		configuration: digest(c),
		baselineHash: digest(b),
		interaction: !!o.interact,
		remote: !!o.allowOrigin,
	};
	r.changes = compare(b.files, inventory, [...b.patterns, ...c.protected]);
	for (const d of r.changes)
		if (d.protected)
			add(
				r,
				d.path,
				"protected file",
				"unchanged",
				d.kind,
				"SHA-256 file inventory",
			);
	if (!quick && b.manager !== c.manager && b.results.length)
		add(
			r,
			config,
			"script runner",
			b.manager,
			c.manager,
			"Package manager changed",
			"unverified",
		);
	if (b.patterns.some((p) => !c.protected.includes(p)))
		add(
			r,
			config,
			"protection",
			"original rules",
			"removed",
			"configuration comparison",
			"unverified",
		);
	if (!quick)
		for (const old of b.results)
			if (!c.checks.includes(old.script))
				add(
					r,
					"package.json",
					old.script,
					"configured",
					"removed",
					"script list",
					"unverified",
				);
	if (profile && !quick) {
		if (!c.checks.length && !full) gap("scripts", "not configured");
		if (c.checks.length && !o.trust) {
			gap("scripts", "requires --trust");
			layers.individualTests = "scripts skipped";
		} else if (
			c.checks.some(
				(n) =>
					!b?.results.some(
						(x) => x.script === n && ["passed", "failed"].includes(x.state),
					),
			)
		)
			add(
				r,
				config,
				"script baseline",
				"comparable results",
				"absent or incomplete",
				"Review configured checks",
				"unverified",
			);
	}
	if (!quick && !layers.scripts) {
		stage?.("Script checks");
		if (session && !o.trust && c.checks.length) {
			layers.scripts = "requires --trust";
			layers.individualTests = "scripts skipped";
			add(
				r,
				config,
				"coverage",
				"reviewed scripts",
				"not run",
				"Execution disabled or paused",
				"unverified",
			);
		} else
			Object.assign(
				r,
				await verify(c, !!o.trust, session?.signal, session?.guard),
			);
		session?.guard();
		session?.signal.throwIfAborted();
		const handled = compareTests(r, b);
		for (const x of r.results) {
			if (x.state === "passed" || handled.has(x.script)) continue;
			const old =
				b.manager === c.manager
					? b.results.find((y) => y.script === x.script)
					: undefined;
			const label =
				x.state === "failed" && old?.state === "passed"
					? "verified"
					: x.state === "failed" && old?.state === "failed"
						? "pre-existing"
						: "unverified";
			add(
				r,
				"package.json",
				x.script,
				"exit 0",
				label === "verified"
					? `NEW FAILURE exit ${x.code}`
					: label === "pre-existing"
						? `pre-existing failure exit ${x.code}`
						: x.state,
				`baseline exit ${old?.code ?? "unknown"}`,
				label,
			);
		}
	}
	let persist: (() => void) | undefined;
	try {
		if (o.browser || o.visual)
			stage?.(o.visual ? "Browser and screenshots" : "Browser");
		persist = o.visual
			? await visual(
					r,
					site(c),
					c.visual,
					{ ...o, name: o.name ?? b.visual },
					false,
					!!o.browser,
				)
			: undefined;
	} catch (error) {
		if (!full) throw error;
		delete r.visual;
		gap("visual", "unavailable or incompatible");
		if (!r.browser && o.browser) {
			gap("browser", "unavailable or incompatible");
			o.browser = false;
		}
	}
	if (!profile && b.visual && !o.visual)
		add(
			r,
			config,
			"visual coverage",
			"visual comparison",
			"omitted",
			"--visual missing",
			"unverified",
		);
	if (o.browser) {
		try {
			r.browser ??= await capture(site(c), o.allowOrigin, false, {
				interact: o.interact,
				signal: session?.signal,
			});
			assess(r, b.browser);
		} catch (error) {
			if (!full) throw error;
			gap("browser", "unavailable or incompatible");
		}
	} else if (!profile && (b.browser || (!r.results.length && !o.visual)))
		add(
			r,
			config,
			"coverage",
			"verification checks",
			"not run",
			"no scripts or browser scope omitted",
			"unverified",
		);
	stage?.("Report");
	if (profile) r.elapsedMs = Math.round(performance.now() - start);
	r.verification = describe(r, profile, layers);
	if (r.visual) r.context.visualRevision = r.visual.base;
	group(r);
	r.checksum = digest(r);
	persist?.();
	return r;
}
const owner = randomUUID();
const locks: string[] = [];
cli.hook("preAction", (_, cmd) => {
	const editing =
		(cmd.name() === "protect" && ["add", "remove"].includes(cmd.args[0])) ||
		(cmd.parent === flows && cmd.name() === "add");
	const verification =
		["check", "watch", "snapshot", "scan"].includes(cmd.name()) ||
		(cmd.parent === flows && cmd.name() === "run");
	const paths = [
		...(editing ? [".unbreak/config.lock"] : []),
		...(verification ? [".unbreak/verification.lock"] : []),
		...((cmd.name() !== "setup" && cmd.opts().visual) || cmd.parent === vcli
			? [".unbreak/visual.lock"]
			: []),
	];
	acquire(paths);
});
function acquire(paths: string[]) {
	if (paths.length) directory();
	for (const path of paths) {
		try {
			writeFileSync(path, owner, { flag: "wx", mode: 0o600 });
			locks.push(path);
		} catch (e) {
			if ((e as NodeJS.ErrnoException).code === "EEXIST")
				throw Error(
					`Busy: ${path}. Wait for the other command. Only remove a stale lock after verifying no writer is running.`,
				);
			throw e;
		}
	}
}
cli
	.parseAsync()
	.finally(() => {
		for (const path of locks.reverse()) {
			if (
				lstatSync(path, { throwIfNoEntry: false })?.isFile() &&
				readFileSync(path, "utf8") === owner
			)
				unlinkSync(path);
		}
	})
	.catch((e: unknown) => {
		const message =
			e instanceof SyntaxError
				? "Invalid JSON in project metadata"
				: e instanceof Error
					? e.message
					: "Command failed";
		if (process.argv.includes("--json"))
			console.log(json({ error: message, exitCode: 2 }));
		else console.error("Unbreak:", message);
		process.exitCode = 2;
	});
