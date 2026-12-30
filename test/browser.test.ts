import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { authorize, capture, matchesLink, type Site } from "../src/browser.js";
import type { Report } from "../src/report.js";

const site: Site = {
	origin: "http://127.0.0.1",
	routes: [
		{
			path: "/",
			title: "Home",
			required: [
				{ role: "button", name: "Login" },
				{ role: "textbox", name: "Email" },
			],
		},
		{ path: "/dashboard" },
		{ path: "/settings" },
		{ path: "/old" },
	],
	apis: ["/api"],
};
it("requires exact remote authorization", () => {
	const s = { ...site, origin: "https://example.org" };
	expect(() => authorize(s)).toThrow();
	expect(() => authorize(s, "https://example.org.attacker.invalid")).toThrow();
	expect(() => authorize(s, s.origin)).not.toThrow();
});
it.each([
	"/delete",
	"//other",
	"/../path",
	"/search?token=x",
	"/a#access",
	"/bad\\host",
])("rejects unsafe path %s", (path) =>
	expect(() => authorize({ ...site, routes: [{ path }] })).toThrow(),
);
it("caps the number of routes", () =>
	expect(() =>
		authorize({
			...site,
			routes: Array.from({ length: 21 }, (_, i) => ({ path: `/${i}` })),
		}),
	).toThrow());
it("compares a controlled web application without submitting forms or recording secrets", async () => {
	let broken = false,
		cosmetic = false,
		unsafe = 0;
	const other = createServer((_req, res) => {
		unsafe++;
		res.end();
	});
	await new Promise<void>((ok) => other.listen(0, "127.0.0.1", ok));
	const otherAddr = other.address();
	if (!otherAddr || typeof otherAddr === "string")
		throw Error("Fixture unavailable");
	const server = createServer((req, res) => {
		if (req.method !== "GET" || req.url?.startsWith("/unsafe")) unsafe++;
		res.setHeader("Content-Type", "text/html");
		if (
			req.url === "/old" ||
			(broken && ["/dashboard", "/api"].includes(req.url ?? ""))
		)
			res.statusCode = 500;
		if (broken && req.url === "/settings") {
			res.statusCode = 302;
			res.setHeader("Location", "/unsafe?token=SYNTHETIC");
		}
		res.end(
			req.url !== "/"
				? "<title>Other</title>"
				: '<!doctype html><title>Home</title><form method="post" action="/unsafe">' +
						(broken
							? ""
							: `<button class="${cosmetic ? "new" : "old"}">Login</button><label>Email<input required></label>`) +
						"<label>Code<input " +
						(broken ? "" : "required") +
						"></label><input type=password value=SYNTHETIC></form>" +
						'<a href="' +
						(broken ? "/unsafe" : "/dashboard") +
						'">Dashboard</a>' +
						'<iframe src="http://127.0.0.1:' +
						otherAddr.port +
						'/unsafe"></iframe><script>console.error("existing SYNTHETIC");fetch("/unsafe",{method:"POST"}).catch(()=>{});' +
						(broken
							? 'console.error("new SYNTHETIC");throw Error("SYNTHETIC")'
							: "") +
						"</script>",
		);
	});
	await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
	const addr = server.address();
	if (!addr || typeof addr === "string") throw Error("Fixture unavailable");
	const cwd = mkdtempSync(join(tmpdir(), "unbreak-browser-"));
	const cli = (...args: string[]) =>
		new Promise<{ code: number; out: string }>((ok, fail) =>
			execFile(
				process.execPath,
				[resolve("dist/cli.js"), ...args],
				{ cwd, timeout: 60000 },
				(e, out, err) => {
					if (e && typeof e.code !== "number") return fail(e);
					ok({ code: Number(e?.code ?? 0), out: out || err });
				},
			),
		);
	try {
		expect((await cli("init")).code).toBe(0);
		writeFileSync(
			join(cwd, ".unbreak/config.json"),
			JSON.stringify({
				manager: "npm",
				checks: [],
				timeoutMs: 10000,
				protected: [],
				browser: { ...site, origin: `http://127.0.0.1:${addr.port}` },
			}),
		);
		expect(
			(
				await cli(
					"flows",
					"add",
					"dashboard",
					"--from",
					"/",
					"--link",
					"Dashboard",
					"--to",
					"/dashboard",
				)
			).code,
		).toBe(0);
		expect(
			(await cli("flows", "add", "code", "--from", "/", "--invalid", "Code"))
				.code,
		).toBe(0);
		expect(JSON.parse((await cli("flows", "list")).out)).toHaveLength(2);
		expect((await cli("flows", "run", "--json")).code).toBe(0);
		const baseline = await cli("snapshot", "--browser", "--json");
		expect(baseline.code, baseline.out).toBe(1);
		const data: Report = JSON.parse(baseline.out);
		expect(data.browser?.pages[0].elements).toContainEqual({
			role: "button",
			name: "Login",
		});
		expect(
			readFileSync(join(cwd, ".unbreak", `${data.baseline}.json`), "utf8"),
		).not.toContain("SYNTHETIC");
		cosmetic = true;
		const clean = await cli("check", "--browser", "--json");
		expect(clean.code, clean.out).toBe(0);
		expect(
			JSON.parse(clean.out).findings.every(
				(f: { classification: string }) => f.classification === "pre-existing",
			),
		).toBe(true);
		broken = true;
		const dirty = await cli("check", "--browser", "--json");
		expect(dirty.code, dirty.out).toBe(1);
		expect(dirty.out).not.toContain("SYNTHETIC");
		const result: Report = JSON.parse(dirty.out);
		const verified = result.findings.filter(
			(f) => f.classification === "verified",
		);
		expect(verified.map((f) => f.method)).toEqual(
			expect.arrayContaining([
				"route",
				"required",
				"navigation dashboard",
				"validation code",
				"exception",
				"redirect",
				"API GET",
			]),
		);
		expect(verified.filter((f) => f.method === "required")).toHaveLength(2);
		expect(
			verified.every(
				(f) =>
					f.route !== "/old" &&
					f.severity === "critical" &&
					f.evidence &&
					f.expected &&
					f.actual,
			),
		).toBe(true);
		expect(
			result.findings.some(
				(f) => f.method === "console" && f.classification === "suspected",
			),
		).toBe(true);
		expect(JSON.parse((await cli("report", "--json")).out)).toEqual(result);
		expect((await cli("scan", "--json")).code).toBe(1);
		expect(unsafe).toBe(0);
	} finally {
		other.close();
		other.closeAllConnections();
		server.close();
		server.closeAllConnections();
		await rm(cwd, {
			recursive: true,
			force: true,
			maxRetries: 10,
			retryDelay: 100,
		});
	}
}, 120000);

it("only allows one optional final slash on the same exact destination", () => {
	const url = "https://example.org/work";
	expect(matchesLink(`${url}/`, url, "/work")).toBe(false);
	expect(matchesLink(`${url}/`, url, "/work", true)).toBe(true);
	expect(matchesLink(url, `${url}/`, "/work/", true)).toBe(true);
	for (const href of [
		`${url}//`,
		`${url}?a=1`,
		`${url}/#a`,
		`${url}s/`,
		"http://example.org/work/",
		"https://other.invalid/work/",
		"https://user@example.org/work/",
		"https://example.org:123/work/",
	])
		expect(matchesLink(href, url, "/work", true)).toBe(false);
	expect(() =>
		authorize({
			...site,
			flows: [
				{
					name: "x",
					link: "X",
					from: "/",
					to: "/dashboard",
					allowTrailingSlash: "yes" as unknown as boolean,
				},
			],
		}),
	).toThrow();
});
it("probes the actual slash variant and never follows its redirect", async () => {
	const seen: string[] = [];
	const server = createServer((req, res) => {
		seen.push(req.url ?? "");
		if (req.url === "/work/") {
			res.writeHead(302, { location: "/unsafe" }).end();
			return;
		}
		res.setHeader("Content-Type", "text/html");
		res.end('<a href="/work/">Work</a>');
	});
	await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
	try {
		const addr = server.address();
		if (!addr || typeof addr === "string") throw Error();
		const result = await capture(
			{
				origin: `http://127.0.0.1:${addr.port}`,
				routes: [{ path: "/" }, { path: "/work" }],
				flows: [
					{
						name: "work",
						link: "Work",
						from: "/",
						to: "/work",
						allowTrailingSlash: true,
					},
				],
			},
			undefined,
			true,
		);
		expect(
			result.probes.find((p) => p.method === "navigation work"),
		).toMatchObject({ ok: false, actual: "HTTP 302" });
		expect(seen).toContain("/work/");
		expect(seen).not.toContain("/unsafe");
	} finally {
		server.close();
	}
}, 30000);
