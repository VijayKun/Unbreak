import { execFile } from "node:child_process";
import { createServer } from "node:http";
import {
	mkdtempSync,
	mkdirSync,
	readFileSync,
	writeFileSync,
	statSync,
	readdirSync,
	rmSync,
} from "node:fs";
import { join, dirname, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { cpus, release } from "node:os";
import assert from "node:assert/strict";
const root = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(root, f), "utf8");
const command = promisify(execFile);
const environment = {
	...process.env,
	NEXT_TELEMETRY_DISABLED: "1",
	CI: "true",
};
const kinds = process.argv.slice(2).filter((arg) => arg !== "--example");
for (const kind of kinds.length ? kinds : ["static", "react", "next"]) {
	assert(["static", "react", "next"].includes(kind));
	const cwd = mkdtempSync(join(root, `run-${kind}-`));
	const file = (f) => join(cwd, f);
	const put = (f, data) => {
		mkdirSync(dirname(file(f)), { recursive: true });
		writeFileSync(file(f), data);
	};
	const opts = { cwd, env: environment, timeout: 200000, maxBuffer: 4000000 };
	let scenario = "clean";
	const results = {
		kind,
		os: `${process.platform} ${release()}`,
		cpu: cpus()[0].model,
		node: process.version,
		times: {},
		matrix: [],
	};
	const server = createServer((req, res) => {
		const url = new URL(req.url, "http://localhost");
		if (url.pathname.startsWith("/api/")) {
			res.setHeader("content-type", "application/json");
			if (url.pathname === "/api/health" && scenario === "api")
				res.statusCode = 503;
			return res.end(JSON.stringify({ scenario }));
		}
		const path =
			url.pathname === "/"
				? "index.html"
				: url.pathname === "/details"
					? kind === "react"
						? "index.html"
						: "details.html"
					: url.pathname.slice(1);
		if (
			!/^[a-zA-Z0-9_./@-]+$/.test(path) ||
			path.includes("..") ||
			path.startsWith("/")
		) {
			res.writeHead(404);
			return res.end();
		}
		try {
			const data = readFileSync(file(`out/${path}`));
			res.setHeader(
				"content-type",
				{
					".js": "application/javascript",
					".css": "text/css",
					".html": "text/html",
				}[extname(path)] ?? "application/octet-stream",
			);
			res.end(data);
		} catch {
			res.writeHead(404);
			res.end();
		}
	});
	async function cli(label, ...args) {
		const start = performance.now();
		let output,
			code = 0;
		try {
			output = (
				await command(
					process.execPath,
					[resolve(root, "../dist/cli.js"), ...args],
					opts,
				)
			).stdout;
		} catch (e) {
			code = e.code;
			output = e.stdout;
			if (code !== 1)
				throw Error(`${label} failed ${output || e.stderr || e.message}`);
		}
		const ms = Math.round(performance.now() - start);
		console.log(kind, label, ms, "ms", code);
		if (!label.startsWith("case ")) results.times[label] = ms;
		if (!args.includes("--json")) {
			assert.equal(code, 0);
			return output.trim();
		}
		const data = JSON.parse(output);
		if (!label.startsWith("case "))
			assert.equal(code, 0, JSON.stringify(data.findings));
		return { data, ms, code };
	}
	try {
		await command("git", ["init", "--quiet"], opts);
		put(".gitignore", "out/\n.next/\n.unbreak/\n");
		put("policy.txt", "original");
		put("preflight.cjs", "module.exports = true");
		const build =
			kind === "next"
				? "node ../node_modules/next/dist/bin/next build --webpack"
				: "node build.cjs";
		put(
			"package.json",
			JSON.stringify({
				name: "reading-room",
				private: true,
				scripts: {
					build: `node preflight.cjs && ${build}`,
					test: "node --check preflight.cjs",
				},
			}),
		);
		put("theme.css", read("theme.css"));
		if (kind === "next") {
			put(
				"next.config.js",
				'module.exports={output:"export",experimental:{cpus:2}}',
			);
			put(
				"app/layout.jsx",
				'import "../theme.css";export default function Layout({children}){return <html lang="en"><body>{children}</body></html>}',
			);
			put("app/Library.jsx", read("App.jsx"));
			put(
				"app/page.jsx",
				'import Library from "./Library";export default function Page(){return <Library/>}',
			);
			put(
				"app/details/page.jsx",
				'import Library from "../Library";export default function Page(){return <Library details/>}',
			);
		} else {
			if (kind === "react") {
				put("App.jsx", read("App.jsx"));
				put(
					"index.jsx",
					'import React from "react";import {createRoot} from "react-dom/client";import Library from "./App";createRoot(document.getElementById("app")).render(<Library details={location.pathname==="/details"}/>)',
				);
				put(
					"index.html",
					'<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/theme.css"><div id="app"></div><script src="/app.js"></script>',
				);
			} else put("index.html", read("static.html"));
			put(
				"build.cjs",
				'const fs=require("node:fs");fs.mkdirSync("out",{recursive:true});for(const f of ["index.html","theme.css"])fs.copyFileSync(f,"out/"+f);' +
					(kind === "react"
						? 'require("esbuild").buildSync({entryPoints:["index.jsx"],jsx:"automatic",bundle:true,minify:true,outfile:"out/app.js"})'
						: 'fs.copyFileSync("index.html","out/details.html")'),
			);
		}
		await cli("init", "init");
		await cli("protect", "protect", "add", "policy.txt");
		const write = (cfg) => put(".unbreak/config.json", JSON.stringify(cfg));
		const cfg = JSON.parse(readFileSync(file(".unbreak/config.json")));
		cfg.timeoutMs = 150000;
		write(cfg);
		const core = await cli("snapshot", "snapshot", "--trust", "--json");
		const paths = Object.keys(
			JSON.parse(readFileSync(file(`.unbreak/${core.data.baseline}.json`)))
				.files,
		);
		results.files = paths.length;
		results.bytes = paths.reduce((n, f) => n + statSync(file(f)).size, 0);
		await cli("core", "check", "--trust", "--json");
		const test = async (name, want, args) => {
			scenario = name;
			const { data, ms, code } = await cli(`case ${name}`, ...args, "--json");
			const signals = new Set(
				data.findings
					.filter((f) => f.classification === "verified")
					.map((f) => f.method),
			);
			for (const i of data.visual?.items ?? [])
				if (i.review) {
					const keys = i.structure.join(" ");
					if (keys.includes("fontSize")) signals.add("type");
					if (keys.includes("horizontalOverflow")) signals.add("overflow");
					if (keys.includes(".x:")) signals.add("shift");
					if (!i.structure.length) signals.add("pixels");
				}
			if (data.findings.some((f) => f.classification === "unverified"))
				signals.add("incomplete");
			const fp = [...signals].filter((s) => s !== want);
			const fn = want !== "none" && !signals.has(want);
			if (code !== (want === "none" || args[0] === "visual" ? 0 : 1))
				fp.push("unexpected exit");
			const row = {
				name,
				want,
				actual: [...signals].join(", ") || "none",
				fp: fp.length,
				fn: Number(fn),
				ms,
				code,
				warnings: data.findings.filter(
					(f) =>
						f.classification === "suspected" && !f.method.startsWith("visual"),
				).length,
			};
			results.matrix.push(row);
			if (name === "type") {
				results.example = data.visual.items.map((i) => [
					i.shot.view.name,
					i.changed,
					i.percent,
				]);
				if (kind === "static" && process.argv.includes("--example")) {
					const html = await cli("example", "report", "--html");
					writeFileSync(join(root, "example.html"), readFileSync(file(html)), {
						flag: "wx",
					});
				}
			}
			console.log(row.name, row.actual);
			scenario = "clean";
		};
		put("preflight.cjs", 'throw Error("invalid build configuration")');
		await test("build", "build", ["check", "--trust"]);
		put("preflight.cjs", "module.exports = true");
		await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
		cfg.checks = ["test"];
		cfg.browser = {
			origin: `http://127.0.0.1:${server.address().port}`,
			timeoutMs: 12000,
			routes: [
				{ path: "/", required: [{ role: "button", name: "Save article" }] },
				{ path: "/details" },
			],
			apis: ["/api/health"],
			flows: [
				{ name: "collection", from: "/", link: "Collection", to: "/details" },
				{ name: "email", from: "/", invalid: "Email" },
			],
		};
		cfg.visual = {
			views: ["desktop", "mobile"],
			routes: [{ path: "/", public: true, ready: "button", mask: ["time"] }],
		};
		write(cfg);
		await cli("browser", "scan", "--json");
		await cli(
			"functional baseline",
			"snapshot",
			"--trust",
			"--browser",
			"--json",
		);
		const browser = ["check", "--trust", "--browser"];
		put("policy.txt", "modified");
		await test("protected", "protected file", browser);
		put("policy.txt", "original");
		for (const [key, want] of Object.entries({
			removed: "required",
			link: "navigation collection",
			api: "API GET",
			exception: "exception",
			copy: "none",
			delay: "none",
		}))
			await test(key, want, browser);
		await cli(
			"combined baseline",
			"snapshot",
			"--browser",
			"--visual",
			"--trust",
			"--json",
		);
		function storage() {
			const dir = file(".unbreak/visual");
			return readdirSync(dir)
				.filter((p) => p.endsWith(".png"))
				.reduce((n, p) => n + statSync(join(dir, p)).size, 0);
		}
		results.baselinePNG = storage();
		await cli("visual", "visual", "check", "--json");
		const combined = await cli(
			"combined",
			"check",
			"--visual",
			"--browser",
			"--trust",
			"--json",
		);
		assert(
			!combined.data.visual.items.some((i) => i.review),
			"unexpected clean visual review",
		);
		await cli("html", "report", "--html");
		for (const name of ["type", "shift", "overflow", "timestamp"])
			await test(name, name === "timestamp" ? "none" : name, [
				"visual",
				"check",
			]);
		results.totalPNG = storage();
		console.log("RESULT", JSON.stringify(results));
		if (results.matrix.some((row) => row.fp || row.fn)) process.exitCode = 1;
	} finally {
		server.close();
		server.closeAllConnections();
		if (dirname(cwd) === root && cwd.startsWith(join(root, `run-${kind}-`)))
			rmSync(cwd, { recursive: true, force: true, maxRetries: 8 });
	}
}
