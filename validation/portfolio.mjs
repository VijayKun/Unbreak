import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:http";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
	rmSync,
	statSync,
} from "node:fs";
import { dirname, join, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
const old = process.argv.includes("--before");
const bin = resolve(process.argv[2] || "dist/cli.js");
const root = mkdtempSync(
	join(dirname(fileURLToPath(import.meta.url)), "run-portfolio-"),
);
const put = (f, x) => {
	mkdirSync(dirname(join(root, f)), { recursive: true });
	writeFileSync(join(root, f), x);
};
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
const run = (cmd, args) =>
	promisify(execFile)(cmd, args, {
		cwd: root,
		env,
		timeout: 180000,
		maxBuffer: 4000000,
	});
const cli = async (...args) => {
	const r = await run(process.execPath, [bin, ...args, "--json"]).catch((e) => {
		if (!e.stdout) throw e;
		return e;
	});
	return JSON.parse(r.stdout);
};
let change = false;
const server = createServer((req, res) => {
	const path = req.url.split("?")[0];
	if (
		!/^\/(work\/?|_next\/static\/[\w./-]+)?$/.test(path) ||
		path.includes("..")
	) {
		res.writeHead(404).end();
		return;
	}
	const file = path.startsWith("/_next/")
		? path
		: path === "/"
			? "/index.html"
			: "/work/index.html";
	try {
		const data = readFileSync(join(root, "out", file));
		res.setHeader(
			"Content-Type",
			{
				".js": "application/javascript",
				".css": "text/css",
				".html": "text/html",
			}[extname(file)] || "application/octet-stream",
		);
		res.end(
			change && file === "/index.html"
				? data
						.toString()
						.replace(
							"</head>",
							"<style>header{border-color:blue!important}</style></head>",
						)
				: data,
		);
	} catch {
		res.writeHead(404).end();
	}
});
try {
	await run("git", ["init", "-q"]);
	put(".gitignore", "out/\n.next/\n.unbreak/\n");
	put(
		"package.json",
		JSON.stringify({
			private: true,
			scripts: {
				build: "node ../node_modules/next/dist/bin/next build --webpack",
				test: "node test.cjs",
			},
		}),
	);
	put(
		"test.cjs",
		'require("node:assert").match(require("node:fs").readFileSync("out/work/index.html","utf8"),/Projects/)',
	);
	put(
		"next.config.js",
		'module.exports={output:"export",trailingSlash:true,experimental:{cpus:2}}',
	);
	put(
		"app/layout.jsx",
		'export default function Layout({children}){return <html lang="en"><body>{children}</body></html>}',
	);
	put(
		"app/work/page.jsx",
		"export default function Work(){return <h1>Projects</h1>}",
	);
	put(
		"app/page.jsx",
		`"use client";
import {useEffect} from 'react';
export default function Page(){
useEffect(()=>{document.querySelector("time").textContent=new Date().toISOString();document.querySelector("canvas").getContext("2d").fillRect(0,0,20,20)},[]);
return <main><style>{'header{height:48px;border-bottom:1px solid red}@media(max-width:600px){header{height:72px}}'}</style><header><a href="/work/">Work</a></header><canvas/><time>Loading</time></main>}`,
	);
	await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
	await run(process.execPath, [bin, "init"]);
	const flow = { name: "portfolio", from: "/", link: "Work", to: "/work" };
	const config = {
		manager: "npm",
		checks: ["build", "test"],
		protected: [],
		timeoutMs: 120000,
		browser: {
			origin: `http://127.0.0.1:${server.address().port}`,
			routes: [{ path: "/" }, { path: "/work" }],
			flows: [flow],
		},
		visual: {
			views: ["desktop", "mobile"],
			threshold: 1,
			routes: [
				{
					path: "/",
					public: true,
					mask: ["time", "canvas"],
					components: { header: "header" },
				},
			],
		},
	};
	const save = () => put(".unbreak/config.json", JSON.stringify(config));
	save();
	const snap = await cli("snapshot", "--trust");
	console.log("script baseline", snap.exitCode, snap.results);
	assert.equal(snap.exitCode, 0);
	const scan = await cli("scan");
	const nav = scan.browser.probes.find(
		(p) => p.method === "navigation portfolio",
	);
	console.log("strict", nav);
	assert.equal(nav.ok, false);
	async function session(flags, fn) {
		const c = new Client({ name: "portfolio", version: "1" });
		try {
			await c.connect(
				new StdioClientTransport({
					command: process.execPath,
					args: [bin, "mcp", "--root", root, ...flags],
					cwd: root,
					env,
				}),
			);
			await fn(async (name, args = {}) => {
				const r = await c.callTool(
					{ name, arguments: args },
					{},
					{ timeout: 180000 },
				);
				console.log(
					name,
					r.structuredContent?.error ??
						r.structuredContent?.diagnostics ??
						r.structuredContent?.exitCode ??
						r.content[0]?.text?.slice(0, 100),
				);
				return r;
			});
		} finally {
			await c.close();
		}
	}
	await session([], async (call) => {
		await call("report");
		await call("verify");
	});
	await session(["--browser", "--trust"], async (call) => {
		const r = await call("verify");
		await call("report");
		if (!old)
			assert.equal(r.structuredContent.diagnostics[0].code, "browser_baseline");
	});
	if (!old) flow.allowTrailingSlash = true;
	else flow.to = config.browser.routes[1].path = "/work/";
	save();
	const functional = await cli("snapshot", "--trust", "--browser");
	assert.equal(functional.exitCode, 0);
	assert.equal(
		functional.browser.probes.find((p) => p.method === "navigation portfolio")
			.ok,
		true,
	);
	await session(["--trust", "--browser"], async (call) => {
		const match = await call("verify", { baseline: functional.baseline });
		assert.equal(match.structuredContent.exitCode, 0);
		assert.equal(match.structuredContent.baseline, functional.baseline);
	});
	const flags = ["--trust", "--browser", "--visual"];
	const base = await cli("snapshot", ...flags);
	console.log("full baseline", base.exitCode, base.findings);
	assert.equal(base.exitCode, 0);
	change = true;
	const checked = await cli("check", ...flags);
	const metrics = checked.visual.items.map((i) => [
		i.shot.component,
		i.changed,
		i.percent,
		i.review,
	]);
	console.log("comparison", checked.exitCode, metrics);
	const html = (
		await run(process.execPath, [bin, "report", "--html"])
	).stdout.trim();
	console.log("HTML bytes", statSync(join(root, html)).size);
	assert(metrics.some((i) => i[1] > 0 && !i[3]));
	assert(metrics.some((i) => i[0] === "header" && i[3]));
	const page = metrics.find((i) => i[0] === "page");
	assert(
		readFileSync(join(root, html), "utf8").includes(
			`${page[1]} changed pixels`,
		),
	);
	assert(
		(await run(process.execPath, [bin, "visual", "diff"])).stdout.includes(
			`${page[1]} pixels`,
		),
	);
	assert.equal(checked.exitCode, 0);
	await session(["--trust", "--browser"], async (call) => {
		await call("report");
		const r = await call("verify", { baseline: base.baseline });
		assert.equal(r.structuredContent.baseline, base.baseline);
		assert.equal(r.structuredContent.exitCode, 2);
		if (!old)
			assert.equal(r.structuredContent.diagnostics[0].code, "visual_omitted");
		await call("regressions");
	});
} finally {
	server.close();
	rmSync(root, { recursive: true, force: true, maxRetries: 10 });
}
