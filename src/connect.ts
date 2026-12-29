import { randomUUID } from "node:crypto";
import {
	closeSync,
	constants,
	fstatSync,
	fsyncSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	openSync,
	readFileSync,
	realpathSync,
	renameSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import {
	delimiter,
	dirname,
	isAbsolute,
	join,
	relative,
	resolve,
} from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
	applyEdits,
	modify,
	type Node,
	type ParseError,
	parseTree,
} from "jsonc-parser";
import { parse } from "smol-toml";

const clients = {
	codex: { path: ".codex/config.toml", bin: "codex", home: ".codex" },
	antigravity: {
		path: ".agents/mcp_config.json",
		bin: "agy",
		home: ".gemini/config",
	},
	cursor: { path: ".cursor/mcp.json", bin: "cursor", home: ".cursor" },
	claude: { path: ".mcp.json", bin: "claude", home: ".claude" },
};
type Client = keyof typeof clients;
const names = Object.keys(clients) as Client[];
type Options = {
	list?: boolean;
	yes?: boolean;
	dryRun?: boolean;
	json?: boolean;
	trust?: boolean;
	browser?: boolean;
	allowVerify?: boolean;
};
type Dict = Record<string, unknown>;
const object = (x: unknown): x is Dict =>
	!!x && typeof x === "object" && !Array.isArray(x) && !(x instanceof Date);
const stat = (path: string) => lstatSync(path, { throwIfNoEntry: false });
class Refusal extends Error {}
function refuse(
	message = "Unsafe or invalid client configuration. Review the project file manually.",
): never {
	throw new Refusal(message);
}
function sdk() {
	try {
		const req = createRequire(import.meta.url);
		req.resolve("@modelcontextprotocol/server");
		req.resolve("zod");
		return true;
	} catch {
		return false;
	}
}
function installation(client: Client) {
	const { bin, home } = clients[client];
	try {
		const hints = stat(join(homedir(), home))?.isDirectory();
		const local = join(
			homedir(),
			".local",
			"bin",
			process.platform === "win32" ? `${bin}.exe` : bin,
		);
		const candidates = [local];
		if (client === "cursor") {
			if (process.platform === "darwin")
				candidates.push("/Applications/Cursor.app/Contents/MacOS/Cursor");
			if (process.platform === "win32")
				candidates.push(
					join(
						homedir(),
						"AppData",
						"Local",
						"Programs",
						"cursor",
						"Cursor.exe",
					),
				);
		}
		if (candidates.some((path) => stat(path)?.isFile())) return "executable";
		const found = (process.env.PATH ?? "").split(delimiter).some((dir) => {
			if (!isAbsolute(dir)) return false;
			const rel = relative(process.cwd(), dir);
			if (!isAbsolute(rel) && !rel.startsWith("..")) return false;
			return (process.platform === "win32" ? [".exe", ".cmd"] : [""]).some(
				(suffix) => {
					const s = stat(join(dir, bin + suffix));
					return s?.isFile() || s?.isSymbolicLink();
				},
			);
		});
		return found ? "executable" : hints ? "settings-only" : "unknown";
	} catch {
		return "unknown";
	}
}
function launch(client: Client, o: Options) {
	const command = realpathSync(process.execPath);
	const cli = realpathSync(fileURLToPath(new URL("./cli.js", import.meta.url)));
	const root = realpathSync(".");
	if ([command, cli, root].some((p) => /[\p{Cc}$%]/u.test(p)))
		refuse(
			"Move the project or runtime to a path without control or interpolation characters.",
		);
	return {
		...(client === "claude" ? { type: "stdio" } : {}),
		command,
		args: [
			cli,
			"mcp",
			"--root",
			root,
			...(o.allowVerify ? ["--allow-verify"] : []),
			...(o.trust ? ["--trust"] : []),
			...(o.browser ? ["--browser"] : []),
		],
	};
}
function load(client: Client) {
	const path = clients[client].path;
	const dir = dirname(path);
	const folder = stat(dir);
	if (!folder) return;
	if (!folder.isDirectory() || realpathSync(dir) !== resolve(dir)) refuse();
	const file = stat(path);
	if (!file) return;
	if (!file.isFile() || file.nlink !== 1 || file.size > 1024 * 1024) refuse();
	const fd = openSync(
		path,
		constants.O_RDONLY |
			(constants.O_NOFOLLOW ?? 0) |
			(constants.O_NONBLOCK ?? 0),
	);
	try {
		const before = fstatSync(fd);
		if (
			!before.isFile() ||
			before.ino !== file.ino ||
			before.dev !== file.dev ||
			before.nlink !== 1 ||
			before.size !== file.size
		)
			refuse();
		const raw = readFileSync(fd);
		if (raw.length !== before.size) refuse();
		const text = new TextDecoder("utf-8", {
			fatal: true,
			ignoreBOM: true,
		}).decode(raw);
		if (!text.trim()) refuse();
		return text;
	} finally {
		closeSync(fd);
	}
}
function unique(node: Node) {
	const seen = new Set<string>();
	for (const child of node.children ?? []) {
		if (child.type === "property") {
			const key = child.children?.[0].value;
			if (seen.has(key)) refuse();
			seen.add(key);
		}
		unique(child);
	}
}
function decode(client: Client, text?: string) {
	const toml = client === "codex";
	const key = toml ? "mcp_servers" : "mcpServers";
	let doc: unknown = {};
	if (text !== undefined) {
		if (toml) doc = structuredClone(parse(text));
		else {
			const errors: ParseError[] = [];
			const tree = parseTree(text, errors, { disallowComments: true });
			if (!tree || errors.length) refuse();
			unique(tree);
			doc = JSON.parse(text);
		}
	}
	if (!object(doc)) refuse();
	const servers = Object.hasOwn(doc, key) ? doc[key] : {};
	if (!object(servers)) refuse();
	for (const [name, s] of Object.entries(servers)) {
		if (
			!object(s) ||
			!name.trim() ||
			!["command", "url", "serverUrl"].some(
				(k) => typeof s[k] === "string" && String(s[k]).trim(),
			) ||
			("env" in s && !object(s.env)) ||
			("command" in s &&
				(typeof s.command !== "string" || !s.command.trim())) ||
			("args" in s &&
				(!Array.isArray(s.args) || s.args.some((a) => typeof a !== "string")))
		)
			refuse();
		if (
			name !== "unbreak" &&
			(name.toLowerCase() === "unbreak" ||
				(Array.isArray(s.args) &&
					s.args.includes("mcp") &&
					(s.args.includes(launch(client, {}).args[0]) ||
						s.args.includes("unbreak") ||
						s.command === "unbreak")))
		)
			refuse(
				"Another Unbreak registration may already exist. Review client settings.",
			);
	}
	return { doc, key, servers };
}
function permissions(client: Client, entry: unknown) {
	if (!object(entry) || !Array.isArray(entry.args)) return;
	const o = {
		allowVerify: entry.args.includes("--allow-verify"),
		trust: entry.args.includes("--trust"),
		browser: entry.args.includes("--browser"),
	};
	if (isDeepStrictEqual(entry, launch(client, o))) return o;
}
function edit(
	client: Client,
	text: string | undefined,
	entry?: ReturnType<typeof launch>,
) {
	const { doc, key, servers } = decode(client, text);
	const newline = text?.includes("\r\n") ? "\r\n" : "\n";
	const original = text ?? "";
	let next: string;
	if (client === "codex") {
		const marker = "# Unbreak local stdio";
		if (entry) {
			if (original.includes(marker)) refuse();
			next =
				original +
				(original && !original.endsWith("\n") ? newline : "") +
				[
					marker,
					"[mcp_servers.unbreak]",
					`command = ${JSON.stringify(entry.command)}`,
					`args = ${JSON.stringify(entry.args)}`,
					"",
				].join(newline);
		} else {
			const block =
				/^# Unbreak local stdio\r?\n\[mcp_servers\.unbreak\]\r?\ncommand = [^\r\n]+\r?\nargs = [^\r\n]+(?:\r?\n|$)/gm;
			if (original.match(block)?.length !== 1)
				refuse(
					"Cannot identify a managed Codex block. Review the client file.",
				);
			next = original.replace(block, "") || "# Local configuration\n";
		}
	} else {
		const base = text ?? "{}\n";
		const indent = base.match(/\n([ \t]+)"/)?.[1] ?? "  ";
		next = applyEdits(
			base,
			modify(base, [key, "unbreak"], entry, {
				formattingOptions: {
					insertSpaces: !indent.includes("\t"),
					tabSize: Math.min(indent.length, 8),
					eol: newline,
				},
			}),
		);
	}
	if (entry) servers.unbreak = entry;
	else delete servers.unbreak;
	if (entry || Object.keys(servers).length || client !== "codex")
		doc[key] = servers;
	else delete doc[key];
	const actual = decode(client, next).doc;
	if (
		!entry &&
		client === "codex" &&
		object(actual[key]) &&
		!Object.keys(actual[key]).length
	)
		delete actual[key];
	if (!isDeepStrictEqual(actual, doc) || Buffer.byteLength(next) > 1024 * 1024)
		refuse();
	return next;
}
export function clientStatus() {
	const dependencies = sdk();
	return names.map((client) => {
		const evidence = installation(client);
		let configuration = "absent",
			grants: ReturnType<typeof permissions>;
		try {
			const text = load(client);
			if (text !== undefined) {
				const { servers } = decode(client, text);
				grants = permissions(client, servers.unbreak);
				configuration = grants
					? "configured"
					: Object.hasOwn(servers, "unbreak")
						? "conflict"
						: "unregistered";
			}
		} catch {
			configuration = "invalid";
		}
		return {
			client,
			path: clients[client].path,
			detected: evidence === "executable",
			evidence,
			configuration,
			grants,
			dependencies,
			native: "unverified",
		};
	});
}
function write(path: string, content: string) {
	const fd = openSync(path, "wx", 0o600);
	const created = fstatSync(fd);
	try {
		try {
			writeFileSync(fd, content);
			fsyncSync(fd);
		} finally {
			closeSync(fd);
		}
	} catch (error) {
		const current = stat(path);
		if (
			current?.isFile() &&
			current.dev === created.dev &&
			current.ino === created.ino
		)
			unlinkSync(path);
		throw error;
	}
}
function apply(client: Client, old: string | undefined, next: string) {
	const path = clients[client].path;
	const dir = dirname(path);
	if (!stat(dir)) mkdirSync(dir, { mode: 0o700 });
	if (load(client) !== old) refuse("Configuration changed. Preview again.");
	const lock = `${path}.unbreak.lock`;
	const temp = join(dir, `.unbreak-secret-${randomUUID()}.tmp`);
	let backup: string | undefined;
	try {
		write(lock, "");
	} catch {
		refuse(
			"Client file busy or unwritable. Check permissions and stale locks.",
		);
	}
	try {
		if (load(client) !== old) refuse();
		if (old !== undefined) {
			if (!isAbsolute(tmpdir()))
				refuse("Use an absolute private OS temp directory.");
			const parent = mkdtempSync(join(tmpdir(), "unbreak-secret-backup-"));
			backup = join(parent, "original");
			write(backup, old);
		}
		if (old === undefined) write(path, next);
		else {
			write(temp, next);
			if (load(client) !== old) refuse("Configuration changed. Preview again.");
			renameSync(temp, path);
		}
		return backup ? relative(tmpdir(), backup) : undefined;
	} finally {
		if (stat(dir)?.isDirectory() && realpathSync(dir) === resolve(dir)) {
			if (stat(temp)?.isFile()) unlinkSync(temp);
			unlinkSync(lock);
		}
	}
}
function output(o: Options, value: unknown, lines: string[]) {
	console.log(o.json ? JSON.stringify(value) : lines.join("\n"));
}
export function connect(
	name: string | undefined,
	o: Options,
	remove: boolean,
	settings: () => unknown,
) {
	try {
		if (o.list && !name && !remove) {
			const all = clientStatus();
			return output(
				o,
				all,
				all.map((c) =>
					[
						c.client,
						c.path,
						c.detected
							? "client detected"
							: c.evidence === "settings-only"
								? "settings found, executable unknown"
								: "client not detected",
						c.configuration,
						c.dependencies ? "SDK present" : "SDK missing",
						"native unverified",
					].join(" | "),
				),
			);
		}
		if (o.list || !name || !Object.hasOwn(clients, name))
			refuse(
				"Choose codex, antigravity, cursor or claude. Use connect --list.",
			);
		if ((o.browser || o.trust) && !o.allowVerify)
			refuse(
				"Add --allow-verify separately after reviewing verification privileges.",
			);
		const client = name as Client;
		const path = clients[client].path;
		const old = load(client);
		const { servers } = decode(client, old);
		const current = permissions(client, servers.unbreak);
		if (Object.hasOwn(servers, "unbreak") && !current)
			refuse(
				"Conflicting or modified Unbreak entry. Review manually. No changes made.",
			);
		if (!remove) {
			if (!sdk())
				refuse("Install optional MCP dependencies before connecting.");
			try {
				settings();
			} catch {
				refuse("Review project settings or run unbreak setup first.");
			}
		}
		const entry = remove ? undefined : launch(client, o);
		if (!remove && current && !isDeepStrictEqual(entry, servers.unbreak))
			refuse(
				"Different permissions already configured. Disconnect and review before reconnecting.",
			);
		const change = remove
			? current
				? "remove"
				: "absent"
			: current
				? "unchanged"
				: "add";
		const writable = change === "remove" || change === "add";
		const next = writable ? edit(client, old, entry) : undefined;
		const confirmed = !!o.yes && !o.dryRun;
		const info = {
			client,
			path,
			scope: "project",
			change,
			server: entry ?? (current ? launch(client, current) : undefined),
			native: "unverified",
			permissions: remove
				? "Remove registration. Restart the client to stop an active server."
				: [
						"Local inspection",
						o.allowVerify && "Verification and local report writes",
						o.trust && "Arbitrary project code with your permissions",
						o.browser && "Configured local browser requests",
					]
						.filter(Boolean)
						.join(". "),
		};
		const lines = [
			`${change} unbreak in ${path}`,
			JSON.stringify(info.server ?? {}),
			info.permissions,
			"Local stdio only. Keep absolute paths private. Native connection unverified.",
		];
		if (!confirmed || next === undefined)
			return output(o, { ...info, written: false }, [
				...lines,
				...(writable
					? ["Preview only. Repeat with --yes and without --dry-run to write."]
					: []),
			]);
		if (!o.json) console.log(lines.join("\n"));
		const backup = apply(client, old, next);
		output(o, { ...info, written: true, backup }, [
			"Saved. Reload the local client and review its tool list.",
			...(backup ? [`Backup relative to OS temp: ${backup}`] : []),
		]);
	} catch (e) {
		throw e instanceof Refusal
			? e
			: new Refusal(
					"Cannot safely read or update the client file. Check syntax, permissions and locks.",
				);
	}
}
