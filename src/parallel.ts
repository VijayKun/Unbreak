import { lstatSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname } from "node:path";
import {
	isMainThread,
	parentPort,
	Worker,
	workerData,
} from "node:worker_threads";
import { files, hashFile, identity } from "./project.js";

// Use the same guarded SHA-256 reader as watch. No metadata hits across processes.
if (!isMainThread && parentPort && workerData?.unbreakBatch) {
	const buffer = Buffer.allocUnsafe(128 * 1024);
	const hashes: string[] = [];
	for (const path of workerData.unbreakBatch as string[]) {
		for (let dir = dirname(path); dir !== "."; dir = dirname(dir)) {
			if (!lstatSync(dir).isDirectory())
				throw Error("Directory replaced during scan");
		}
		hashes.push(
			hashFile(path, buffer, identity(lstatSync(path, { bigint: true }))),
		);
	}
	parentPort.postMessage(hashes);
}

export async function parallelFiles() {
	const count = Math.min(4, availableParallelism());
	if (count < 2) return files();
	const list = () => Object.keys(files(undefined, () => ""));
	const names = list();
	const size = Math.max(1, Math.ceil(names.length / count));
	const workers: Worker[] = [];
	try {
		const tasks: Promise<string[]>[] = [];
		for (let i = 0; i < names.length; i += size) {
			const unbreakBatch = names.slice(i, i + size);
			const w = new Worker(new URL(import.meta.url), {
				workerData: { unbreakBatch },
			});
			workers.push(w);
			tasks.push(
				new Promise((resolve, reject) => {
					w.once("message", (result: string[]) => {
						if (result.length !== unbreakBatch.length)
							reject(Error("Incomplete scan"));
						else resolve(result);
					});
					w.once("error", reject);
					w.once("exit", () =>
						reject(Error("Inventory worker stopped before completion")),
					);
				}),
			);
		}
		const hashes = (await Promise.all(tasks)).flat();
		const after = list();
		if (names.length !== after.length || names.some((p, i) => after[i] !== p))
			throw Error(
				"File inventory changed during scan. Retry after writes finish.",
			);
		return Object.fromEntries(names.map((p, i) => [p, hashes[i]]));
	} finally {
		await Promise.all(workers.map((w) => w.terminate()));
	}
}
