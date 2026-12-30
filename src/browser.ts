import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import spawn from "cross-spawn";
import type { Page } from "playwright";

const version = "1.66.1";

export { version as playwrightVersion };

const cache = join(homedir(), ".cache", "unbreak", `playwright-${version}`);
function runtime() {
	for (const req of [
		createRequire(import.meta.url),
		createRequire(join(cache, "loader.js")),
	]) {
		try {
			if (req("playwright/package.json").version === version) return req;
		} catch {}
	}
}
export function install() {
	const options = {
		stdio: "inherit" as const,
		env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_GC: "1" },
	};
	if (!runtime()) {
		mkdirSync(cache, { recursive: true });
		// npm 11 rejects the inherited exec-only allow list for local installs.
		// Keep all other npm policy settings and unconditionally disable hooks.
		const env = { ...options.env } as NodeJS.ProcessEnv;
		for (const key of Object.keys(env))
			if (/^npm_config_allow[_-]scripts$/i.test(key)) delete env[key];
		if (
			spawn.sync(
				"npm",
				[
					"install",
					"--ignore-scripts",
					"--no-audit",
					"--no-fund",
					"--prefix",
					cache,
					`playwright@${version}`,
				],
				{ ...options, env, cwd: cache },
			).status !== 0
		)
			throw Error(
				"Cannot install optional Playwright package. Check npm access and policy, then retry unbreak browser install.",
			);
	}
	const req = runtime();
	if (
		!req ||
		spawn.sync(
			process.execPath,
			[
				join(req.resolve("playwright/package.json"), "..", "cli.js"),
				"install",
				"chromium",
				"--only-shell",
			],
			options,
		).status !== 0
	)
		throw Error(
			"Browser installation failed. Check Chromium download access and cache permissions, then retry unbreak browser install.",
		);
}
const roles = [
	"link",
	"button",
	"textbox",
	"combobox",
	"checkbox",
	"radio",
	"searchbox",
	"spinbutton",
	"switch",
	"slider",
	"tab",
	"menuitem",
	"listbox",
] as const;
type Role = (typeof roles)[number];
type Required = { role: Role; name: string } | { testId: string };
export type Flow =
	| {
			name: string;
			from: string;
			link: string;
			to: string;
			allowTrailingSlash?: boolean;
	  }
	| { name: string; from: string; invalid: string };
export type Interaction = {
	from: string;
	role: "button" | "link" | "tab" | "menuitem";
	name: string;
	visible?: string;
	to?: string;
};
export type Visit = {
	session?: { browser?: import("playwright").Browser };
	signal?: AbortSignal;
	viewport?: { width: number; height: number };
	interact?: boolean;
	inspect?: (page: Page, path: string) => Promise<void>;
};
export type Site = {
	interactions?: Interaction[];
	origin: string;
	routes: { path: string; required?: Required[]; title?: string }[];
	apis?: string[];
	flows?: Flow[];
	timeoutMs?: number;
};
const safe = (s: string) =>
	typeof s === "string" &&
	s.length > 0 &&
	s.length <= 100 &&
	!/\p{Cc}/u.test(s);
const unsafeAction =
	/(?:^|[/_.-])(?:delete|destroy|remove|pay|purchase|checkout|logout|signout|unsubscribe|transfer)(?:$|[/_.-])/i;
const pathOK = (s: string) =>
	safe(s) &&
	/^\/(?!\/)[\w./-]*$/.test(s) &&
	!unsafeAction.test(s) &&
	!s.split("/").some((x) => x === ".." || x === ".");
// Only a single terminal slash on an otherwise identical configured URL may differ.
export function matchesLink(
	href: string,
	expected: string,
	path: string,
	allow = false,
) {
	if (href === expected) return true;
	if (!allow || path === "/" || path.endsWith("//")) return false;
	return href === (path.endsWith("/") ? expected.slice(0, -1) : `${expected}/`);
}
export function validateSite(s: Site) {
	const fail = () => {
		throw Error(
			"Invalid browser configuration. Use an HTTP(S) origin, static paths, roles and named flows.",
		);
	};
	let url: URL;
	try {
		url = new URL(s.origin);
	} catch {
		return fail();
	}
	if (
		!["http:", "https:"].includes(url.protocol) ||
		url.origin !== s.origin ||
		!Array.isArray(s.routes) ||
		!s.routes.length ||
		s.routes.length > 20
	)
		fail();
	const paths = new Set(s.routes.map((r) => r.path));
	if (paths.size !== s.routes.length) fail();
	for (const r of s.routes) {
		if (
			!pathOK(r.path) ||
			(r.title !== undefined && !safe(r.title)) ||
			(r.required && (!Array.isArray(r.required) || r.required.length > 20))
		)
			fail();
		for (const e of r.required ?? [])
			if (
				"testId" in e
					? Object.keys(e).length !== 1 || !safe(e.testId)
					: Object.keys(e).length !== 2 ||
						!roles.includes(e.role) ||
						!safe(e.name)
			)
				fail();
	}
	const { apis = [], flows = [], timeoutMs = 8000 } = s;
	if (
		!Number.isInteger(timeoutMs) ||
		timeoutMs < 500 ||
		timeoutMs > 30000 ||
		!Array.isArray(apis) ||
		apis.length > 20 ||
		!apis.every(pathOK) ||
		!Array.isArray(flows) ||
		flows.length > 20 ||
		new Set(flows.map((f) => f.name)).size !== flows.length
	)
		fail();
	for (const f of flows)
		if (
			Object.keys(f).length !==
				("invalid" in f ? 3 : "allowTrailingSlash" in f ? 5 : 4) ||
			("allowTrailingSlash" in f &&
				("invalid" in f || typeof f.allowTrailingSlash !== "boolean")) ||
			!safe(f.name) ||
			!paths.has(f.from) ||
			("invalid" in f
				? !safe(f.invalid) || "link" in f
				: !safe(f.link) || !paths.has(f.to))
		)
			fail();
	if (s.interactions !== undefined) {
		if (!Array.isArray(s.interactions) || s.interactions.length > 10) fail();
		for (const i of s.interactions) {
			if (
				!paths.has(i.from) ||
				!["button", "link", "tab", "menuitem"].includes(i.role) ||
				!safe(i.name) ||
				/pay|delete|remove|submit|purchase|order|buy|save|logout|sign out|transfer|destroy|confirm/i.test(
					i.name,
				) ||
				(!i.visible && !i.to) ||
				(i.visible !== undefined && !safe(i.visible)) ||
				(i.to !== undefined && !paths.has(i.to))
			)
				fail();
		}
	}
	return s;
}
export function authorize(s: Site, remote?: string) {
	validateSite(s);
	const u = new URL(s.origin);
	if (
		!["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) &&
		remote !== s.origin
	)
		throw Error(
			"Remote origin requires explicit --allow-origin <exact-origin>",
		);
}
const fingerprint = (value: string) =>
	createHash("sha256").update(value).digest("hex").slice(0, 24);
export type Probe = {
	route: string;
	method: string;
	expected: string;
	actual: string;
	ok: boolean;
	suspected?: boolean;
	unknown?: boolean;
};
export type Capture = {
	scope: string;
	probes: Probe[];
	pages: {
		path: string;
		status: number | null;
		loaded: boolean;
		title: string;
		elements: { role: string; name: string }[];
		consoleErrors: string[];
		exceptions: string[];
		failedRequests: string[];
	}[];
};
export async function capture(
	site: Site,
	remote?: string,
	onlyFlows = false,
	visit: Visit = {},
) {
	authorize(site, remote);
	if (site.interactions?.length && !visit.interact)
		throw Error("Review configured interactions and pass --interact");
	const req = runtime();
	if (!req)
		throw Error(
			"Playwright is optional. Run unbreak browser install once before browser verification.",
		);
	const { chromium } = req("playwright") as typeof import("playwright");
	visit.signal?.throwIfAborted();
	const browser =
		visit.session?.browser ??
		(await chromium.launch({ timeout: 20000 }).catch(() => {
			throw Error("Chromium unavailable. Run unbreak browser install");
		}));
	if (visit.session) visit.session.browser = browser;
	const cancel = () => {
		void browser.close().catch(() => {});
	};
	visit.signal?.addEventListener("abort", cancel, { once: true });
	if (visit.signal?.aborted) cancel();

	const timeout = site.timeoutMs ?? 8000;
	const out: Capture = {
		scope: fingerprint(JSON.stringify(site)),
		pages: [],
		probes: [],
	};
	const probe = (
		route: string,
		method: string,
		expected: string,
		actual: string,
		ok: boolean,
		suspected = false,
		unknown = false,
	) =>
		out.probes.push({
			route,
			method,
			expected,
			actual,
			ok,
			suspected,
			unknown,
		});
	const url = (path: string) => site.origin + path;
	const flows = site.flows ?? [];
	let active = 0;
	const queue: Array<() => void> = [];
	async function limited<T>(request: () => Promise<T>) {
		if (active >= 6) await new Promise<void>((resolve) => queue.push(resolve));
		else active++;
		try {
			return await request();
		} finally {
			const next = queue.shift();
			if (next) next();
			else active--;
		}
	}
	try {
		for (const route of site.routes) {
			const path = route.path;
			const checks = flows.filter((f) => f.from === path);
			const interactions =
				site.interactions?.filter((i) => i.from === path) ?? [];
			if (onlyFlows && !checks.length && !interactions.length) continue;
			const context = await browser.newContext({
				viewport: visit.viewport,
				deviceScaleFactor: 1,
				reducedMotion: visit.inspect ? "reduce" : "no-preference",
				serviceWorkers: "block",
				acceptDownloads: false,
			});
			context.setDefaultTimeout(timeout);
			const page = await context.newPage();
			const record: Capture["pages"][number] = {
				path,
				status: null,
				loaded: false,
				title: "",
				elements: [],
				consoleErrors: [],
				exceptions: [],
				failedRequests: [],
			};
			out.pages.push(record);
			let destination = "",
				acting = false;
			let requests = 0,
				redirect = false;
			const add = (list: string[], key: string) => {
				if (list.length < 100) list.push(key);
			};
			page.on("console", (m) => {
				if (m.type() === "error")
					add(record.consoleErrors, fingerprint(m.text()));
			});
			page.on("pageerror", (e) =>
				add(record.exceptions, fingerprint(e.message)),
			);
			page.on("requestfailed", (r) =>
				add(record.failedRequests, `${r.resourceType()} failed`),
			);
			page.on("response", (r) => {
				if (r.status() >= 400)
					add(
						record.failedRequests,
						`${r.request().resourceType()} HTTP ${r.status()}`,
					);
			});
			await context.routeWebSocket("**/*", (ws) => ws.close());
			await context.route("**/*", async (handler) => {
				const r = handler.request();
				try {
					const target = new URL(r.url());
					const main =
						r.isNavigationRequest() && r.frame() === page.mainFrame();
					if (
						++requests > 100 ||
						target.origin !== site.origin ||
						unsafeAction.test(decodeURIComponent(target.pathname)) ||
						target.username ||
						target.password ||
						!["GET", "HEAD"].includes(r.method()) ||
						(acting &&
							!["document", "stylesheet", "font", "image", "script"].includes(
								r.resourceType(),
							)) ||
						(r.isNavigationRequest() &&
							r.url() !== (acting ? destination : url(path)))
					) {
						if (main) redirect = true;
						return await handler.abort();
					}
					const response = await limited(() =>
						handler.fetch({ maxRedirects: 0, timeout }),
					);
					try {
						if (
							response.status() >= 300 &&
							response.status() < 400 &&
							response.status() !== 304
						) {
							if (main) {
								redirect = true;
								record.status = response.status();
							}
							return await handler.fulfill({ status: 409, body: "" });
						}
						await handler.fulfill({ response });
					} finally {
						await response.dispose();
					}
				} catch {
					await handler.abort().catch(() => {});
				}
			});
			const timer = setTimeout(() => {
				void context.close().catch(() => {});
			}, timeout);
			try {
				const response = await page.goto(url(path), {
					waitUntil: "load",
					timeout,
				});
				await page.waitForTimeout(150);
				record.status ??= response?.status() ?? null;
				redirect ||= page.url() !== url(path);
				record.loaded = !!response?.ok() && !redirect;
				if (!redirect)
					probe(
						path,
						"route",
						"HTTP 2xx",
						`HTTP ${record.status}`,
						record.loaded,
					);
				probe(
					path,
					"redirect",
					"configured URL",
					redirect ? "unexpected redirect" : "configured URL",
					!redirect,
				);
				if (record.loaded) {
					// Give hydration a shared grace period rather than multiplying delays by control count.
					await Promise.all(
						(route.required ?? []).map(async (e) => {
							const loc =
								"testId" in e
									? page.getByTestId(e.testId)
									: page.getByRole(e.role, { name: e.name, exact: true });
							await loc
								.filter({ visible: true })
								.first()
								.waitFor({
									state: "visible",
									timeout: Math.min(1200, Math.floor(timeout / 3)),
								})
								.catch(() => {});
						}),
					);
					await visit.inspect?.(page, path);
					const title = await page.title();
					record.title = route.title === title ? title : fingerprint(title);
					if (route.title)
						probe(
							path,
							"title",
							route.title,
							title === route.title ? "matched" : "different title",
							title === route.title,
						);
					for (const e of route.required ?? []) {
						const loc =
							"testId" in e
								? page.getByTestId(e.testId)
								: page.getByRole(e.role, { name: e.name, exact: true });
						const visible = await loc
							.filter({ visible: true })
							.first()
							.isVisible();
						probe(
							path,
							"required",
							"testId" in e ? `testId ${e.testId}` : `${e.role} ${e.name}`,
							visible ? "visible" : "missing",
							visible,
						);
					}
					await inventory(page, record, route.required ?? []);
					for (const f of checks) {
						if ("invalid" in f) {
							const field = page.getByLabel(f.invalid, { exact: true });
							const invalid =
								(await field.count()) === 1 &&
								(await field.evaluate((el) => el.matches(":invalid")));
							probe(
								path,
								`validation ${f.name}`,
								`invalid field ${f.invalid}`,
								invalid ? "invalid" : "missing or valid",
								invalid,
							);
						} else {
							const link = page.getByRole("link", {
								name: f.link,
								exact: true,
							});
							const href =
								(await link.count()) === 1 && (await link.isVisible())
									? await link.evaluate((el) => (el as HTMLAnchorElement).href)
									: "";
							const matches = matchesLink(
								href,
								url(f.to),
								f.to,
								f.allowTrailingSlash,
							);
							const res = matches
								? await context.request
										.get(href, { maxRedirects: 0, timeout })
										.catch(() => null)
								: null;
							probe(
								path,
								`navigation ${f.name}`,
								f.to,
								matches
									? `HTTP ${res?.status() ?? "unavailable"}`
									: "missing or wrong destination",
								!!res?.ok(),
								false,
								!!matches && !res,
							);
						}
					}
					for (const i of interactions) {
						const control = page.getByRole(i.role, {
							name: i.name,
							exact: true,
						});
						const target = i.visible ? page.getByTestId(i.visible) : undefined;
						destination = i.to ? url(i.to) : "";
						acting = true;
						let passed = false;
						try {
							const allowed =
								(await control.count()) === 1 &&
								(await control.evaluate(
									(el, dest) =>
										!el.closest(
											"form,[form],[download],[contenteditable=true]",
										) &&
										(!el.closest("a") || el.closest("a")?.href === dest),
									destination,
								));
							if (allowed && (!target || !(await target.isVisible()))) {
								await control.click({ timeout: Math.min(timeout, 1500) });
								if (target)
									await target.waitFor({ state: "visible", timeout: 1500 });
								if (destination)
									await page.waitForURL(destination, { timeout: 1500 });
								passed = !redirect && page.url() === (destination || url(path));
							}
						} catch {
							passed = false;
						}
						probe(
							path,
							`interaction ${i.name}`,
							[i.to, i.visible].filter(Boolean).join(" + "),
							passed ? "matched" : "blocked or expectation unmet",
							passed,
							false,
							page.isClosed(),
						);
					}
				}
			} catch {
				probe(
					path,
					"load",
					"completed within budget",
					"unavailable or timed out",
					false,
					true,
					true,
				);
			} finally {
				clearTimeout(timer);
				await context.close().catch(() => {});
			}
			for (const [method, items] of [
				["console", record.consoleErrors],
				["exception", record.exceptions],
				["network", record.failedRequests],
			] as const) {
				for (const item of new Set(items))
					probe(
						path,
						method,
						`no ${item}`,
						`${item} x${items.filter((x) => x === item).length}`,
						false,
						method !== "exception",
					);
			}
		}
		if (!onlyFlows)
			for (const path of site.apis ?? []) {
				const api = await browser.newContext();
				try {
					const res = await api.request
						.get(url(path), { timeout, maxRedirects: 0 })
						.catch(() => null);
					probe(
						path,
						"API GET",
						"HTTP 2xx",
						res ? `HTTP ${res.status()}` : "unavailable",
						!!res?.ok(),
						false,
						!res,
					);
				} finally {
					await api.close();
				}
			}
		return out;
	} finally {
		visit.signal?.removeEventListener("abort", cancel);
		if (!visit.session) await browser.close();
	}
}
async function inventory(
	page: Page,
	record: Capture["pages"][number],
	required: Required[],
) {
	for (const role of roles) {
		const elements = page.getByRole(role);
		const count = Math.min(await elements.count(), 60 - record.elements.length);
		for (let i = 0; i < count; i++) {
			const line = (await elements.nth(i).ariaSnapshot()).split("\n")[0];
			const name = line.match(/"((?:[^"\\]|\\.)*)"/)?.[1] ?? "";
			record.elements.push({
				role,
				name: required.some(
					(e) => "name" in e && e.role === role && e.name === name,
				)
					? name
					: fingerprint(name),
			});
		}
	}
}
