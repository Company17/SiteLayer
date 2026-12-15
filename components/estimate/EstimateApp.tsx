"use client";
import { useEffect, useMemo, useState } from "react";
import type { Estimate } from "@/lib/estimate/types";
import { TRADE_PACKS, packById } from "@/lib/estimate/tradePacks";
import { money, pct, price, uid } from "@/lib/estimate/engine";
import { newEstimate } from "@/lib/estimate/sample";
import { platform } from "@/lib/estimate/platform";
import { useEstimates } from "./useEstimates";
import TakeoffView from "./Takeoff";
import Pricing from "./Pricing";
import Programme from "./Programme";
import ScopeReview from "./ScopeReview";
import ProposalView from "./Proposal";
import { Badge, ConfirmButton, Field } from "./ui";

type Tab = "takeoff" | "pricing" | "programme" | "scope" | "proposal";
const TABS: [Tab, string][] = [["takeoff", "Drawings and takeoff"], ["pricing", "Pricing and margin"], ["programme", "Programme"], ["scope", "Scope and review"], ["proposal", "Proposal"]];
const STATUS: Estimate["status"][] = ["draft", "submitted", "won", "lost"];
const statusTone = (s: Estimate["status"]) => (s === "won" ? "approve" : s === "lost" ? "cloud" : s === "submitted" ? "amber" : "ink") as "approve" | "cloud" | "amber" | "ink";

function readHash(): { id?: string; tab: Tab } {
  try {
    const m = window.location.hash.match(/^#est-([A-Za-z0-9-]+)(?:-(takeoff|pricing|programme|scope|proposal))?$/);
    return m ? { id: m[1], tab: (m[2] as Tab) ?? "takeoff" } : { tab: "takeoff" };
  } catch { return { tab: "takeoff" }; }
}

export default function EstimateApp({ homeHref, projectsHref }: { homeHref?: string; projectsHref?: string }) {
  const store = useEstimates();
  const [route, setRoute] = useState<{ id?: string; tab: Tab }>({ tab: "takeoff" });
  const [aiOn, setAiOn] = useState(false);

  useEffect(() => {
    setRoute(readHash());
    const on = () => setRoute(readHash());
    window.addEventListener("hashchange", on);
    platform().aiAvailable().then(setAiOn).catch(() => setAiOn(false));
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const go = (id?: string, tab: Tab = "takeoff") => {
    const h = id ? `#est-${id}-${tab}` : "#estimates";
    try { if (window.location.hash !== h) window.history.pushState(null, "", h); } catch { /* sandboxed */ }
    setRoute({ id, tab });
  };

  if (!store.list) return <div className="p-6 text-inkSoft">Loading estimates…</div>;
  const est = route.id ? store.list.find(e => e.id === route.id) : undefined;
  if (est) return <EstimateShell e={est} tab={route.tab} go={go} store={store} aiOn={aiOn} />;
  return <EstimateList store={store} go={go} homeHref={homeHref} projectsHref={projectsHref} aiOn={aiOn} />;
}

function EstimateList({ store, go, homeHref, projectsHref, aiOn }: { store: ReturnType<typeof useEstimates>; go: (id?: string, tab?: Tab) => void; homeHref?: string; projectsHref?: string; aiOn: boolean }) {
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", client: "", location: "", due: "", tradeId: "hvac" });
  const list = store.list!;
  const rows = useMemo(() => list.map(e => ({ e, pr: price(e) })), [list]);
  const open = rows.filter(r => r.e.status === "draft" || r.e.status === "submitted");
  const won = rows.filter(r => r.e.status === "won"), lost = rows.filter(r => r.e.status === "lost");
  const winRate = won.length + lost.length ? won.length / (won.length + lost.length) : null;

  const create = () => {
    const e = newEstimate(form.tradeId, { name: form.name.trim() || "New estimate", client: form.client, location: form.location, ...(form.due ? { due: form.due } : {}) });
    store.add(e); setCreating(false); setForm({ ...form, name: "", client: "", location: "", due: "" });
    go(e.id, "takeoff");
  };

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Estimates</h1>
          <p className="text-sm text-inkSoft mt-1">Drawings in, costed proposal out. Every quantity traces back to a mark on a sheet.</p>
        </div>
        <div className="flex gap-2">
          {homeHref && <a className="btn" href={homeHref}>About SiteLayer</a>}
          {projectsHref && <a className="btn" href={projectsHref}>Projects</a>}
          <button className="btn btn-primary" onClick={() => setCreating(c => !c)}>New estimate</button>
        </div>
      </div>

      {creating && (
        <div className="mt-4 rounded border border-ink/30 bg-paper p-4 grid gap-3 md:grid-cols-3">
          <Field label="Tender name"><input autoFocus className="field" value={form.name} onChange={ev => setForm({ ...form, name: ev.target.value })} placeholder="e.g. Kitsilano clinic fit-out" /></Field>
          <Field label="Trade"><select className="field" value={form.tradeId} onChange={ev => setForm({ ...form, tradeId: ev.target.value })}>{TRADE_PACKS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="General contractor"><input className="field" value={form.client} onChange={ev => setForm({ ...form, client: ev.target.value })} /></Field>
          <Field label="Location"><input className="field" value={form.location} onChange={ev => setForm({ ...form, location: ev.target.value })} /></Field>
          <Field label="Tender due"><input type="date" className="field" value={form.due} onChange={ev => setForm({ ...form, due: ev.target.value })} /></Field>
          <div className="flex items-end gap-2"><button className="btn btn-primary" onClick={create}>Create and add drawings</button><button className="btn btn-ghost" onClick={() => setCreating(false)}>Cancel</button></div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
        <div className="rounded border border-rule bg-paper p-3"><div className="text-xs text-inkSoft">Open tenders</div><div className="text-xl font-semibold">{open.length}</div></div>
        <div className="rounded border border-rule bg-paper p-3"><div className="text-xs text-inkSoft">Value being bid</div><div className="text-xl font-semibold tabular-nums">{money(open.reduce((s, r) => s + r.pr.price, 0))}</div></div>
        <div className="rounded border border-rule bg-paper p-3"><div className="text-xs text-inkSoft">Won</div><div className="text-xl font-semibold tabular-nums">{money(won.reduce((s, r) => s + r.pr.price, 0))}</div></div>
        <div className="rounded border border-rule bg-paper p-3"><div className="text-xs text-inkSoft">Win rate</div><div className="text-xl font-semibold">{winRate === null ? "–" : pct(winRate, 0)}</div></div>
      </div>

      <div className="mt-6 overflow-x-auto rounded border border-rule bg-paper">
        <table className="w-full text-sm">
          <thead className="bg-sheet text-xs text-inkSoft"><tr className="text-left">
            <th className="px-3 py-2 font-medium">Tender</th><th className="px-3 py-2 font-medium">Trade</th><th className="px-3 py-2 font-medium">Due</th>
            <th className="px-3 py-2 font-medium text-right">Price</th><th className="px-3 py-2 font-medium text-right">Margin</th><th className="px-3 py-2 font-medium">Status</th><th />
          </tr></thead>
          <tbody>
            {rows.map(({ e, pr }) => (
              <tr key={e.id} className="border-t border-rule hover:bg-sheet/60">
                <td className="px-3 py-2"><button className="text-left font-medium hover:underline" onClick={() => go(e.id, "takeoff")}>{e.name}</button><div className="text-xs text-inkSoft">{e.client || "No general contractor yet"}{e.location ? ` · ${e.location}` : ""}</div></td>
                <td className="px-3 py-2 whitespace-nowrap">{packById(e.tradeId).short}</td>
                <td className="px-3 py-2 whitespace-nowrap">{e.due}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(pr.price)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{pct(pr.marginPct)}</td>
                <td className="px-3 py-2">
                  <select className="field !w-auto !py-0.5 text-xs" value={e.status} onChange={ev => store.update(e.id, x => ({ ...x, status: ev.target.value as Estimate["status"] }))}>
                    {STATUS.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                  </select>
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button className="btn !py-0.5 !px-2 text-xs" onClick={() => go(e.id, "takeoff")}>Open</button>{" "}
                  <button className="btn !py-0.5 !px-2 text-xs" onClick={() => store.add({ ...structuredClone(e), id: uid(), name: e.name + " (copy)", status: "draft", signoff: undefined })}>Copy</button>{" "}
                  <ConfirmButton className="btn !py-0.5 !px-2 text-xs" armedLabel="Delete?" onConfirm={() => store.remove(e.id)}>Delete</ConfirmButton>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="px-3 py-8 text-center text-inkSoft">No estimates yet. Start one, or <button className="underline" onClick={store.resetDemo}>load the sample</button>.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-inkSoft mt-3">
        Estimates and drawings are saved in this browser. {aiOn ? "AI takeoff is on." : "AI takeoff is off here."}{" "}
        <button className="underline" onClick={store.resetDemo}>Reset the sample estimate</button>
      </p>
    </div>
  );
}

function EstimateShell({ e, tab, go, store, aiOn }: { e: Estimate; tab: Tab; go: (id?: string, tab?: Tab) => void; store: ReturnType<typeof useEstimates>; aiOn: boolean }) {
  const pack = packById(e.tradeId);
  const set = (fn: (x: Estimate) => Estimate, undoable = false) => store.update(e.id, fn, undoable);
  const pr = useMemo(() => price(e), [e]);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "z") { ev.preventDefault(); store.undo(e.id); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex flex-col h-[100dvh] min-h-0">
      <header className="border-b border-rule bg-paper">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
          <button className="btn btn-ghost !px-2" onClick={() => go(undefined)} aria-label="All estimates">← Estimates</button>
          <div className="min-w-0 flex-1">
            {editing ? (
              <input autoFocus className="field !py-0.5 font-semibold" value={e.name} onChange={ev => set(x => ({ ...x, name: ev.target.value }))} onBlur={() => setEditing(false)} onKeyDown={ev => { if (ev.key === "Enter") setEditing(false); }} />
            ) : (
              <button className="font-semibold truncate max-w-full text-left hover:underline" onClick={() => setEditing(true)} title="Rename">{e.name}</button>
            )}
            <div className="text-xs text-inkSoft truncate">{pack.name} · {e.client || "General contractor not set"} · due {e.due}</div>
          </div>
          <Badge tone={statusTone(e.status)}>{e.status}</Badge>
          <div className="text-right">
            <div className="font-semibold tabular-nums">{money(pr.price)}</div>
            <div className="text-xs text-inkSoft tabular-nums">margin {pct(pr.marginPct)}{pr.reviewCount ? ` · ${pr.reviewCount} to review` : ""}</div>
          </div>
          <button className="btn !py-1" onClick={() => store.undo(e.id)} disabled={!store.canUndo(e.id)} title="Undo (Cmd+Z)">Undo</button>
        </div>
        <nav className="flex overflow-x-auto px-2 -mb-px">
          {TABS.map(([t, label]) => (
            <button key={t} onClick={() => go(e.id, t)}
              className={`px-3 py-2 text-sm whitespace-nowrap border-b-2 ${tab === t ? "border-cloud font-medium" : "border-transparent text-inkSoft hover:text-ink"}`}>{label}</button>
          ))}
        </nav>
      </header>
      <div className={`flex-1 min-h-0 ${tab === "takeoff" ? "" : "overflow-y-auto"}`}>
        {tab === "takeoff" && <TakeoffView e={e} pack={pack} set={set} aiOn={aiOn} onReviewIssues={() => go(e.id, "scope")} />}
        {tab === "pricing" && <Pricing e={e} pack={pack} set={set} />}
        {tab === "programme" && <Programme e={e} pack={pack} set={set} />}
        {tab === "scope" && <ScopeReview e={e} pack={pack} set={set} aiOn={aiOn} />}
        {tab === "proposal" && <ProposalView e={e} pack={pack} set={set} />}
      </div>
    </div>
  );
}
