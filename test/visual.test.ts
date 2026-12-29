import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { expect, it } from "vitest";
import { html } from "../src/html.js";
import { difference } from "../src/pixels.js";
import { add, type Report, report } from "../src/report.js";

function png(width: number, height: number) {
	const img = new PNG({ width, height });
	img.data.fill(255);
	return PNG.sync.write(img);
}
it("matches identical PNGs", () =>
	expect(difference(png(6, 4), png(6, 4)).changed).toBe(0));
it("counts dimension changes and marks their region", () => {
	const d = difference(png(6, 4), png(6, 5));
	expect(d.changed).toBe(6);
	expect(d.percent).toBe(20);
	expect(d.regions).toEqual([{ x: 0, y: 4, width: 6, height: 1 }]);
});
it("rejects corrupt image files", () => {
	const data = png(9, 9);
	data[42] ^= 255;
	expect(() => difference(data, png(9, 9))).toThrow();
});
it("escapes report injection", () => {
	const value = '</summary><script>alert("x")</script><img onerror=boom>';
	const r = report(value);
	add(r, value, value, value, value, value);
	const text = html(r);
	expect(text).not.toContain("<script>");
	expect(text).toContain("&lt;script&gt;");
	expect(text).not.toContain("<img onerror");
});
it("checks responsive UI, private masks, interaction policy, history and explicit approval via compiled CLI", async () => {
	const cwd = mkdtempSync(join(tmpdir(), "unbreak-visual-"));
	let variant = 0,
		loads = 0,
		posts = 0;
	const server = createServer((req, res) => {
		if (variant === 3 && req.url === "/") res.statusCode = 500;
		if (req.method !== "GET") posts++;
		if (req.url === "/") loads++;
		res.setHeader("content-type", "text/html");
		res.end(
			'<!doctype html><meta name="viewport" content="width=device-width"><style>#clock{width:160px;height:24px}button{font: ' +
				(variant ? "700 24px" : "400 16px") +
				" Arial;color:white;background:" +
				(variant ? "red" : "blue") +
				";margin-left:" +
				(variant ? 30 : 5) +
				"px}" +
				(variant ? "@media(max-width:400px){body{width:600px}}" : "") +
				"</style>" +
				'<div id="clock">' +
				loads +
				'</div><button onclick="document.querySelector(' +
				"'section'" +
				").hidden=false;fetch(" +
				"'/write',{method:'POST'}" +
				').catch(()=>{})">Menu</button>' +
				'<section hidden data-testid="menu">Ready</section><a href="/next" onclick="event.preventDefault();history.pushState({},' +
				"'','/next'" +
				')">Next</a>' +
				(variant === 2 ? "" : '<div id="card">Panel</div>'),
		);
	});
	await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
	const addr = server.address();
	if (!addr || typeof addr === "string") throw Error("missing port");
	const run = (...args: string[]) =>
		new Promise<{ code: number; out: string }>((ok) =>
			execFile(
				process.execPath,
				[resolve("dist/cli.js"), ...args],
				{ cwd, timeout: 60000 },
				(err, out, stderr) =>
					ok({ code: Number(err?.code ?? 0), out: out || stderr }),
			),
		);
	async function cli(...args: string[]) {
		const p = await run(...args);
		expect(p.code, p.out).toBe(0);
		return p.out;
	}
	try {
		await cli("init");
		const config = {
			checks: [],
			protected: [],
			manager: "npm",
			timeoutMs: 5000,
			browser: {
				origin: `http://127.0.0.1:${addr.port}`,
				routes: [
					{ path: "/", required: [{ role: "button", name: "Menu" }] },
					{ path: "/next" },
				],
				interactions: [
					{ from: "/", role: "button", name: "Menu", visible: "menu" },
					{ from: "/", role: "link", name: "Next", to: "/next" },
				],
			},
			visual: {
				routes: [
					{
						path: "/",
						public: true,
						ready: "#clock",
						mask: ["#clock"],
						components: { card: "#card" },
					},
				],
				views: [
					"desktop",
					"mobile",
					"tablet",
					{ name: "small", width: 320, height: 510 },
				],
				settleMs: 20,
			},
		};
		const write = () =>
			writeFileSync(join(cwd, ".unbreak/config.json"), JSON.stringify(config));
		write();
		expect((await run("visual", "check")).code).toBe(2);
		expect((await run("visual", "capture", "--name", "../unsafe")).code).toBe(
			2,
		);
		expect((await run("scan")).code).toBe(2);
		const first: Report = JSON.parse(
			await cli("snapshot", "--visual", "--browser", "--interact", "--json"),
		);
		expect(first.visual?.items).toHaveLength(8);
		expect(
			first.browser?.probes.filter(
				(p) => p.method.startsWith("interaction") && p.ok,
			),
		).toHaveLength(2);
		expect(posts).toBe(0);
		expect(loads).toBe(4);
		expect((await run("visual", "capture")).code).toBe(2);
		expect((await run("check", "--full", "--visual", "--browser")).code).toBe(
			2,
		);
		const scoped = JSON.parse(
			await cli(
				"check",
				"--full",
				"--browser",
				"--interact",
				"--visual",
				"--json",
			),
		);
		expect(scoped.verification).toMatchObject({
			profile: "full",
			incomplete: false,
			layers: { browser: "compared", visual: "compared" },
		});
		const next: Report = JSON.parse(
			await cli("check", "--visual", "--browser", "--interact", "--json"),
		);
		expect(next.visual?.items.map((i) => i.changed)).toEqual(Array(8).fill(0));
		variant = 1;
		const result: Report = JSON.parse(await cli("visual", "check", "--json"));
		const v = result.visual;
		if (!v) throw Error("missing images");
		const mobile = v.items.find(
			(i) => i.shot.view.name === "mobile" && i.shot.component === "page",
		);
		if (!mobile) throw Error("missing mobile");
		expect(mobile.changed).toBeGreaterThan(0);
		for (const key of [
			"fontSize",
			"fontWeight",
			"background",
			"horizontalOverflow",
			".x:",
		])
			expect(mobile.structure.join(" ")).toContain(key);
		expect(result.findings.every((f) => f.classification === "suspected")).toBe(
			true,
		);
		expect(JSON.parse(await cli("visual", "diff", "--json"))).toEqual(result);
		const file = (await cli("report", "--html")).trim();
		const page = readFileSync(join(cwd, file), "utf8");
		expect(page).toContain("data:image/png;base64,");
		expect(page).toContain("mobile");
		const compact = (await cli("report", "--html", "--compact")).trim();
		const browser = await chromium.launch();
		try {
			const offline = await browser.newPage();
			await offline.context().setOffline(true);
			await offline.goto(pathToFileURL(join(cwd, compact)).href);
			await offline.evaluate(() =>
				Promise.all(Array.from(document.images, (img) => img.decode())),
			);
			expect(await offline.locator("img").count()).toBe(
				(page.match(/<img /g) ?? []).length,
			);
			await offline.selectOption("#viewport", "mobile");
			expect(
				await offline.locator('[data-viewport="mobile"]:visible').count(),
			).toBeGreaterThan(0);
			expect(
				await offline
					.locator('[data-viewport]:not([data-viewport="mobile"]):visible')
					.count(),
			).toBe(0);
			await offline.check("#changed");
			expect(await offline.locator('[data-changed="no"]:visible').count()).toBe(
				0,
			);
		} finally {
			await browser.close();
		}

		expect(
			(await run("visual", "approve", "--run", "wrong", mobile.shot.key)).code,
		).toBe(2);
		await cli("visual", "approve", "--run", v.run, mobile.shot.key);
		expect(JSON.parse(await cli("visual", "list", "--json"))).toHaveLength(2);
		const approved: Report = JSON.parse(await cli("visual", "check", "--json"));
		expect(
			approved.visual?.items.find((i) => i.shot.key === mobile.shot.key)
				?.changed,
		).toBe(0);
		expect(approved.visual?.items[0].review).toBe(true);
		variant = 2;
		const removed: Report = JSON.parse(await cli("visual", "check", "--json"));
		expect(
			removed.visual?.items.some((i) =>
				i.structure.includes("missing component"),
			),
		).toBe(true);
		await cli("visual", "prune", "--confirm");
		variant = 3;
		const down = await run(
			"check",
			"--browser",
			"--visual",
			"--interact",
			"--json",
		);
		expect(down.code, down.out).toBe(1);
		const findings: Report = JSON.parse(down.out);
		expect(
			findings.findings.some(
				(f) => f.actual === "HTTP 500" && f.classification === "verified",
			),
		).toBe(true);
		expect(
			findings.findings.some((f) => f.classification === "unverified"),
		).toBe(true);
		variant = 0;
		config.visual.routes[0].mask = ["#absent"];
		write();
		expect((await run("visual", "capture", "--name", "masked")).code).toBe(2);
		expect(JSON.parse(await cli("visual", "list", "--json"))).toHaveLength(2);
		config.visual.views = ["mobile"];
		config.visual.routes[0].mask = ["#clock"];
		Object.assign(config.visual, { fullPage: true });
		write();
		const full: Report = JSON.parse(
			await cli("visual", "capture", "--name", "full", "--json"),
		);
		expect(full.visual?.items[0].shot.height).toBeGreaterThanOrEqual(844);
	} finally {
		server.close();
		server.closeAllConnections();
		await rm(cwd, {
			recursive: true,
			force: true,
			maxRetries: 10,
			retryDelay: 100,
		});
	}
}, 180000);
it("only activates approved tabs and accordions, never form submit controls", async () => {
	const { capture } = await import("../src/browser.js");
	let writes = 0;
	const server = createServer((req, res) => {
		if (req.method !== "GET") writes++;
		res.setHeader("Content-Type", "text/html");
		res.end(`<button role="tab" onclick="document.querySelector('article').hidden=false">Library</button>
 <article hidden data-testid="library"><button onclick="document.querySelector('aside').hidden=false">Details</button></article>
 <aside hidden data-testid="details">Read me</aside>
 <form method="post"><button onclick="document.querySelector('footer').hidden=false">Continue</button></form>
 <footer hidden data-testid="bad">Wrong</footer>`);
	});
	await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
	try {
		const a = server.address();
		if (!a || typeof a === "string") throw Error("missing port");
		const r = await capture(
			{
				origin: `http://127.0.0.1:${a.port}`,
				routes: [{ path: "/" }],
				interactions: [
					{ from: "/", role: "tab", name: "Library", visible: "library" },
					{ from: "/", role: "button", name: "Details", visible: "details" },
					{ from: "/", role: "button", name: "Continue", visible: "bad" },
				],
			},
			undefined,
			false,
			{ interact: true },
		);
		expect(
			r.probes
				.filter((p) => p.method.startsWith("interaction"))
				.map((p) => p.ok),
		).toEqual([true, true, false]);
		expect(writes).toBe(0);
	} finally {
		server.close();
		server.closeAllConnections();
	}
}, 30000);

it("retains grayscale evidence for byte-identical inputs", () => {
	const data = png(3, 3),
		d = difference(data, data);
	expect(d.regions).toEqual([]);
	expect([...PNG.sync.read(d.image).data.subarray(0, 4)]).toEqual([
		247, 247, 247, 255,
	]);
});

it("reuses Chromium but discards page state between viewport captures", async () => {
	const { capture } = await import("../src/browser.js");
	const server = createServer((_, res) => {
		res.setHeader("Content-Type", "text/html");
		res.end("<main>ok</main>");
	});
	await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
	const session: { browser?: import("playwright").Browser } = {};
	try {
		const a = server.address();
		if (!a || typeof a === "string") throw Error("missing port");
		const observations: (string | null)[] = [];
		const run = (width: number) =>
			capture(
				{ origin: "http://127.0.0.1:" + a.port, routes: [{ path: "/" }] },
				undefined,
				false,
				{
					session,
					viewport: { width, height: 800 },
					inspect: async (page) => {
						observations.push(
							await page.evaluate(() => {
								const previous = localStorage.getItem("marker");
								localStorage.setItem("marker", "written");
								return previous;
							}),
						);
					},
				},
			);
		await run(1024);
		const first = session.browser;
		expect(first?.isConnected()).toBe(true);
		await run(480);
		expect(session.browser).toBe(first);
		expect(first?.contexts()).toHaveLength(0);
		expect(observations).toEqual([null, null]);
	} finally {
		await session.browser?.close();
		server.close();
		server.closeAllConnections();
	}
}, 30000);
