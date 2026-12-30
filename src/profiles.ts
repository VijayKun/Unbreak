import type { Command } from "commander";
import type { Report } from "./report.js";

export type Profile = "quick" | "standard" | "full";
export type Selection = {
	quick?: boolean;
	standard?: boolean;
	full?: boolean;
	browser?: boolean;
	visual?: boolean;
	allowOrigin?: string;
	interact?: boolean;
	trust?: boolean;
	name?: string;
	revision?: string;
};
export function profiles(cmd: Command) {
	return cmd
		.option("--quick", "Files and protection only")
		.option("--standard", "Files and configured scripts (requires --trust)")
		.option(
			"--full",
			"Standard plus browser and visual comparisons (requires --browser --visual)",
		);
}
export function select(o: Selection, watch = false): Profile | undefined {
	if ([o.quick, o.standard, o.full].filter(Boolean).length > 1)
		throw Error("Choose one verification profile");
	if (o.full && watch)
		throw Error(
			"Full needs a foreground check with --browser --visual. Watch supports --quick or --standard.",
		);
	if (
		(o.quick || o.standard) &&
		(o.browser ||
			o.visual ||
			o.allowOrigin ||
			o.interact ||
			o.name ||
			o.revision ||
			(o.quick && o.trust))
	)
		throw Error("Profile conflicts with execution or visual options");
	return o.quick
		? "quick"
		: o.standard
			? "standard"
			: o.full
				? "full"
				: undefined;
}

const reasons = [
	"executed",
	"compared",
	"captured",
	"not configured",
	"not requested",
	"outside profile",
	"requires --trust",
	"requires --browser",
	"requires --visual",
	"requires --interact",
	"requires authorized origin or valid routes",
	"missing snapshot",
	"missing browser baseline",
	"missing visual baseline",
	"unavailable or incompatible",
	"incomplete",
	"scripts skipped",
	"no structured reporter",
	"full hash",
	"incremental scan",
	"not applicable",
] as const;
type State = (typeof reasons)[number];
export type Layers = Record<
	| "inventory"
	| "protectedPaths"
	| "scripts"
	| "individualTests"
	| "browser"
	| "visual",
	State
>;
export type Scope = {
	profile: Profile | "legacy";
	layers: Layers;
	incomplete: boolean;
	visualReviews: number;
	browserChecks: ReturnType<typeof browserChecks>;
};
function browserChecks(r: Report) {
	const probes = r.browser?.probes ?? [];
	return {
		routes: r.browser?.pages.length ?? 0,
		apis: probes.filter((p) => p.method === "API GET").length,
		navigation: probes.filter((p) => p.method.startsWith("navigation ")).length,
		interactions: probes.filter((p) => p.method.startsWith("interaction "))
			.length,
	};
}
export function describe(
	r: Report,
	profile?: Profile,
	overrides: Partial<Layers> = {},
): Scope {
	const checking = r.command === "check";
	const snapshot = r.command === "snapshot";
	const narrow = profile === "quick" || profile === "standard";
	return {
		profile: profile ?? "legacy",
		browserChecks: browserChecks(r),
		layers: {
			inventory: checking || snapshot ? "full hash" : "not applicable",
			protectedPaths: checking
				? "compared"
				: snapshot
					? "captured"
					: "not applicable",
			scripts:
				profile === "quick"
					? "outside profile"
					: r.results.length
						? r.results.some((x) => !["passed", "failed"].includes(x.state))
							? "incomplete"
							: "executed"
						: "not configured",
			individualTests:
				profile === "quick"
					? "outside profile"
					: r.testSuites?.length
						? r.coverage?.incomplete
							? "incomplete"
							: checking
								? "compared"
								: "captured"
						: "no structured reporter",
			browser: narrow
				? "outside profile"
				: r.browser
					? checking
						? r.findings.some((f) => f.method === "browser scope")
							? "unavailable or incompatible"
							: "compared"
						: "executed"
					: "not requested",
			visual: narrow
				? "outside profile"
				: r.visual
					? r.findings.some(
							(f) =>
								f.method.startsWith("visual ") &&
								f.classification === "unverified",
						)
						? "incomplete"
						: r.visual.base
							? "compared"
							: "captured"
					: "not requested",
			...overrides,
		},
		incomplete:
			r.exitCode === 2 ||
			r.findings.some((f) => f.classification === "unverified"),
		visualReviews: r.visual?.items.filter((i) => i.review).length ?? 0,
	};
}
// Never relay arbitrary project-supplied scope strings to an MCP client or prompt.
export function scope(r: Report): Scope {
	const v = r.verification;
	if (!v) return describe(r);
	if (
		!["quick", "standard", "full", "legacy"].includes(v.profile) ||
		typeof v.incomplete !== "boolean" ||
		!Number.isSafeInteger(v.visualReviews)
	)
		throw Error("Invalid report scope");
	const layers = describe(r).layers;
	for (const key of Object.keys(layers) as (keyof Layers)[]) {
		if (!reasons.includes(v.layers[key])) throw Error("Invalid coverage state");
		layers[key] = v.layers[key];
	}
	return {
		profile: v.profile,
		layers,
		browserChecks: browserChecks(r),
		incomplete: v.incomplete,
		visualReviews: v.visualReviews,
	};
}
export function label(r: Report) {
	const s = scope(r);
	return [
		s.profile === "quick" ? "quick (files only)" : s.profile,
		...Object.entries(s.layers).map(([k, v]) => `${k} ${v}`),
		r.browser
			? Object.entries(s.browserChecks)
					.map(([k, v]) => `${k} ${v}`)
					.join(", ")
			: "",
		s.incomplete ? "incomplete" : "",
		`${s.visualReviews} visual reviews`,
	]
		.filter(Boolean)
		.join(" | ");
}
