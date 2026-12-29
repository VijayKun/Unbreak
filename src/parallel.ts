import { lstatSync, open } from "node:fs";
import { dirname } from "node:path";
import { promisify } from "node:util";
import { files, hashFile, identity, readFlags } from "./project.js";

const openFile = promisify(open);
export async function parallelFiles() {
	const list = () => Object.keys(files(undefined, () => ""));
	const names = list();
	const hashes: string[] = [];
	// Only opens overlap. The guarded reader consumes and closes each descriptor
	// synchronously, so all lanes can safely share one scratch buffer.
	const buffer = Buffer.allocUnsafe(128 * 1024);
	let next = 0;
	async function scan() {
		while (next < names.length) {
			const i = next++,
				path = names[i];
			for (let dir = dirname(path); dir !== "."; dir = dirname(dir)) {
				if (!lstatSync(dir).isDirectory())
					throw Error("Directory replaced during scan");
			}
			const stamp = identity(lstatSync(path, { bigint: true }));
			const fd = await openFile(path, readFlags);
			hashes[i] = hashFile(path, buffer, stamp, fd);
		}
	}
	const tasks = Array.from({ length: Math.min(10, names.length) }, scan);
	try {
		await Promise.all(tasks);
	} catch (error) {
		next = names.length;
		await Promise.allSettled(tasks);
		throw error;
	}
	const after = list();
	if (names.length !== after.length || names.some((p, i) => after[i] !== p))
		throw Error(
			"File inventory changed during scan. Retry after writes finish.",
		);
	return Object.fromEntries(names.map((p, i) => [p, hashes[i]]));
}
