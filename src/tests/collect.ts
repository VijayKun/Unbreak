import {
	closeSync,
	constants,
	fstatSync,
	lstatSync,
	mkdtempSync,
	openSync,
	readSync,
	realpathSync,
	rmdirSync,
	unlinkSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { type Config, run, type Result } from "../project.js";
import type { Adapter, Suite, Binding } from "./schema.js";
import { InvalidReport, vitest } from "./vitest.js";

const adapters: Record<Binding["format"], Adapter> = { "vitest-json": vitest };
export function guardedJSON(file: string, max = 16 * 1024 * 1024) {
	const target = lstatSync(file);
	if (!target.isFile() || target.nlink !== 1)
		throw new InvalidReport("unsafe-file");
	if (target.size > max) throw new InvalidReport("oversized");
	const fd = openSync(
		file,
		constants.O_RDONLY |
			(constants.O_NOFOLLOW ?? 0) |
			(constants.O_NONBLOCK ?? 0),
	);
	try {
		const same = (s: typeof target) =>
			s.isFile() &&
			s.nlink === 1 &&
			s.ino === target.ino &&
			s.dev === target.dev &&
			s.size === target.size &&
			s.mtimeMs === target.mtimeMs;
		if (!same(fstatSync(fd))) throw new InvalidReport("unsafe-file");
		const buf = Buffer.alloc(target.size);
		let n = 0;
		while (n < buf.length) {
			const count = readSync(fd, buf, n, buf.length - n, null);
			if (!count) throw new InvalidReport("truncated");
			n += count;
		}
		if (!same(fstatSync(fd)) || !same(lstatSync(file)))
			throw new InvalidReport("changed-file");
		return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buf));
	} finally {
		closeSync(fd);
	}
}
async function collect(
	c: Config,
	script: string,
	b: Binding,
	signal?: AbortSignal,
) {
	const root = resolve(".unbreak");
	if (!lstatSync(root).isDirectory()) throw Error("Unsafe evidence directory");
	const dir = mkdtempSync(join(root, "run-")),
		file = join(dir, "results.json");
	const real = realpathSync(dir),
		stat = lstatSync(dir);
	function owned() {
		const current = lstatSync(dir, { throwIfNoEntry: false });
		return (
			lstatSync(root).isDirectory() &&
			current?.isDirectory() &&
			current.ino === stat.ino &&
			current.dev === stat.dev &&
			realpathSync(dir) === real
		);
	}
	const suite: Suite = {
		...b,
		script,
		manager: c.manager,
		schema: 1,
		identityVersion: 1,
		cases: [],
		complete: false,
	};
	try {
		const start = Date.now();
		const result = await run(c, script, file, signal);
		if (result.state !== "failed" && result.state !== "passed")
			suite.reason = result.state;
		else
			try {
				if (!owned()) throw new InvalidReport("unsafe-directory");
				if (!lstatSync(file, { throwIfNoEntry: false }))
					throw new InvalidReport("missing-report");
				suite.cases = adapters[b.format].parse(
					guardedJSON(file),
					b.scope,
					result.code ?? -1,
					start,
				);
				suite.complete = true;
			} catch (e) {
				suite.reason =
					e instanceof InvalidReport ? e.message : "invalid-report";
			}
		return { result, suite };
	} finally {
		try {
			if (owned()) {
				if (lstatSync(file, { throwIfNoEntry: false })) unlinkSync(file);
				rmdirSync(dir);
			} else
				console.error(
					"Evidence directory changed. Inspect local temporary data.",
				);
		} catch {
			console.error(
				"Temporary evidence cleanup incomplete. Inspect .unbreak/run-* locally.",
			);
		}
	}
}
export async function verify(
	c: Config,
	trust: boolean,
	signal?: AbortSignal,
	guard?: () => void,
) {
	if (c.checks.length && !trust)
		throw Error("Review package scripts and pass --trust to execute them");
	const results: Result[] = [],
		testSuites: Suite[] = [];
	for (const script of c.checks) {
		guard?.();
		signal?.throwIfAborted();
		if (c.testReports && Object.hasOwn(c.testReports, script)) {
			const { result, suite } = await collect(
				c,
				script,
				c.testReports[script],
				signal,
			);
			results.push(result);
			testSuites.push(suite);
		} else results.push(await run(c, script, undefined, signal));
	}
	return { results, testSuites };
}
