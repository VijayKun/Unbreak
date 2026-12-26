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
import { html } from "./html.js";
import {
	type Config,
	compare,
	files,
	info,
	manifest,
	normalize,
	type Result,
	run,
	validate,
} from "./project.js";
import { approve, load, prune } from "./store.js";
import { visual } from "./visual.js";

const cli = new Command()
	.name("unbreak")
	.description("Build more. Break less.")
	.version("0.3.0")
	.addHelpText(
		"after",
		"\nStart in the project root with unbreak init. Review scripts before --trust.\nFor optional Chromium checks run unbreak browser install. Use <command> --help for options.",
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
	return JSON.parse(readFileSync(path, "utf8"));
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
async function verify(c: Config, trust: boolean) {
	if (c.checks.length && !trust)
		throw Error("Review package scripts and pass --trust to execute them");
	const results: Result[] = [];
	for (const script of c.checks) results.push(await run(c, script));
	return results;
}
const trust = "Run reviewed project scripts with your user permissions";
function finish(r: Report, structured: boolean) {
	directory();
	const tmp = `${dir}/${randomUUID()}.tmp`;
	writeFileSync(tmp, json(r), { flag: "wx", mode: 0o600 });
	renameSync(tmp, `${dir}/report.json`);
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
	.action((opts) => {
		directory();
		const data = read(".unbreak/report.json");
		if (opts.html) {
			const file = `.unbreak/report-${randomUUID()}.html`;
			writeFileSync(file, html(data), { flag: "wx", mode: 0o600 });
			console.log(file);
		} else display(data, opts.json);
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
	.action(async (o) => {
		const c = settings(),
			time = new Date(),
			id = `${time.getTime()}-${randomUUID()}`;
		if (o.browser || o.visual) authorize(site(c), o.allowOrigin);
		const r = report("snapshot", id);
		const data = {
			id,
			time: time.toISOString(),
			git: info(),
			files: files(),
			manager: c.manager,
			patterns: c.protected,
			results: await verify(c, o.trust),
			browser:
				o.browser && !o.visual
					? await capture(site(c), o.allowOrigin, false, {
							interact: o.interact,
						})
					: undefined,
		};
		r.results = data.results;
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
		directory();
		persist?.();
		writeFileSync(
			`${dir}/${id}.json`,
			json({ ...data, visual: r.exitCode ? undefined : r.visual?.name }),
			{ flag: "wx", mode: 0o600 },
		);
		finish(r, o.json);
	});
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
verification("check")
	.description("Compare files, scripts and optional browser checks")
	.option("-b, --baseline <id>", "Snapshot ID from status, defaults to newest")
	.action(async (o) => {
		const c = settings(),
			b = baseline(o.baseline);
		if (!b)
			throw Error(
				"No baseline. Run unbreak snapshot first. Review configured scripts before using --trust.",
			);
		if (o.browser || o.visual) authorize(site(c), o.allowOrigin);
		const r = report("check", b.id);
		r.changes = compare(b.files, files(), [...b.patterns, ...c.protected]);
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
		if (b.manager !== c.manager && b.results.length)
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
		r.results = await verify(c, o.trust);
		for (const x of r.results) {
			if (x.state === "passed") continue;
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
		const persist = o.visual
			? await visual(
					r,
					site(c),
					c.visual,
					{ ...o, name: o.name ?? b.visual },
					false,
					o.browser,
				)
			: undefined;
		if (b.visual && !o.visual)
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
			r.browser ??= await capture(site(c), o.allowOrigin, false, {
				interact: o.interact,
			});
			assess(r, b.browser);
		} else if (b.browser || (!r.results.length && !o.visual))
			add(
				r,
				config,
				"coverage",
				"verification checks",
				"not run",
				"no scripts or browser scope omitted",
				"unverified",
			);
		persist?.();
		finish(r, o.json);
	});
let lock = ".unbreak/visual.lock";
const owner = randomUUID();
let locked = false;
cli.hook("preAction", (_, cmd) => {
	const editing =
		(cmd.name() === "protect" && ["add", "remove"].includes(cmd.args[0])) ||
		(cmd.parent === flows && cmd.name() === "add");
	if (editing) lock = ".unbreak/config.lock";
	if (editing || cmd.opts().visual || cmd.parent === vcli) {
		directory();
		try {
			writeFileSync(lock, owner, { flag: "wx", mode: 0o600 });
		} catch (e) {
			if ((e as NodeJS.ErrnoException).code === "EEXIST")
				throw Error(
					`Busy: ${lock}. Wait for the other command. Only remove a stale lock after verifying no writer is running.`,
				);
			throw e;
		}
		locked = true;
	}
});
cli
	.parseAsync()
	.finally(() => {
		if (locked) {
			directory();
			if (
				lstatSync(lock, { throwIfNoEntry: false })?.isFile() &&
				readFileSync(lock, "utf8") === owner
			)
				unlinkSync(lock);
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
