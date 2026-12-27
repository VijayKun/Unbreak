import { createHash } from "node:crypto";
export const digest = (v: unknown) =>
	createHash("sha256").update(JSON.stringify(v)).digest("hex");
export type Binding = { format: "vitest-json"; scope: string };
export type Outcome = "passed" | "failed" | "skipped" | "todo" | "unstable";
export type Case = {
	id: string;
	file?: string;
	outcome: Outcome;
	signature?: string;
};
export type Suite = Binding & {
	schema: 1;
	identityVersion: 1;
	script: string;
	manager: string;
	cases: Case[];
	complete: boolean;
	reason?: string;
};
export interface Adapter {
	format: Binding["format"];
	parse(input: unknown, scope: string, code: number, start: number): Case[];
}
export const hashPattern = /^[a-f0-9]{64}$/;
export function validateBindings(
	bindings: Record<string, Binding> | undefined,
	checks: string[],
) {
	if (bindings === undefined) return;
	if (!bindings || typeof bindings !== "object" || Array.isArray(bindings))
		throw Error("Invalid testReports");
	const seen = new Set<string>();
	for (const [key, b] of Object.entries(bindings)) {
		if (
			!checks.includes(key) ||
			!b ||
			Object.keys(b).length !== 2 ||
			b.format !== "vitest-json" ||
			typeof b.scope !== "string" ||
			!/^[a-zA-Z0-9][\w-]{0,63}$/.test(b.scope) ||
			seen.has(b.scope)
		)
			throw Error(
				"Expected a unique testReports scope and vitest-json format for a configured script",
			);
		seen.add(b.scope);
	}
	return bindings;
}
export function safeFile(p: unknown): p is string {
	return (
		typeof p === "string" &&
		p.length <= 180 &&
		/^(?:[a-z0-9_][a-z0-9_.-]*\/)*[a-z0-9_][a-z0-9_.-]*\.(?:[cm]?[jt]sx?|css|html|vue|svelte|py|rs|go|java|rb|json|md)$/i.test(
			p,
		) &&
		!/(?:secret|credential|password|token|private|authorization|passwd|ignore|instruct|system|prompt|command|execute|upload|override|delete|apikey|api[_-]key|users\/|home\/|[a-z0-9]{32})/i.test(
			p,
		)
	);
}
export function usable(s: Suite) {
	if (
		s?.schema !== 1 ||
		s.identityVersion !== 1 ||
		s.format !== "vitest-json" ||
		s.complete !== true ||
		!Array.isArray(s.cases) ||
		!s.cases.length ||
		s.cases.length > 50000
	)
		return false;
	const ids = new Set<string>();
	for (const t of s.cases) {
		if (
			!t ||
			typeof t.id !== "string" ||
			!hashPattern.test(t.id) ||
			ids.has(t.id) ||
			!["passed", "failed", "skipped", "todo", "unstable"].includes(
				t.outcome,
			) ||
			(t.file !== undefined && !safeFile(t.file)) ||
			(t.outcome === "failed" &&
				(!t.signature || !hashPattern.test(t.signature)))
		)
			return false;
		ids.add(t.id);
	}
	return true;
}
