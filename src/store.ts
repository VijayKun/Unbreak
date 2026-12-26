import { createHash, randomUUID } from "node:crypto";
import {
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { decode } from "./pixels.js";
import type { Report } from "./report.js";
import type { Shot } from "./visual.js";

const root = ".unbreak/visual";
const digest = (b: Buffer) => createHash("sha256").update(b).digest("hex");
function guard() {
	if (!lstatSync(".unbreak").isDirectory())
		throw Error("Unsafe project directory");
	if (!lstatSync(root, { throwIfNoEntry: false }))
		mkdirSync(root, { mode: 0o700 });
	if (!lstatSync(root).isDirectory()) throw Error("Unsafe visual directory");
}
function path(id: string) {
	guard();
	if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id))
		throw Error("Unsafe screenshot ID");
	return `${root}/${id}.png`;
}
export function image(id: string) {
	const file = path(id),
		stat = lstatSync(file);
	if (!stat.isFile() || stat.nlink !== 1 || stat.size > 50000000)
		throw Error("Unsafe screenshot");
	const b = readFileSync(file);
	if (digest(b) !== id) throw Error("Screenshot failed integrity check");
	return b;
}
export function save(b: Buffer, limit: number) {
	const id = digest(b),
		file = path(id);
	if (lstatSync(file, { throwIfNoEntry: false })) {
		image(id);
		return id;
	}
	const used = readdirSync(root)
		.filter((n) => n.endsWith(".png"))
		.reduce((total, n) => total + lstatSync(`${root}/${n}`).size, 0);
	if (used + b.length > limit)
		throw Error(
			"Screenshot storage limit reached. Review visual prune or raise maxMB",
		);
	writeFileSync(file, b, { flag: "wx", mode: 0o600 });
	return id;
}
export type Revision = {
	name: string;
	id: string;
	time: string;
	origin: string;
	shots: Shot[];
	parent?: string;
};
type Index = { history: Revision[]; last?: Report };
const index = `${root}/index.json`;
export function load(): Index {
	guard();
	const st = lstatSync(index, { throwIfNoEntry: false });
	if (!st) return { history: [] };
	if (!st.isFile() || st.nlink !== 1) throw Error("Unsafe visual index");
	const data = JSON.parse(readFileSync(index, "utf8"));
	if (!Array.isArray(data.history)) throw Error("Invalid visual history");
	return data;
}
export function commit(data: Index) {
	guard();
	const tmp = `${root}/${randomUUID()}.tmp`;
	writeFileSync(tmp, JSON.stringify(data), { flag: "wx", mode: 0o600 });
	renameSync(tmp, index);
}
export function selected(db: Index, name: string, id?: string) {
	if (
		typeof name !== "string" ||
		!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(name)
	)
		throw Error("Invalid baseline name");
	return [...db.history]
		.reverse()
		.find((b) => b.name === name && (!id || id === b.id));
}
export function approve(ids: string[], run: string) {
	const db = load(),
		v = db.last?.visual;
	if (
		!v ||
		!run ||
		run !== v.run ||
		!v.base ||
		!ids.length ||
		db.last?.exitCode !== 0
	)
		throw Error("Select the latest completed comparison run and shot IDs");
	const base = selected(db, v.name);
	if (!base || base.id !== v.base) throw Error("Outdated comparison");
	for (const id of ids) {
		const match = v.items.find((i) => i.shot.key === id);
		if (!match?.shot.png || !base.shots.some((s) => s.key === id))
			throw Error("Unknown or missing screenshot");
		decode(image(match.shot.png));
	}
	const revision = {
		...base,
		parent: base.id,
		id: randomUUID(),
		time: new Date().toISOString(),
		shots: base.shots.map((s) =>
			ids.includes(s.key)
				? (v.items.find((i) => i.shot.key === s.key)?.shot ?? s)
				: s,
		),
	};
	db.history.push(revision);
	commit(db);
	return revision.id;
}
export function prune(confirm: boolean) {
	const db = load();
	const keep = new Set(db.history.flatMap((b) => b.shots.map((s) => s.png)));
	for (const i of db.last?.visual?.items ?? [])
		for (const id of [i.before, i.shot.png, i.diff]) keep.add(id);
	const latest = ".unbreak/report.json";
	const status = lstatSync(latest, { throwIfNoEntry: false });
	if (status) {
		if (!status.isFile() || status.nlink !== 1) throw Error("Unsafe report");
		const r: Report = JSON.parse(readFileSync(latest, "utf8"));
		for (const i of r.visual?.items ?? [])
			for (const id of [i.before, i.shot.png, i.diff]) keep.add(id);
	}
	const files = readdirSync(root).filter(
		(n) => /^[a-f0-9]{64}\.png$/.test(n) && !keep.has(n.slice(0, -4)),
	);
	if (confirm)
		for (const file of files) {
			const id = file.slice(0, -4);
			decode(image(id));
			unlinkSync(path(id));
		}
	return { removed: confirm, files };
}
