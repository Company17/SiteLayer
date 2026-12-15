"use client";
import { useRef, useState } from "react";
import type { Estimate, ReviewIssue, ScopeKind, TradePack } from "@/lib/estimate/types";
import { uid } from "@/lib/estimate/engine";
import { pdfText, platform, putFile } from "@/lib/estimate/platform";
import { aiErrorText, aiScopeRead } from "@/lib/estimate/ai";
import { Badge } from "./ui";

const KINDS: { kind: ScopeKind; label: string; help: string }[] = [
  { kind: "inclusion", label: "Inclusions", help: "Work in our price" },
  { kind: "exclusion", label: "Exclusions", help: "Work not in our price" },
  { kind: "assumption", label: "Assumptions", help: "Conditions the price relies on" },
  { kind: "clarification", label: "Clarifications", help: "Questions and qualifications for the tender" },
  { kind: "risk", label: "Found in the documents, check it's priced", help: "Easy to miss: price it or exclude it" },
];
const ISSUE_LABEL: Record<ReviewIssue["type"], string> = { missing: "Missing information", conflict: "Conflict", constructability: "Constructability", value: "Value engineering", check: "Checklist" };

export default function ScopeReview({ e, pack, set, aiOn }: { e: Estimate; pack: TradePack; set: (fn: (e: Estimate) => Estimate, undoable?: boolean) => void; aiOn: boolean }) {
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [paste, setPaste] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const addItem = (kind: ScopeKind) => set(x => ({ ...x, scope: [...x.scope, { id: uid(), kind, text: "", source: "Manual" }] }), true);
  const upd = (id: string, text: string) => set(x => ({ ...x, scope: x.scope.map(s => s.id === id ? { ...s, text } : s) }));
  const del = (id: string) => set(x => ({ ...x, scope: x.scope.filter(s => s.id !== id) }), true);
  const move = (id: string, kind: ScopeKind) => set(x => ({ ...x, scope: x.scope.map(s => s.id === id ? { ...s, kind } : s) }), true);

  const readDoc = async (name: string, text: string) => {
    if (!text.trim()) { setMsg("That document has no readable text. Scanned PDFs need text recognition first."); return; }
    setBusy(`AI is reading ${name}…`); setMsg("");
    try {
      const items = await aiScopeRead(pack, name, text, e.scope);
      set(x => ({ ...x, scope: [...x.scope, ...items] }), true);
      setMsg(items.length ? `Added ${items.length} items from ${name}. Check each one; edit or delete anything that doesn't fit.` : "Nothing new found.");
    } catch (err) { setMsg(aiErrorText(err)); } finally { setBusy(""); }
  };

  const onFile = async (f: File) => {
    try {
      if (/\.pdf$/i.test(f.name)) {
        setBusy(`Reading ${f.name}…`);
        const id = uid(); await putFile(id, f);
        const text = await pdfText(id, 60);
        await readDoc(f.name, text);
      } else {
        await readDoc(f.name, await f.text());
      }
    } catch (err) { setBusy(""); setMsg("Couldn't read that file: " + String((err as Error)?.message ?? err)); }
  };

  const setIssue = (id: string, patch: Partial<ReviewIssue>) => set(x => ({ ...x, issues: x.issues.map(i => i.id === id ? { ...i, ...patch } : i) }), true);
  const openIssues = e.issues.filter(i => i.status === "open");
  const rfis = e.issues.filter(i => i.rfi && i.status === "open");

  return (
    <div className="p-4 lg:p-6 grid gap-6 xl:grid-cols-2 max-w-[1400px]">
      <section className="min-w-0 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Scope: inclusions, exclusions and assumptions</h2>
          <p className="text-xs text-inkSoft">Starts from the {pack.short} trade pack. These go straight into the proposal.</p>
        </div>
        <div className="rounded border border-rule bg-paper p-3 space-y-2">
          <div className="text-sm font-semibold">Read the scope of work and specifications</div>
          {aiOn ? (
            <>
              <p className="text-xs text-inkSoft">Add the scope of work, specification sections or addenda (PDF or text). AI drafts scope items and flags requirements that are easy to miss in the price, each with where it came from.</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn" disabled={!!busy} onClick={() => fileRef.current?.click()}>Choose document</button>
                <input ref={fileRef} type="file" accept=".pdf,.txt,.md,text/plain,application/pdf" hidden onChange={ev => { const f = ev.target.files?.[0]; if (f) onFile(f); ev.target.value = ""; }} />
              </div>
              <textarea className="field min-h-[70px]" placeholder="Or paste scope text here" value={paste} onChange={ev => setPaste(ev.target.value)} />
              <button className="btn" disabled={!!busy || !paste.trim()} onClick={() => { readDoc("Pasted scope", paste); setPaste(""); }}>Read pasted text</button>
            </>
          ) : <p className="text-xs text-inkSoft">{platform().aiOffHint} You can write scope items by hand below.</p>}
          {(busy || msg) && <div className="text-sm rounded bg-sheet px-2 py-1.5">{busy || msg}</div>}
        </div>

        {KINDS.map(k => {
          const items = e.scope.filter(s => s.kind === k.kind);
          if (k.kind === "risk" && !items.length) return null;
          return (
            <div key={k.kind} className={`rounded border bg-paper ${k.kind === "risk" ? "border-cloud" : "border-rule"}`}>
              <div className="flex items-center justify-between px-3 py-2 border-b border-rule">
                <div><div className={`text-sm font-semibold ${k.kind === "risk" ? "text-cloud" : ""}`}>{k.label} <span className="text-inkSoft font-normal">({items.length})</span></div><div className="text-xs text-inkSoft">{k.help}</div></div>
                {k.kind !== "risk" && <button className="btn !py-0.5 !px-2 text-xs" onClick={() => addItem(k.kind)}>Add</button>}
              </div>
              <ul className="divide-y divide-rule/60">
                {items.map(s => (
                  <li key={s.id} className="px-3 py-2 flex gap-2 items-start">
                    <div className="flex-1 min-w-0">
                      <textarea rows={1} className="w-full resize-y bg-transparent text-sm outline-none focus:bg-sheet rounded px-1 -mx-1" value={s.text} placeholder="Type the item"
                        onChange={ev => upd(s.id, ev.target.value)} />
                      <div className="text-xs text-inkSoft">{s.source}</div>
                    </div>
                    <select className="field !w-auto !py-0.5 text-xs" value={s.kind} onChange={ev => move(s.id, ev.target.value as ScopeKind)} aria-label="Type">
                      {KINDS.map(o => <option key={o.kind} value={o.kind}>{o.label.split(",")[0].replace("Found in the documents", "Check priced")}</option>)}
                    </select>
                    <button className="text-inkSoft hover:text-cloud px-1" aria-label="Delete" onClick={() => del(s.id)}>✕</button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      <section className="min-w-0 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Design review <Badge tone={openIssues.length ? "amber" : "approve"}>{openIssues.length} open</Badge></h2>
          <p className="text-xs text-inkSoft">Checklist items from the trade pack plus anything AI finds on the drawings (run AI design review from the drawing view).</p>
        </div>
        <ul className="space-y-2">
          {e.issues.map(i => (
            <li key={i.id} className={`rounded border bg-paper p-3 ${i.status === "open" ? "border-rule" : "border-rule/50 opacity-70"}`}>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-inkSoft">{ISSUE_LABEL[i.type]} · {i.source}</div>
                  <div className="text-sm font-medium">{i.title}</div>
                  {i.detail && <div className="text-sm text-inkSoft mt-0.5">{i.detail}</div>}
                  {i.type !== "check" && (
                    <label className="block mt-2"><span className="label">RFI (request for information) to send</span>
                      <textarea rows={2} className="field text-sm" value={i.rfi ?? ""} onChange={ev => setIssue(i.id, { rfi: ev.target.value })} />
                    </label>
                  )}
                </div>
                <select className="field !w-auto !py-0.5 text-xs" value={i.status} onChange={ev => setIssue(i.id, { status: ev.target.value as ReviewIssue["status"] })} aria-label="Status">
                  <option value="open">Open</option><option value="resolved">{i.type === "check" ? "Checked" : "Resolved"}</option><option value="n/a">N/A</option>
                </select>
              </div>
            </li>
          ))}
        </ul>
        <button className="btn" onClick={() => set(x => ({ ...x, issues: [...x.issues, { id: uid(), type: "missing", title: "New issue", detail: "", rfi: "", status: "open", source: "Manual" }] }), true)}>Add an issue</button>

        {rfis.length > 0 && (
          <div className="rounded border border-rule bg-paper p-3">
            <div className="text-sm font-semibold">RFIs ready to send ({rfis.length})</div>
            <ol className="mt-2 list-decimal pl-5 text-sm space-y-1">{rfis.map(i => <li key={i.id}>{i.rfi}</li>)}</ol>
            <p className="text-xs text-inkSoft mt-2">Unanswered RFIs can go in the proposal as clarifications.</p>
            <button className="btn mt-2" onClick={() => set(x => ({ ...x, scope: [...x.scope, ...rfis.filter(r => !x.scope.some(s => s.text === r.rfi)).map(r => ({ id: uid(), kind: "clarification" as const, text: r.rfi!, source: "RFI" }))] }), true)}>Add as clarifications</button>
          </div>
        )}
      </section>
    </div>
  );
}
