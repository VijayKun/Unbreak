import type { Finding, Report } from "./report.js";
import { digest } from "./tests/schema.js";
export type Group = {
	id: string;
	method: string;
	classification: Finding["classification"];
	severity: Finding["severity"];
	members: string[];
	count: number;
};
export function group(r: Report) {
	const groups = new Map<string, Group>();
	const counts = {
		verified: 0,
		unverified: 0,
		suspected: 0,
		"pre-existing": 0,
		resolved: 0,
	};
	for (const f of r.findings) {
		const visual = f.method.match(/^visual [\w-]+ ([\w-]+)$/);
		const method = visual ? `visual ${visual[1]}` : f.method;
		const key = [
			f.classification,
			f.severity,
			f.route,
			method,
			f.caseId ?? null,
			visual ? null : f.expected,
			visual ? null : f.actual,
			visual || f.caseId ? null : f.evidence,
		];
		const id = digest(key).slice(0, 24);
		const g = groups.get(id) ?? {
			id,
			method,
			classification: f.classification,
			severity: f.severity,
			members: [],
			count: 0,
		};
		f.id = digest([id, f.method, f.actual, f.evidence]).slice(0, 24);
		f.groupId = id;
		g.members.push(f.id);
		g.count++;
		groups.set(id, g);
		counts[f.classification]++;
	}
	r.groups = [...groups.values()].sort((a, b) => a.id.localeCompare(b.id));
	for (const g of r.groups) g.members.sort();
	r.summary = { ...counts, groups: groups.size, findings: r.findings.length };
	return r.groups;
}
