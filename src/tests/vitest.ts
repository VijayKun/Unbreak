import { isAbsolute, relative, resolve, sep } from "node:path";
import { realpathSync } from "node:fs";
import { type Adapter, type Case, digest, safeFile } from "./schema.js";
export class InvalidReport extends Error {}
function requireFact(ok: unknown, why = "invalid-report"): asserts ok {
	if (!ok) throw new InvalidReport(why);
}
function label(v: unknown): v is string {
	return typeof v === "string" && v.length > 0 && Buffer.byteLength(v) <= 1024;
}
function object(v: unknown): asserts v is Record<string, unknown> {
	requireFact(v && typeof v === "object" && !Array.isArray(v));
}
function localPath(raw: unknown) {
	requireFact(label(raw) && !raw.includes("\0"));
	const name = raw.replaceAll("\\", "/");
	requireFact(
		!name.startsWith("//") &&
			!name.split("/").includes("..") &&
			!/^[a-z]:[^/]/i.test(name),
	);
	// Vitest may expand the Windows 8.3 spelling of TEMP. Only resolve the
	// trusted project root on disk, never a path supplied by the reporter.
	const absolute = resolve(name);
	let path = relative(process.cwd(), absolute).split(sep).join("/");
	if (path.startsWith("../") || isAbsolute(path))
		path = relative(realpathSync.native("."), absolute).split(sep).join("/");
	requireFact(
		path &&
			path !== ".." &&
			!path.startsWith("../") &&
			!isAbsolute(path) &&
			!path.includes(":"),
		"invalid-project-path",
	);
	return process.platform === "win32" ? path.toLowerCase() : path;
}
export const vitest: Adapter = {
	format: "vitest-json",
	parse(input, scope, code, start) {
		object(input);
		requireFact(
			typeof input.startTime === "number" &&
				input.startTime >= start &&
				input.startTime <= Date.now(),
			"stale-report",
		);
		requireFact(
			Array.isArray(input.testResults) &&
				input.testResults.length > 0 &&
				input.testResults.length <= 50000,
		);
		const suites = [
			input.numPassedTestSuites,
			input.numFailedTestSuites,
			input.numPendingTestSuites,
		];
		requireFact(
			suites.every(
				(n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0,
			) &&
				input.numTotalTestSuites ===
					suites.reduce<number>((a, b) => a + Number(b), 0) &&
				Number(input.numTotalTestSuites) >= input.testResults.length,
		);
		const counts = { passed: 0, failed: 0, skipped: 0, todo: 0 };
		const ids = new Set<string>(),
			cases: Case[] = [];
		for (const result of input.testResults) {
			object(result);
			const path = localPath(result.name);
			const project = result.projectName ?? "";
			requireFact(project === "" || label(project));
			requireFact(
				Array.isArray(result.assertionResults) &&
					result.assertionResults.length > 0 &&
					!result.message,
				"collection-error",
			);
			let failed = false;
			for (const a of result.assertionResults) {
				object(a);
				requireFact(
					cases.length < 50000 &&
						Array.isArray(a.ancestorTitles) &&
						a.ancestorTitles.length <= 128 &&
						a.ancestorTitles.every(label) &&
						label(a.title) &&
						label(a.fullName),
				);
				requireFact(
					a.fullName === [...a.ancestorTitles, a.title].join(" "),
					"inconsistent-name",
				);
				const status = a.status;
				requireFact(
					status === "passed" ||
						status === "failed" ||
						status === "skipped" ||
						status === "todo",
					"unsupported-status",
				);
				requireFact(
					Array.isArray(a.failureMessages) &&
						a.failureMessages.every((m) => typeof m === "string") &&
						(status === "failed") === !!a.failureMessages.length,
				);
				const id = digest([
					1,
					"vitest-json",
					scope,
					project,
					path,
					a.ancestorTitles,
					a.title,
				]);
				requireFact(!ids.has(id), "ambiguous-identity");
				ids.add(id);
				counts[status]++;
				failed ||= status === "failed";
				const signature =
					status === "failed"
						? digest(
								a.failureMessages.map((m: string) =>
									m.split(/\r?\n\s+at\s/, 1)[0].trim(),
								),
							)
						: undefined;
				const unstable =
					Array.isArray(a.attempts) &&
					new Set(a.attempts.map((v) => v?.status)).size > 1;
				cases.push({
					id,
					file: safeFile(path) ? path : undefined,
					outcome: unstable ? "unstable" : status,
					signature,
				});
			}
			requireFact(
				result.status === (failed ? "failed" : "passed"),
				"inconsistent-suite",
			);
		}
		requireFact(
			input.numTotalTests === cases.length &&
				input.numPassedTests === counts.passed &&
				input.numFailedTests === counts.failed &&
				input.numPendingTests === counts.skipped &&
				input.numTodoTests === counts.todo,
			"incomplete-counts",
		);
		requireFact(
			(code === 0) === (counts.failed === 0) &&
				input.success === (code === 0) &&
				Number(input.numFailedTestSuites) > 0 === counts.failed > 0,
			"inconsistent-exit",
		);
		return cases.sort((a, b) => a.id.localeCompare(b.id));
	},
};
