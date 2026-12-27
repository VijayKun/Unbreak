import { add, type Report } from "../report.js";
import { type Suite, type Outcome, type Case, usable } from "./schema.js";
import type { Result } from "../project.js";

export type Delta = {
	script: string;
	id: string;
	file?: string;
	before: Outcome | "absent";
	after: Outcome | "absent";
	kind: ReturnType<typeof transition>;
};
function transition(a?: Case, b?: Case) {
	if (a?.outcome === "unstable" || b?.outcome === "unstable") return "unstable";
	if (b?.outcome === "failed") {
		if (a?.outcome === "passed") return "regression";
		if (a?.outcome === "failed")
			return a.signature === b.signature ? "existing" : "changed-failure";
		return "new-failure";
	}
	if (b?.outcome === "passed")
		return a?.outcome === "failed"
			? "resolved"
			: a?.outcome === "passed"
				? "unchanged"
				: "added";
	if (a?.outcome === "passed" || a?.outcome === "failed")
		return "coverage-lost";
	return "unchanged";
}
export function deltas(old: Suite, current: Suite): Delta[] {
	const before = new Map(old.cases.map((t) => [t.id, t]));
	const after = new Map(current.cases.map((t) => [t.id, t]));
	return [...new Set([...before.keys(), ...after.keys()])].sort().map((id) => {
		const a = before.get(id),
			b = after.get(id);
		return {
			script: current.script,
			id,
			file: b?.file ?? a?.file,
			before: a?.outcome ?? "absent",
			after: b?.outcome ?? "absent",
			kind: transition(a, b),
		};
	});
}
export function compareTests(
	r: Report,
	base?: { testSuites?: Suite[]; results: Result[]; manager: string },
) {
	const prior = base?.testSuites ?? [],
		current = r.testSuites ?? [];
	const handled = new Set<string>();
	if (
		!Array.isArray(prior) ||
		prior.some((s) => !s || typeof s.script !== "string") ||
		new Set(prior.map((s) => s.script)).size !== prior.length
	) {
		add(
			r,
			"package.json",
			"test evidence",
			"complete comparable cases",
			"incompatible or incomplete baseline",
			"Capture a new baseline",
			"unverified",
		);
		return handled;
	}
	if (!prior.length && !current.length) return handled;
	r.testDeltas = [];
	r.coverage = {
		previous: 0,
		current: 0,
		compared: 0,
		resolved: 0,
		incomplete: 0,
	};
	for (const script of [
		...new Set([...prior, ...current].map((s) => s.script)),
	].sort()) {
		const old = prior.find((s) => s.script === script),
			now = current.find((s) => s.script === script);
		const baselineResult = base?.results.find((x) => x.script === script);
		const result = r.results.find((x) => x.script === script);
		if (now?.complete) r.coverage.current += now.cases.length;
		if (old && usable(old)) r.coverage.previous += old.cases.length;
		if (
			!now ||
			!usable(now) ||
			(base &&
				(!old ||
					!usable(old) ||
					old.manager !== now.manager ||
					base.manager !== now.manager ||
					old.scope !== now.scope ||
					!baselineResult ||
					!["passed", "failed"].includes(baselineResult.state) ||
					(baselineResult.state === "failed") !==
						old.cases.some((t) => t.outcome === "failed" || t.signature)))
		) {
			r.coverage.incomplete++;
			add(
				r,
				"package.json",
				"test evidence",
				"complete comparable cases",
				now?.reason ??
					(!now
						? "adapter removed"
						: !old
							? "baseline lacks structured evidence"
							: "incompatible or incomplete baseline"),
				`${script} • configure the reporter and capture a new baseline`,
				"unverified",
			);
			continue;
		}
		if (!base || !old) continue;
		const changes = deltas(old, now);
		let regression = false;
		for (const d of changes) {
			r.testDeltas.push(d);
			if (d.before !== "absent" && d.after !== "absent") r.coverage.compared++;
			if (d.kind === "resolved") r.coverage.resolved++;
			if (d.kind === "unchanged" || d.kind === "added") continue;
			const cls =
				d.kind === "regression"
					? "verified"
					: d.kind === "existing"
						? "pre-existing"
						: d.kind === "changed-failure"
							? "suspected"
							: d.kind === "resolved"
								? "resolved"
								: "unverified";
			if (cls === "verified") regression = true;
			if (cls === "unverified") r.coverage.incomplete++;
			add(
				r,
				d.file ?? "package.json",
				`test ${d.kind}`,
				d.before,
				d.after,
				script +
					" • case " +
					d.id +
					" • exits " +
					baselineResult?.code +
					" → " +
					result?.code,
				cls,
			);
			const f = r.findings.at(-1);
			if (f) f.caseId = d.id;
		}
		if (
			result?.state === "failed" &&
			(regression || baselineResult?.state === "failed")
		)
			handled.add(script);
	}
	return handled;
}
