import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import {
	lstatSync,
	realpathSync,
	writeFileSync,
	readFileSync,
	unlinkSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { digest, safeFile } from "./tests/schema.js";
import { prompt } from "./prompt.js";
import type { Report } from "./report.js";
import type { Config, compare } from "./project.js";

type Base = {
	id: string;
	time: string;
	files: Record<string, string>;
	patterns: string[];
	results: unknown[];
};
type API = {
	settings: () => Config;
	baseline: (id?: string) => Base | undefined;
	files: () => Record<string, string>;
	compare: typeof compare;
	read: (path: string) => unknown;
	version: string;
	check: (
		id: string | undefined,
		signal: AbortSignal,
		guard: () => void,
	) => Promise<Report>;
	save: (r: Report) => void;
};
type Options = {
	allowVerify?: boolean;
	trust?: boolean;
	browser?: boolean;
	interact?: boolean;
	allowOrigin?: string;
};
const id = z
	.string()
	.regex(/^\d{13}-[a-f0-9-]{36}$/)
	.optional();
const selection = z.object({ baseline: id }).strict();
const empty = z.object({}).strict();
const selector = z
	.object({
		selector: z
			.string()
			.regex(/^[a-f0-9]{24}$/)
			.optional(),
	})
	.strict();
export async function serve(options: Options, api: API) {
	const root = realpathSync(".");
	let busy = false;
	let revoked = false;
	const sensitive =
		/^(?:package\.json|.*lock.*|.*\.config\.[\w.]+|tsconfig.*\.json|\.env.*|\.npmrc|\.yarnrc.*|\.pnpmfile.*|\.pnp.*|\.gitignore|\.nvmrc|\.node-version)$/i;
	const fingerprint = () => {
		const files = api.files();
		const manifest = lstatSync("package.json", { throwIfNoEntry: false })
			? (api.read("package.json") as { scripts?: Record<string, unknown> })
			: {};
		const entrypoints = new Set<string>();
		for (const command of Object.values(manifest.scripts ?? {})) {
			if (typeof command !== "string") continue;
			for (const token of command.replaceAll("\\", "/").split(/[\s"';&|]+/)) {
				const path = token.replace(/^\.\//, "");
				if (
					/^(?:[\w.-]+\/)*[\w.-]+\.(?:[cm]?[jt]sx?|py|sh|ps1|cmd|bat)$/i.test(
						path,
					) &&
					!path.split("/").includes("..")
				)
					entrypoints.add(path);
			}
		}
		const entries = Object.entries(files).filter(
			([path]) =>
				sensitive.test(path.split("/").at(-1) ?? "") || entrypoints.has(path),
		);
		const entryMetadata = [...entrypoints].sort().map((path) => {
			let parent = "";
			const segments = path.split("/");
			for (const segment of segments.slice(0, -1)) {
				parent += parent ? `/${segment}` : segment;
				const part = lstatSync(parent, { throwIfNoEntry: false });
				if (!part?.isDirectory()) throw Error("Unsafe script entrypoint");
			}
			const s = lstatSync(path, { bigint: true, throwIfNoEntry: false });
			if (s && !s.isFile()) throw Error("Unsafe script entrypoint");
			return [
				path,
				s
					? [
							String(s.dev),
							String(s.ino),
							String(s.size),
							String(s.mtimeNs),
							String(s.ctimeNs),
						]
					: null,
			];
		});
		const rootEntries = readdirSync(".")
			.filter((name) => sensitive.test(name))
			.sort()
			.map((name) => {
				const s = lstatSync(name, { bigint: true });
				return [
					name,
					s.dev.toString(),
					s.ino.toString(),
					s.size.toString(),
					s.mtimeNs.toString(),
					s.ctimeNs.toString(),
				];
			});
		const git = lstatSync(".git", { throwIfNoEntry: false });
		const gitConfig = git?.isDirectory()
			? lstatSync(".git/config", { bigint: true, throwIfNoEntry: false })
			: lstatSync(".git", { bigint: true, throwIfNoEntry: false });
		return digest([
			api.settings(),
			entries,
			entryMetadata,
			rootEntries,
			gitConfig
				? [
						String(gitConfig.dev),
						String(gitConfig.ino),
						String(gitConfig.size),
						String(gitConfig.mtimeNs),
						String(gitConfig.ctimeNs),
					]
				: null,
		]);
	};
	const authorized = options.trust || options.browser || options.interact;
	const reviewed = authorized ? fingerprint() : "";
	const guardTrust = () => {
		if (!authorized) return;
		try {
			if (!revoked && fingerprint() === reviewed) return;
		} catch {
			// Inaccessible or malformed trust inputs also revoke authorization.
		}
		revoked = true;
		throw Error("Authorization revoked. Restart after review.");
	};
	const alive = new Set<AbortController>();
	const safe = () => {
		if (
			realpathSync(".") !== root ||
			!lstatSync(".unbreak").isDirectory() ||
			realpathSync(".unbreak") !==
				`${root + (process.platform === "win32" ? "\\" : "/")}.unbreak`
		)
			throw Error("Workspace unavailable");
	};
	const current = () => {
		safe();
		const r = api.read(".unbreak/report.json") as Report;
		if (r.command !== "check" || !r.context || !r.baseline)
			throw Error("No completed comparison");
		const { checksum, ...rest } = r;
		if (
			checksum !== digest(rest) ||
			r.context.version !== api.version ||
			r.context.configuration !== digest(api.settings()) ||
			r.context.inventory !== digest(api.files()) ||
			r.context.baselineHash !== digest(api.baseline(r.baseline))
		)
			throw Error("Stale comparison");
		if (r.visual) {
			if (!lstatSync(".unbreak/visual").isDirectory())
				throw Error("Unsafe visual directory");
			const db = api.read(".unbreak/visual/index.json") as {
				last?: { visual?: { run?: string } };
				history: { id: string; parent?: string }[];
			};
			if (
				db.last?.visual?.run !== r.visual.run ||
				!db.history.some(
					(b: { id: string }) => b.id === r.context?.visualRevision,
				) ||
				db.history.at(-1)?.parent === r.context.visualRevision
			)
				throw Error("Stale comparison");
		}
		return r;
	};
	const bounded = (value: unknown) => {
		const text = JSON.stringify(value);
		if (Buffer.byteLength(text) > 60000) throw Error("Result exceeds limit");
		return {
			content: [{ type: "text" as const, text }],
			structuredContent: value as Record<string, unknown>,
		};
	};
	const fail = () => ({
		isError: true,
		content: [
			{
				type: "text" as const,
				text: "Operation unavailable, incomplete, stale or unauthorized. Inspect the local CLI.",
			},
		],
	});
	const server = new McpServer(
		{ name: "unbreak", version: api.version },
		{ capabilities: { tools: {} } },
	);
	server.registerTool(
		"status",
		{
			description: "Inspect local verification availability",
			inputSchema: empty,
		},
		async () => {
			try {
				safe();
				try {
					guardTrust();
				} catch {
					revoked = true;
				}
				const c = api.settings();
				const b = api.baseline();
				return bounded({
					initialized: true,
					baseline: b?.id ?? null,
					configuredChecks: c.checks.length,
					browserConfigured: !!c.browser,
					scriptExecutionAuthorized: !!options.trust && !revoked,
					browserAuthorized: !!options.browser && !revoked,
					authorizationRevoked: revoked,
				});
			} catch {
				return fail();
			}
		},
	);
	server.registerTool(
		"baseline",
		{ description: "Inspect a baseline by ID", inputSchema: selection },
		async (a) => {
			try {
				safe();
				const b = api.baseline(a.baseline);
				if (!b) throw Error();
				return bounded({
					id: b.id,
					time: b.time,
					fileCount: Object.keys(b.files).length,
					scriptCount: b.results.length,
					protectedCount: b.patterns.length,
				});
			} catch {
				return fail();
			}
		},
	);
	server.registerTool(
		"diff",
		{
			description: "Compare allowed files with a baseline",
			inputSchema: selection,
		},
		async (a) => {
			try {
				safe();
				const b = api.baseline(a.baseline);
				if (!b) throw Error();
				const c = api.settings();
				const changes = api.compare(b.files, api.files(), [
					...b.patterns,
					...c.protected,
				]);
				return bounded({
					baseline: b.id,
					total: changes.length,
					changes: changes.slice(0, 100).map((x) => ({
						path: safeFile(x.path) ? x.path : undefined,
						pathRef: digest(x.path).slice(0, 12),
						kind: x.kind,
						protected: x.protected,
					})),
					truncated: changes.length > 100,
				});
			} catch {
				return fail();
			}
		},
	);
	server.registerTool(
		"report",
		{ description: "Summarize latest fresh verification", inputSchema: empty },
		async () => {
			try {
				const r = current();
				return bounded({
					baseline: r.baseline,
					time: r.time,
					exitCode: r.exitCode,
					summary: r.summary,
					coverage: r.coverage,
				});
			} catch {
				return fail();
			}
		},
	);
	server.registerTool(
		"regressions",
		{
			description: "Inspect grouped finding classifications",
			inputSchema: empty,
		},
		async () => {
			try {
				const r = current();
				const groups = (r.groups ?? []).slice(0, 100).map((g) => ({
					id: g.id,
					classification: g.classification,
					severity: g.severity,
					count: g.count,
				}));
				return bounded({
					baseline: r.baseline,
					time: r.time,
					summary: r.summary,
					groups,
					truncated: (r.groups?.length ?? 0) > 100,
				});
			} catch {
				return fail();
			}
		},
	);
	server.registerTool(
		"corrective_prompt",
		{
			description:
				"Generate a deterministic repair request for a fresh comparison",
			inputSchema: selector,
		},
		async (a) => {
			try {
				return bounded(prompt(current(), a.selector));
			} catch {
				return fail();
			}
		},
	);
	server.registerTool(
		"verify",
		{
			description:
				"Run a comparison using only operator-authorized capabilities",
			inputSchema: selection,
		},
		async (a, ctx) => {
			if (busy || !(options.allowVerify || options.trust || options.browser))
				return fail();
			busy = true;
			const owner = randomUUID();
			let locked = false;
			const abort = new AbortController();
			alive.add(abort);
			const cancel = () => abort.abort();
			ctx.mcpReq.signal.addEventListener("abort", cancel, { once: true });
			if (ctx.mcpReq.signal.aborted) cancel();
			try {
				safe();
				guardTrust();
				writeFileSync(".unbreak/verification.lock", owner, {
					flag: "wx",
					mode: 0o600,
				});
				locked = true;
				if (api.settings().checks.length && !options.trust)
					throw Error("Authorization required");
				const b = api.baseline(a.baseline);
				if (!b) throw Error("No baseline");
				const inventory = digest(api.files()),
					config = digest(api.settings()),
					base = digest(b);
				const r = await api.check(b.id, abort.signal, guardTrust);
				guardTrust();
				if (
					inventory !== digest(api.files()) ||
					config !== digest(api.settings()) ||
					base !== digest(api.baseline(b.id))
				)
					throw Error("Verification became stale");
				abort.signal.throwIfAborted();
				safe();
				api.save(r);
				return bounded({
					baseline: r.baseline,
					time: r.time,
					exitCode: r.exitCode,
					summary: r.summary,
					coverage: r.coverage,
				});
			} catch {
				return fail();
			} finally {
				if (locked)
					try {
						if (
							lstatSync(".unbreak/verification.lock").isFile() &&
							readFileSync(".unbreak/verification.lock", "utf8") === owner
						)
							unlinkSync(".unbreak/verification.lock");
					} catch {
						console.error("MCP lock cleanup incomplete");
					}
				ctx.mcpReq.signal.removeEventListener("abort", cancel);
				alive.delete(abort);
				busy = false;
			}
		},
	);
	const transport = serveStdio(() => server, {
		onerror: () => console.error("MCP transport error"),
	});
	const shutdown = () => {
		for (const a of alive) a.abort();
		void transport.close().finally(() => {
			process.stdin.pause();
		});
	};
	process.stdin.once("end", shutdown);
	process.once("SIGINT", shutdown);
	process.once("SIGTERM", shutdown);
}
