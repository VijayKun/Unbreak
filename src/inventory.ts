import { lstatSync } from "node:fs";
import { parentPort } from "node:worker_threads";
import { files, hashFile, identity, skip } from "./project.js";
import { digest } from "./tests/schema.js";

type Entry = { stamp: string; hash: string };
export type Request = { dirty: string[]; full: boolean };
export type Response = {
	inventory: Record<string, string>;
	dirs: string[];
	full: boolean;
	hashed: number;
	ms: number;
};

export class Inventory {
	private cache = new Map<string, Entry>();
	private scope = "";
	scan(request: Request): Response {
		const start = performance.now();
		const dirty = new Set(request.dirty);
		let full = request.full || !this.scope;
		// A missed change discovered partway through a walk invalidates earlier hits.
		for (;;) {
			const next = new Map<string, Entry>();
			let hashed = 0,
				miss = false,
				scope = "";
			const dirs: string[] = [];
			try {
				const inventory = files(
					(dir) => dirs.push(dir),
					(path, buf) => {
						const s = lstatSync(path, { bigint: true });
						const stamp = identity(s);
						const old = this.cache.get(path);
						const observed = dirty.has(path);
						const reliable = s.ino !== 0n && s.ctimeNs > 0n && s.nlink === 1n;
						if (!full && !observed && old?.stamp === stamp && reliable) {
							next.set(path, old);
							return old.hash;
						}
						if (!observed && old?.stamp !== stamp) miss = true;
						hashed++;
						const hash = hashFile(path, buf, stamp);
						next.set(path, { stamp, hash });
						return hash;
					},
					(listing) => {
						scope = digest(
							listing
								?.split("\0")
								.filter(
									(name) => !name.split("/").some((part) => skip.test(part)),
								) ?? null,
						);
						if (scope !== this.scope) full = true;
					},
				);
				if (!full) {
					for (const path of this.cache.keys())
						if (!next.has(path) && !dirty.has(path)) miss = true;
					if (miss) {
						full = true;
						continue;
					}
				}
				this.cache = next;
				this.scope = scope;
				return {
					inventory,
					dirs,
					full,
					hashed,
					ms: Math.round(performance.now() - start),
				};
			} catch (error) {
				this.cache.clear();
				this.scope = "";
				throw error;
			}
		}
	}
}
if (parentPort) {
	const cache = new Inventory();
	parentPort.on("message", (request: Request) => {
		try {
			parentPort?.postMessage(cache.scan(request));
		} catch {
			parentPort?.postMessage(null);
		}
	});
}
