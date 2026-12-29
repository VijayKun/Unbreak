import { createHash, randomUUID } from "node:crypto";
import type { Locator, Page } from "playwright";
import { capture, type Site } from "./browser.js";
import { bounds, decode, difference } from "./pixels.js";
import { add, type Report } from "./report.js";
import { commit, image, load, save, selected } from "./store.js";

const presets = {
	desktop: { width: 1440, height: 900 },
	mobile: { width: 390, height: 844 },
	tablet: { width: 768, height: 1024 },
};
type View = { name: string; width: number; height: number; threshold?: number };
type Rule = {
	path: string;
	public: true;
	threshold?: number;
	ready?: string;
	mask?: string[];
	components?: Record<string, string>;
	fullPage?: boolean;
};
export type Visual = {
	routes: Rule[];
	views?: (keyof typeof presets | View)[];
	maxMB?: number;
	threshold?: number;
	sensitivity?: number;
	settleMs?: number;
	mask?: string[];
	fullPage?: boolean;
};
export type Shot = {
	key: string;
	path: string;
	view: View;
	component: string;
	png?: string;
	width: number;
	height: number;
	properties: Record<string, string | number | boolean>;
};
type Item = {
	shot: Shot;
	before?: string;
	diff?: string;
	changed?: number;
	percent?: number;
	threshold: number;
	regions?: { x: number; y: number; width: number; height: number }[];
	structure: string[];
	review: boolean;
};
export type VisualResult = {
	run: string;
	name: string;
	base?: string;
	items: Item[];
};
type Options = {
	name?: string;
	revision?: string;
	allowOrigin?: string;
	interact?: boolean;
};
function range(n: number, min: number, max: number) {
	if (!Number.isFinite(n) || n < min || n > max)
		throw Error("Invalid visual setting");
	return n;
}
export function plan(site: Site, c: Visual) {
	if (
		!c ||
		!Array.isArray(c.routes) ||
		!c.routes.length ||
		c.routes.length > 20 ||
		new Set(c.routes.map((r) => r.path)).size !== c.routes.length
	)
		throw Error("Configure visual.routes with explicit public pages");
	const views = (c.views ?? ["desktop", "mobile", "tablet"]).map((v) =>
		typeof v === "string" ? { ...presets[v], name: v } : v,
	) as View[];
	if (
		!views.length ||
		views.length > 8 ||
		new Set(views.map((v) => v.name)).size !== views.length
	)
		throw Error("Use 1–8 distinct viewports");
	for (const v of views) {
		if (
			typeof v.name !== "string" ||
			!/^[\w-]{1,32}$/.test(v.name) ||
			Object.keys(v).some(
				(k) => !["name", "width", "height", "threshold"].includes(k),
			)
		)
			throw Error("Invalid viewport name");
		bounds(v.width, v.height);
		range(v.threshold ?? 0, 0, 100);
	}
	range(c.threshold ?? 0, 0, 100);
	range(c.sensitivity ?? 0.1, 0, 1);
	range(c.maxMB ?? 256, 1, 4096);
	range(c.settleMs ?? 150, 0, 5000);
	for (const rule of c.routes) {
		if (rule.public !== true || !site.routes.some((r) => r.path === rule.path))
			throw Error(
				"Visual routes require public: true and a matching browser route",
			);
		range(rule.threshold ?? 0, 0, 100);
		if (
			typeof (rule.fullPage ?? false) !== "boolean" ||
			typeof (c.fullPage ?? false) !== "boolean"
		)
			throw Error("Invalid fullPage flag");
		const components = Object.entries(rule.components ?? {});
		if (
			components.length > 10 ||
			components.some(([k]) => k === "page" || !/^[\w-]{1,32}$/.test(k))
		)
			throw Error("Invalid components");
		for (const masks of [rule.mask ?? [], c.mask ?? []])
			if (!Array.isArray(masks) || masks.length > 30)
				throw Error("Invalid masks");
		for (const selector of [
			...(rule.mask ?? []),
			...(c.mask ?? []),
			...components.map(([, v]) => v),
			rule.ready ?? "body",
		])
			if (
				typeof selector !== "string" ||
				!selector.trim() ||
				selector.length > 300
			)
				throw Error("Invalid CSS selector");
	}
	return views;
}
async function props(loc: Locator) {
	if (!(await loc.count())) return { visible: false };
	return loc.first().evaluate((el) => {
		const b = el.getBoundingClientRect(),
			s = getComputedStyle(el);
		return {
			x: Math.round(b.x),
			y: Math.round(b.y),
			width: Math.round(b.width),
			height: Math.round(b.height),
			visible:
				!!el.getClientRects().length &&
				s.visibility === "visible" &&
				s.opacity !== "0",
			fontSize: s.fontSize,
			fontWeight: s.fontWeight,
			color: s.color,
			background: s.backgroundColor,
			overflow: el.scrollWidth > el.clientWidth + 1,
		};
	});
}
async function shoot(
	page: Page,
	site: Site,
	c: Visual,
	rule: Rule,
	view: View,
	shots: Shot[],
) {
	const css = (s: string) => page.locator(`css=${s}`);
	await page.addStyleTag({
		content:
			"*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}",
	});
	await css(rule.ready ?? "body")
		.first()
		.waitFor({ state: "visible" });
	await page.waitForTimeout(c.settleMs ?? 150);
	if (
		!(await page.evaluate(async () => {
			await document.fonts.ready;
			return Array.from(document.fonts).every((f) => f.status !== "error");
		}))
	)
		throw Error("Font loading failed");
	const mandatory = [...(c.mask ?? []), ...(rule.mask ?? [])].map(css);
	for (const loc of mandatory)
		if (!(await loc.count())) throw Error("Configured mask missing");
	const mask = [
		...mandatory,
		css("input,textarea,[contenteditable=true],[data-unbreak-private]"),
	];
	const options = {
		mask,
		maskColor: "#71717a",
		animations: "disabled" as const,
		caret: "hide" as const,
		scale: "css" as const,
	};
	const fullPage = rule.fullPage ?? c.fullPage ?? false;
	const size = await page.evaluate(() => [
		document.documentElement.scrollWidth,
		document.documentElement.scrollHeight,
		innerWidth,
	]);
	if (fullPage) bounds(size[0], size[1]);
	const fields: Shot["properties"] = {
		fullPage,
		horizontalOverflow: size[0] > size[2] + 1,
	};
	for (const e of site.routes.find((r) => r.path === rule.path)?.required ??
		[]) {
		const loc =
			"testId" in e
				? page.getByTestId(e.testId)
				: page.getByRole(e.role, { name: e.name, exact: true });
		for (const [k, v] of Object.entries(await props(loc)))
			fields[`${JSON.stringify(e)}.${k}`] = v;
	}
	for (const [component, selector] of [
		["page", ""],
		...Object.entries(rule.components ?? {}),
	]) {
		const loc = selector ? css(selector) : undefined;
		const properties = loc ? await props(loc) : fields;
		for (const mask of mandatory)
			if (!(await mask.count())) throw Error("Mask missing before capture");
		const key = createHash("sha256")
			.update(JSON.stringify([rule.path, view.name, component]))
			.digest("hex")
			.slice(0, 16);
		const shot: Shot = {
			key,
			path: rule.path,
			view,
			component,
			properties,
			width: 0,
			height: 0,
		};
		if (page.url() !== site.origin + rule.path)
			throw Error("Route changed during capture");
		if (!loc || (await loc.isVisible())) {
			if (loc) {
				const box = await loc.boundingBox();
				if (box) bounds(Math.ceil(box.width), Math.ceil(box.height));
			}
			const bytes = loc
				? await loc.screenshot(options)
				: await page.screenshot({ ...options, fullPage });
			if (page.url() !== site.origin + rule.path)
				throw Error("Route changed during capture");
			const png = decode(bytes);
			shot.width = png.width;
			shot.height = png.height;
			shot.png = save(bytes, (c.maxMB ?? 256) * 1048576);
		}
		shots.push(shot);
	}
}
export async function visual(
	r: Report,
	site: Site,
	c: Visual | undefined,
	o: Options,
	initial: boolean,
	combined = false,
) {
	if (!c) throw Error("Configure visual.routes");
	const views = plan(site, c),
		db = load(),
		name = o.name ?? "default",
		base = selected(db, name, o.revision);
	if (initial && (selected(db, name) || o.revision))
		throw Error(
			"Baseline exists or revision specified. Choose a new --name or use visual approve",
		);
	if (!initial && (!base || base.origin !== site.origin))
		throw Error("Missing visual baseline for this name and origin");
	const shots: Shot[] = [];
	let incomplete = false;
	const run = randomUUID();
	const result: VisualResult = { run, name, base: base?.id, items: [] };
	r.visual = result;
	const routes = site.routes.filter((p) =>
		c.routes.some((rule) => rule.path === p.path),
	);
	const session: { browser?: import("playwright").Browser } = {};
	try {
		for (const [index, view] of views.entries()) {
			const include = combined && index === 0;
			const target = include
				? site
				: { ...site, routes, flows: [], apis: [], interactions: [] };
			const observed = await capture(target, o.allowOrigin, false, {
				session,
				viewport: { width: view.width, height: view.height },
				interact: o.interact,
				inspect: async (page, path) => {
					const rule = c.routes.find((rule) => rule.path === path);
					if (rule) await shoot(page, site, c, rule, view, shots);
				},
			});
			if (include) r.browser = observed;
			for (const p of routes)
				if (
					!shots.some(
						(s) =>
							s.path === p.path && s.view === view && s.component === "page",
					) ||
					observed.probes.some(
						(q) => q.route === p.path && q.method === "load" && !q.ok,
					)
				) {
					incomplete = true;
					add(
						r,
						p.path,
						`visual ${view.name}`,
						"complete screenshot",
						"capture unavailable",
						"Check HTTP status, masks, fonts, readiness, timeout and storage",
						"unverified",
					);
				}
		}
	} finally {
		await session.browser?.close();
	}
	if (
		!incomplete &&
		base &&
		(base.shots.length !== shots.length ||
			shots.some((s) => !base.shots.some((old) => old.key === s.key)))
	)
		throw Error("Visual scope changed. Capture a new named baseline");
	for (const shot of shots) {
		const old = base?.shots.find((s) => s.key === shot.key);
		const threshold =
			c.routes.find((p) => p.path === shot.path)?.threshold ??
			shot.view.threshold ??
			c.threshold ??
			0.1;
		const item: Item = { shot, threshold, structure: [], review: false };
		result.items.push(item);
		if (!old) {
			if (!shot.png)
				add(
					r,
					shot.path,
					`visual ${shot.view.name}`,
					shot.component,
					"missing",
					"Cannot establish component baseline",
					"unverified",
				);
			continue;
		}
		item.before = old.png;
		for (const k of new Set([
			...Object.keys(old.properties),
			...Object.keys(shot.properties),
		]))
			if (old.properties[k] !== shot.properties[k])
				item.structure.push(
					`${k}: ${old.properties[k]} → ${shot.properties[k]}`,
				);
		if (old.png && shot.png) {
			const before = image(old.png);
			const {
				image: bytes,
				changed,
				percent,
				regions,
				resized,
			} = difference(
				before,
				old.png === shot.png ? before : image(shot.png),
				c.sensitivity,
			);
			Object.assign(item, {
				changed,
				percent,
				regions,
				diff: save(bytes, (c.maxMB ?? 256) * 1048576),
				review: percent > threshold || resized,
			});
			if (resized)
				item.structure.push(
					`dimensions ${old.width}×${old.height} → ${shot.width}×${shot.height}`,
				);
		} else item.structure.push("missing component");
		item.review ||= item.structure.length > 0;
		if (item.review)
			add(
				r,
				shot.path,
				`visual ${shot.view.name} ${shot.component}`,
				`≤ ${threshold}% and stable structure`,
				item.percent === undefined ? "missing" : `${item.percent.toFixed(4)}%`,
				[shot.key, ...item.structure].join(" • "),
				"suspected",
			);
	}
	return () => {
		if (initial && !r.exitCode) {
			db.history.push({
				id: run,
				name,
				origin: site.origin,
				time: r.time,
				shots,
			});
		}
		db.last = r;
		commit(db);
	};
}
