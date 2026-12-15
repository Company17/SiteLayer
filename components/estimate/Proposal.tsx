"use client";
import { useMemo, useState } from "react";
import type { Estimate, TradePack } from "@/lib/estimate/types";
import { addDays, calDays, money, pct, price, programme, qtyFmt } from "@/lib/estimate/engine";
import { platform } from "@/lib/estimate/platform";
import { Badge, Field, Num } from "./ui";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function proposalHtml(e: Estimate, pack: TradePack) {
  const pr = price(e);
  const pg = programme(e, pack);
  const p = e.proposal;
  const today = new Date().toLocaleDateString("en-CA", { day: "numeric", month: "long", year: "numeric" });
  const list = (kind: string) => e.scope.filter(s => s.kind === kind && s.text.trim()).map(s => `<li>${esc(s.text)}</li>`).join("");
  const sheets = e.sheets.map(s => esc(s.name)).join(", ");
  let breakdown = "";
  if (p.detail === "sections") {
    breakdown = `<table class="t"><thead><tr><th>Section</th><th class="r">Price</th></tr></thead><tbody>${pr.sections.map(s => `<tr><td>${esc(s.section)}</td><td class="r">${money(s.price)}</td></tr>`).join("")}</tbody></table>`;
  } else if (p.detail === "lines") {
    const k = pr.direct > 0 ? pr.price / pr.direct : 1;
    breakdown = `<table class="t"><thead><tr><th>Item</th><th class="r">Quantity</th><th class="r">Price</th></tr></thead><tbody>${pr.lines.map(l => `<tr><td>${esc(l.name)}</td><td class="r">${esc(qtyFmt(l.qty, l.unit))}</td><td class="r">${money(l.direct * k)}</td></tr>`).join("")}${pr.sub ? `<tr><td>Sub-subcontracts</td><td></td><td class="r">${money(pr.sub * k)}</td></tr>` : ""}</tbody></table>`;
  }
  const prog = p.showProgramme && pg.bars.length ? `<h2>Programme</h2><p>We estimate <b>${pg.weeks.toFixed(1)} weeks</b> on site with a crew of ${e.schedule.crew}, starting ${esc(addDays(e.schedule.start, 0))} and finishing about ${esc(addDays(e.schedule.start, calDays(pg.totalDays, e.schedule.daysPerWeek)))}.</p><table class="t"><thead><tr><th>Phase</th><th class="r">Working days</th></tr></thead><tbody>${pg.bars.map(b => `<tr><td>${esc(b.phase)}</td><td class="r">${b.days}</td></tr>`).join("")}</tbody></table>` : "";
  const sec = (title: string, kind: string) => { const l = list(kind); return l ? `<h2>${title}</h2><ul>${l}</ul>` : ""; };
  return `<div class="prop">
<header><div><div class="co">${esc(p.company || "Your company")}</div><div class="sm">${esc([p.contact, p.phone, p.email].filter(Boolean).join(" · "))}</div></div><div class="sm r">${today}</div></header>
<h1>Proposal: ${esc(pack.short)} works</h1>
<p class="sm">${esc(e.name)}${e.location ? " · " + esc(e.location) : ""}<br/>To: ${esc(e.client || "General contractor")}${e.owner ? " · Owner: " + esc(e.owner) : ""}</p>
<p>${esc(p.intro)}</p>
<div class="price"><div class="sm">Our lump sum price</div><div class="big">${money(pr.price)}</div><div class="sm">Canadian dollars, excluding GST. Valid for ${p.validity} days.</div></div>
${breakdown}
${sec("Inclusions", "inclusion")}${sec("Exclusions", "exclusion")}${sec("Assumptions", "assumption")}${sec("Clarifications", "clarification")}
${prog}
${sheets ? `<h2>Documents priced</h2><p class="sm">${sheets}</p>` : ""}
<h2>Terms</h2><p>${esc(p.terms)}</p>
<p class="sign">Signed for ${esc(p.company || "Your company")}: ______________________ &nbsp; Date: __________</p>
</div>`;
}

export const PROPOSAL_CSS = `.prop{font:14px/1.55 Inter,"Segoe UI",Arial,sans-serif;color:#1B2A41;max-width:760px;margin:0 auto;padding:32px;background:#fff}
.prop header{display:flex;justify-content:space-between;gap:16px;border-bottom:3px solid #1B2A41;padding-bottom:12px;margin-bottom:20px}
.prop .co{font-size:20px;font-weight:700}.prop .sm{font-size:12px;color:#4A5568}.prop .r{text-align:right}
.prop h1{font-size:24px;margin:0 0 4px}.prop h2{font-size:15px;margin:22px 0 6px;border-bottom:1px solid #D9DDE3;padding-bottom:4px}
.prop ul{margin:0;padding-left:20px;list-style:disc}.prop p{margin:8px 0}.prop li{margin:2px 0}
.prop .price{border:2px solid #1B2A41;border-radius:6px;padding:14px 16px;margin:18px 0}.prop .big{font-size:30px;font-weight:700;font-variant-numeric:tabular-nums}
.prop .t{width:100%;border-collapse:collapse;margin:8px 0;font-size:13px}.prop .t th,.prop .t td{border-bottom:1px solid #D9DDE3;padding:5px 4px;text-align:left}.prop .t .r{text-align:right;font-variant-numeric:tabular-nums}
.prop .sign{margin-top:36px}`;

export function internalCsv(e: Estimate) {
  const pr = price(e);
  const q = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const rows = [["Section", "Item", "Qty", "Unit", "Material $/unit", "Labour h/unit", "Material $", "Labour h", "Labour $", "Equipment $", "Direct $"].map(q).join(",")];
  for (const l of pr.lines) rows.push([l.section, l.name, l.qty.toFixed(2), l.unit, l.materialRate, l.labourRate, l.material.toFixed(2), l.hours.toFixed(2), l.labour.toFixed(2), l.equipment.toFixed(2), l.direct.toFixed(2)].map(q).join(","));
  rows.push("");
  for (const [k, v] of [["Direct cost", pr.direct], ["Site overhead", pr.siteOverhead], ["Company overhead", pr.companyOverhead], ["Contingency", pr.contingency], ["Total cost", pr.cost], ["Profit", pr.profit], ["Bonds and insurance", pr.bonds], ["Selling price", pr.price]] as [string, number][])
    rows.push([q(k), q(v.toFixed(2))].join(","));
  rows.push([q("Markup on cost"), q(pct(pr.markupPct))].join(","));
  rows.push([q("Margin on price"), q(pct(pr.marginPct))].join(","));
  return rows.join("\n");
}

export default function ProposalView({ e, pack, set }: { e: Estimate; pack: TradePack; set: (fn: (e: Estimate) => Estimate, undoable?: boolean) => void }) {
  const [signer, setSigner] = useState(e.signoff?.by ?? "");
  const [msg, setMsg] = useState("");
  const pr = useMemo(() => price(e), [e]);
  const html = useMemo(() => proposalHtml(e, pack), [e, pack]);
  const p = e.proposal;
  const setP = (patch: Partial<Estimate["proposal"]>) => set(x => ({ ...x, proposal: { ...x.proposal, ...patch } }));
  const signed = !!e.signoff;
  const blockers = [
    pr.reviewCount ? `${pr.reviewCount} AI takeoff${pr.reviewCount > 1 ? "s" : ""} not yet reviewed` : "",
    !pr.lines.length ? "nothing priced yet" : "",
  ].filter(Boolean);
  const fileBase = (e.name || "proposal").replace(/[^A-Za-z0-9 _.-]/g, "").trim().slice(0, 60) || "proposal";

  const download = async (kind: "html" | "csv") => {
    try {
      if (kind === "html") {
        const doc = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(e.name)} proposal</title><style>body{margin:0;background:#f3f4f6}${PROPOSAL_CSS}@media print{body{background:#fff}.prop{padding:0}}</style></head><body>${html}</body></html>`;
        await platform().saveFile(`${fileBase} proposal.html`, doc, "text/html");
        setMsg("Proposal saved. Open it in a browser and print to PDF.");
      } else {
        await platform().saveFile(`${fileBase} internal estimate.csv`, internalCsv(e), "text/csv");
        setMsg("Internal estimate saved as a spreadsheet file (CSV).");
      }
    } catch { setMsg("The download was cancelled or blocked."); }
  };

  return (
    <div className="p-4 lg:p-6 grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)] max-w-[1400px]">
      <section className="space-y-4 min-w-0">
        <div className="rounded border border-rule bg-paper p-4 space-y-3">
          <h2 className="font-semibold">Your details</h2>
          <Field label="Company"><input className="field" value={p.company} onChange={ev => setP({ company: ev.target.value })} /></Field>
          <Field label="Contact name"><input className="field" value={p.contact} onChange={ev => setP({ contact: ev.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Phone"><input className="field" value={p.phone} onChange={ev => setP({ phone: ev.target.value })} /></Field>
            <Field label="Email"><input className="field" value={p.email} onChange={ev => setP({ email: ev.target.value })} /></Field>
          </div>
        </div>
        <div className="rounded border border-rule bg-paper p-4 space-y-3">
          <h2 className="font-semibold">What the general contractor sees</h2>
          <Field label="Price breakdown">
            <select className="field" value={p.detail} onChange={ev => setP({ detail: ev.target.value as typeof p.detail })}>
              <option value="lump">Lump sum only</option><option value="sections">By section</option><option value="lines">By item, with quantities</option>
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.showProgramme} onChange={ev => setP({ showProgramme: ev.target.checked })} /> Include the programme</label>
          <Field label="Valid for (days)"><Num className="w-full" value={p.validity} min={1} onChange={n => setP({ validity: Math.round(n) })} /></Field>
          <Field label="Opening paragraph"><textarea className="field min-h-[80px]" value={p.intro} onChange={ev => setP({ intro: ev.target.value })} /></Field>
          <Field label="Terms"><textarea className="field min-h-[60px]" value={p.terms} onChange={ev => setP({ terms: ev.target.value })} /></Field>
          <p className="text-xs text-inkSoft">Your margin sheet never appears in the proposal. Overheads, contingency and profit are spread through the prices shown.</p>
        </div>

        <div className={`rounded border p-4 space-y-3 ${signed ? "border-approve bg-approve/5" : "border-rule bg-paper"}`}>
          <h2 className="font-semibold">Review and sign-off</h2>
          {signed ? (
            <>
              <p className="text-sm">Signed off by <b>{e.signoff!.by}</b> on {new Date(e.signoff!.at).toLocaleString("en-CA")}.</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-primary" onClick={() => download("html")}>Download proposal</button>
                {platform().canPrint && <button className="btn" onClick={() => window.print()}>Print or save as PDF</button>}
                <button className="btn" onClick={() => download("csv")}>Download internal estimate</button>
                <button className="btn btn-ghost" onClick={() => set(x => ({ ...x, signoff: undefined }))}>Undo sign-off</button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-inkSoft">Someone has to check the quantities and price before this proposal can go out.</p>
              {blockers.length > 0 && <p className="text-sm text-cloud">Before sign-off: {blockers.join("; ")}.</p>}
              <Field label="Reviewed by"><input className="field" value={signer} onChange={ev => setSigner(ev.target.value)} placeholder="Your name" /></Field>
              <button className="btn btn-primary" disabled={!signer.trim() || blockers.length > 0}
                onClick={() => set(x => ({ ...x, signoff: { by: signer.trim(), at: new Date().toISOString() }, status: x.status === "draft" ? "draft" : x.status }))}>
                I've checked the quantities and price
              </button>
              <button className="btn btn-ghost text-xs" onClick={() => download("csv")}>Download internal estimate (CSV)</button>
            </>
          )}
          {msg && <p className="text-sm">{msg}</p>}
        </div>
      </section>

      <section className="min-w-0">
        <div className="flex items-center gap-2 mb-2"><h2 className="font-semibold">Preview</h2>{!signed && <Badge tone="amber">Draft: not signed off</Badge>}</div>
        <style>{PROPOSAL_CSS}</style>
        <div id="proposal-doc" className="rounded border border-rule shadow-sm overflow-hidden bg-white" dangerouslySetInnerHTML={{ __html: html }} />
      </section>
    </div>
  );
}
