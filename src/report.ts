import type { Capture, Probe } from "./browser.js";
import { type Group, group } from "./groups.js";
import { label, type Scope } from "./profiles.js";
import type { compare, Result } from "./project.js";
import type { Delta } from "./tests/compare.js";
import type { Suite } from "./tests/schema.js";
export type Finding = {
	id?: string;
	groupId?: string;
	caseId?: string;
	route: string;
	method: string;
	expected: string;
	actual: string;
	evidence: string;
	severity: "critical" | "warning" | "informational";
	classification:
		| "verified"
		| "suspected"
		| "pre-existing"
		| "unverified"
		| "resolved";
};
export type Report = {
	verification?: Scope;
	elapsedMs?: number;
	testSuites?: Suite[];
	testDeltas?: Delta[];
	coverage?: {
		previous: number;
		current: number;
		compared: number;
		resolved: number;
		incomplete: number;
	};
	groups?: Group[];
	summary?: Record<string, number>;
	context?: {
		version: string;
		run: string;
		inventory: string;
		configuration: string;
		baselineHash: string;
		visualRevision?: string;
		interaction: boolean;
		remote: boolean;
	};
	checksum?: string;
	time: string;
	command: string;
	baseline?: string;
	changes: ReturnType<typeof compare>;
	results: Result[];
	visual?: import("./visual.js").VisualResult;
	browser?: Capture;
	findings: Finding[];
	exitCode: number;
};
export function report(command: string, baseline?: string): Report {
	return {
		time: new Date().toISOString(),
		command,
		baseline,
		changes: [],
		results: [],
		findings: [],
		exitCode: 0,
	};
}
export function add(
	r: Report,
	route: string,
	method: string,
	expected: string,
	actual: string,
	evidence: string,
	classification: Finding["classification"] = "verified",
) {
	const severity =
		classification === "verified"
			? "critical"
			: classification === "pre-existing" || classification === "resolved"
				? "informational"
				: "warning";
	r.findings.push({
		route,
		method,
		expected,
		actual,
		evidence,
		severity,
		classification,
	});
	if (classification === "verified") r.exitCode = 1;
	if (classification === "unverified" && !r.exitCode) r.exitCode = 2;
}
export function assess(r: Report, old?: Capture) {
	const current = r.browser;
	if (!current) return;
	const comparing = r.command === "check";
	const comparable = old && old.scope === current.scope;
	if (comparing && !comparable)
		add(
			r,
			".unbreak/config.json",
			"browser scope",
			"matching baseline",
			"different or absent",
			"Browser comparison unavailable",
			"unverified",
		);
	for (const p of current.probes) {
		if (p.ok) continue;
		const prior = comparable
			? old.probes.find(
					(q: Probe) =>
						q.route === p.route &&
						q.method === p.method &&
						q.expected === p.expected,
				)
			: undefined;
		const observed =
			comparable &&
			old.pages.some((page) => page.path === p.route && page.loaded);
		const event = ["console", "exception", "network"].includes(p.method);
		const classification = p.unknown
			? "unverified"
			: prior && !prior.ok && !prior.unknown
				? "pre-existing"
				: comparing && !prior?.ok && !(event && observed)
					? "unverified"
					: p.suspected
						? "suspected"
						: "verified";
		add(
			r,
			p.route,
			p.method,
			p.expected,
			p.actual,
			prior
				? `baseline: ${prior.actual}`
				: event && observed
					? "absent in baseline"
					: "current observation",
			classification,
		);
	}
}
const clean = (s: string) => s.replace(/[\p{Cc}\p{Cf}]/gu, "?");
export function display(r: Report, structured: boolean) {
	if (structured) {
		console.log(JSON.stringify(r, null, 2));
		return;
	}
	console.log(r.command, r.time, r.baseline ?? "");
	console.log(label(r));
	const concise = r.elapsedMs !== undefined;
	if (concise) {
		const count = (kind: string) =>
			r.findings.filter((f) => f.classification === kind).length;
		console.log(
			`Comparison · ${r.elapsedMs} ms · ${r.changes.length} files changed · ${count("verified")} new verified · ${count("pre-existing")} pre-existing · ${count("unverified")} incomplete`,
		);
	}
	if (r.visual) {
		console.log("Visual", r.visual.name, "run", r.visual.run);
		if (concise)
			console.log(
				"Unchanged (0 pixels)",
				r.visual.items.filter((i) => i.changed === 0 && !i.review).length,
			);
		for (const i of r.visual.items)
			if (!concise || i.changed !== 0 || i.review)
				console.log(
					i.shot.key,
					i.shot.path,
					i.shot.view.name,
					i.shot.component,
					i.review ? "REVIEW" : i.before ? "within tolerance" : "captured",
					i.changed ?? "-",
					"pixels",
					i.percent?.toFixed(4) ?? "-",
					"%",
					i.diff ? `.unbreak/visual/${i.diff}.png` : "",
				);
	}
	for (const d of r.changes)
		console.log(
			d.protected ? "PROTECTED" : " ",
			d.kind,
			JSON.stringify(d.path),
		);
	for (const s of r.results) console.log(s.script, s.state, s.code ?? "-");
	for (const p of r.browser?.pages ?? [])
		console.log(
			p.path,
			"HTTP",
			p.status ?? "unavailable",
			p.elements.length,
			"controls",
		);
	if (r.browser) {
		const passed = r.browser.probes.filter((p) => p.ok).length;
		console.log(
			"Browser assertions passed",
			passed,
			"of",
			r.browser.probes.length,
		);
	}
	if (r.visual)
		console.log(
			"Images needing review",
			r.visual.items.filter((i) => i.review).length,
			"of",
			r.visual.items.length,
		);
	const groups = r.groups ?? group(r);
	if (r.coverage) console.log("Test coverage", JSON.stringify(r.coverage));
	if (groups.length)
		console.log(
			"Finding groups",
			groups.length,
			"observations",
			r.findings.length,
		);
	for (const g of groups)
		if (!concise || g.count > 1)
			console.log(
				"Group",
				g.id,
				g.classification,
				JSON.stringify(g.method),
				g.count,
			);
	for (const f of r.findings)
		if (!concise || f.classification !== "pre-existing")
			console.log(
				f.id,
				f.severity,
				f.classification,
				JSON.stringify(f.route),
				clean(f.method),
				"expected",
				clean(f.expected),
				"actual",
				clean(f.actual),
				"evidence",
				clean(f.evidence),
			);
	console.log(
		r.exitCode === 1
			? r.command === "check"
				? "Regression detected"
				: "Verification failed"
			: r.exitCode === 2
				? "Verification incomplete"
				: r.command === "check"
					? r.verification?.profile === "quick"
						? "No new protected-file failures (files only)"
						: "No new verified failures within reported scope"
					: "Verification complete",
	);
}
