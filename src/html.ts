import { basename } from "node:path";
import { group } from "./groups.js";
import { decode } from "./pixels.js";
import { label } from "./profiles.js";
import type { Report } from "./report.js";
import { image } from "./store.js";
export const escapeHTML = (value: unknown) =>
	String(value)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
function figure(label: string, id?: string) {
	if (!id)
		return `<figure><figcaption>${label}</figcaption>Unavailable</figure>`;
	const bytes = image(id);
	decode(bytes);
	return `<figure><figcaption>${label}</figcaption><img alt="${label}" src="data:image/png;base64,${bytes.toString("base64")}"></figure>`;
}
export function html(r: Report) {
	const groups = group(r);
	const e = escapeHTML,
		items = r.visual?.items ?? [];
	return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>Unbreak • Verification</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:4vw;max-width:1480px;background:#f6f6f4;color:#232426;font:16px/1.55 system-ui;overflow-wrap:anywhere}
header,section{margin:28px 0}h1{font-size:clamp(28px,5vw,54px);letter-spacing:-.045em;margin:.4em 0}h2{font-size:21px;margin:24px 0 10px}small,figcaption{color:#585c61;font-size:13px}article,details{background:white;border:1px solid #ddd;border-radius:10px;padding:16px;margin:10px 0}
summary{cursor:pointer;font-weight:600}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}figure{margin:0}img{display:block;width:100%;height:auto;margin-top:7px;border:1px solid #eee}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}b{font-size:24px;display:block} @media(max-width:720px){.grid{grid-template-columns:1fr}}
</style>
<header><strong>Unbreak</strong>　 /　 ${e(r.command)}<h1>${e(basename(process.cwd()))}</h1><small>${e(r.time)} · Exit ${e(r.exitCode)} · ${e(r.baseline ?? r.visual?.name ?? "Local verification")}</small><p>${e(label(r))}</p></header>
<div class="grid"><article><b>${r.findings.filter((f) => f.classification === "verified").length}</b>Verified failures</article><article><b>${r.findings.filter((f) => f.classification === "unverified").length}</b>Incomplete checks</article><article><b>${items.filter((i) => i.review).length} / ${items.length}</b>Images needing review</article></div>
<section><h2>Finding groups</h2>${groups.map((g) => `<div>${e(g.id)} · ${e(g.severity)} · ${e(g.classification)} · ${e(g.method)} × ${e(g.count)}</div>`).join("")}
${r.coverage ? `<p>Test coverage · ${e(JSON.stringify(r.coverage))}</p>` : ""}
<h2>Verification</h2>${r.results.map((s) => e(`${s.script} · ${s.state} · ${s.code}`)).join("<br>")}
${r.browser?.pages.map((p) => `<div>${e(`${p.path} · HTTP ${p.status}`)}</div>`).join("") ?? ""}
${r.findings.map((f) => `<details><summary>${e(f.severity)} · ${e(f.classification)} · ${e(f.route)} · ${e(f.method)}</summary><small>Group ${e(f.groupId)} · Finding ${e(f.id)}</small><p>Expected　${e(f.expected)}<br>Observed　${e(f.actual)}</p><small>${e(f.evidence)}</small></details>`).join("") || "<p>No findings recorded.</p>"}</section>
<h2>Visual comparisons</h2>${items
		.map(
			(
				i,
			) => `<article><strong>${e(i.shot.path)} · ${e(i.shot.component)} · ${e(i.shot.view.name)}　${e(i.shot.view.width)} × ${e(i.shot.view.height)}</strong>
<p>${i.review ? "Review requested" : i.before ? "Within tolerance" : "Baseline"} · ${e(i.changed ?? "—")} changed pixels · ${e(i.percent?.toFixed(4) ?? "—")}% · threshold ${e(i.threshold)}%</p>
<div class="grid">${figure("Baseline", i.before ?? i.shot.png)}${figure("Current", i.shot.png)}${figure("Difference", i.diff)}</div>
<details><summary>Measurement details</summary><pre>${e(JSON.stringify({ key: i.shot.key, structure: i.structure, regions: i.regions }, null, 2))}</pre></details></article>`,
		)
		.join("")}</html>`;
}
