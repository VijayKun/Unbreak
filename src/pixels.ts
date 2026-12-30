import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
export function bounds(w: number, h: number) {
	if (
		!Number.isInteger(w) ||
		!Number.isInteger(h) ||
		w < 1 ||
		h < 1 ||
		w * h > 12_000_000 ||
		w > 16384 ||
		h > 16384
	)
		throw Error("Screenshot dimensions exceed safe bounds");
}
export function decode(bytes: Buffer) {
	if (bytes.length < 33 || bytes.length > 50_000_000)
		throw Error("Invalid screenshot");
	bounds(bytes.readUInt32BE(16), bytes.readUInt32BE(20));
	try {
		return PNG.sync.read(bytes, { checkCRC: true });
	} catch {
		throw Error("Corrupt screenshot");
	}
}
export function difference(before: Buffer, after: Buffer, sensitivity = 0.1) {
	const a = decode(before),
		b = before.equals(after) ? a : decode(after);
	const width = Math.max(a.width, b.width),
		height = Math.max(a.height, b.height);
	bounds(width, height);
	const canvas = () => new PNG({ width, height, fill: true });
	function pad(p: PNG) {
		if (p.width === width && p.height === height) return p.data;
		const q = canvas();
		PNG.bitblt(p, q, 0, 0, p.width, p.height, 0, 0);
		return q.data;
	}
	const mask = a === b ? undefined : canvas(),
		diff = canvas();
	const left = pad(a),
		right = pad(b);
	if (mask)
		pixelmatch(left, right, mask.data, width, height, {
			threshold: sensitivity,
			diffMask: true,
			includeAA: true,
		});
	const regions: { x: number; y: number; width: number; height: number }[] = [];
	let changed = 0;
	for (let y = 0; y < height; y++) {
		let min = width,
			max = -1;
		for (let x = 0; x < width; x++) {
			const i = 4 * (y * width + x);
			const different =
				!!mask &&
				(mask.data[i + 3] !== 0 ||
					(x < a.width && y < a.height) !== (x < b.width && y < b.height));
			if (different) {
				min = Math.min(x, min);
				max = x;
				changed++;
			}
			const gray =
				200 + Math.floor((right[i] + right[i + 1] + right[i + 2]) / 16);
			diff.data[i] = different ? 231 : gray;
			diff.data[i + 1] = different ? 28 : gray;
			diff.data[i + 2] = different ? 83 : gray;
			diff.data[i + 3] = 255;
		}
		if (max >= 0) {
			const last = regions.at(-1);
			if (last && (regions.length >= 100 || last.y + last.height + 4 >= y)) {
				const end = Math.max(last.x + last.width, max + 1);
				last.x = Math.min(last.x, min);
				last.width = end - last.x;
				last.height = y - last.y + 1;
			} else regions.push({ x: min, y, width: max - min + 1, height: 1 });
		}
	}
	return {
		width,
		height,
		changed,
		percent: (100 * changed) / (width * height),
		regions,
		resized: a.width !== b.width || a.height !== b.height,
		image: PNG.sync.write(diff),
	};
}
