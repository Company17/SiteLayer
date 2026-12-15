"use client";
import { useMemo, useState } from "react";
import type { Estimate, ExtraLine, TradePack } from "@/lib/estimate/types";
import { marginForMarkup, money, pct, price, qtyFmt, uid } from "@/lib/estimate/engine";
import { Badge, Num, Stat } from "./ui";

export default function Pricing({ e, pack, set }: { e: Estimate; pack: TradePack; set: (fn: (e: Estimate) => Estimate, undoable?: boolean) => void }) {
  const [whatIf, setWhatIf] = useState<number | null>(null);
  const pr = useMemo(() => price(e), [e]);
  const wi = useMemo(() => (whatIf === null ? null : price(e, whatIf)), [e, whatIf]);
  const st = e.stack, r = e.rates;

  const setStack = (k: keyof Estimate["stack"], v: number) => set(x => ({ ...x, stack: { ...x.stack, [k]: v } }), true);
  const setRate = (k: keyof Estimate["rates"], v: number) => set(x => ({ ...x, rates: { ...x.rates, [k]: v } }), true);
  const setPrice = (id: string, k: "material" | "labour", v: number) => set(x => ({ ...x, prices: { ...x.prices, [id]: { ...x.prices[id], [k]: v } } }), true);
  const setExtra = (id: string, patch: Partial<ExtraLine>) => set(x => ({ ...x, extra: x.extra.map(l => l.id === id ? { ...l, ...patch } : l) }), true);

  const sections = Array.from(new Set(pr.lines.map(l => l.section)));
  const maxSec = Math.max(1, ...pr.sections.map(s => s.price));
  const labourWarn = pr.labourShare > 0.5;
  const shownProfit = whatIf ?? st.profit;

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-[1400px]">
      {/* Headline numbers */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat label="Selling price" value={money(pr.price)} sub="before GST" />
        <Stat label="Direct cost" value={money(pr.direct)} sub={`${Math.round(pr.hours).toLocaleString("en-CA")} labour hours`} />
        <Stat label="Markup on cost" value={pct(pr.markupPct)} sub="profit ÷ total cost" />
        <Stat label="Margin on price" value={pct(pr.marginPct)} sub="profit ÷ selling price" tone="approve" />
        <Stat label="Break-even price" value={money(pr.breakEven)} sub="covers all costs, no profit" />
        <Stat label="Labour share of cost" value={pct(pr.labourShare, 0)} sub={labourWarn ? "High: productivity risk" : "of direct cost"} tone={labourWarn ? "amber" : undefined} />
      </div>
      {pr.reviewCount > 0 && (
        <div className="rounded border border-amber/40 bg-amber/5 px-3 py-2 text-sm"><Badge tone="amber">{pr.reviewCount} to review</Badge> AI takeoffs not yet accepted are already counted below. Check them on the drawings before you sign off.</div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Line items */}
        <section className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Priced items</h2>
            <button className="btn" onClick={() => set(x => ({ ...x, extra: [...x.extra, { id: uid(), name: "New line", section: pack.sections[0], phase: pack.phases[1] ?? pack.phases[0], unit: "ls", qty: 1, material: 0, labour: 0 }] }), true)}>Add a line</button>
          </div>
          <p className="text-xs text-inkSoft mt-1">Quantities come from the drawings and typed quantities. Change any rate here; it only changes this estimate.</p>
          <div className="mt-3 overflow-x-auto rounded border border-rule bg-paper">
            <table className="w-full text-sm">
              <thead className="text-xs text-inkSoft bg-sheet">
                <tr className="text-left">
                  <th className="px-3 py-2 font-medium">Item</th>
                  <th className="px-2 py-2 font-medium text-right">Qty</th>
                  <th className="px-2 py-2 font-medium text-right">Material $/unit</th>
                  <th className="px-2 py-2 font-medium text-right">Labour h/unit</th>
                  <th className="px-2 py-2 font-medium text-right">Material</th>
                  <th className="px-2 py-2 font-medium text-right">Labour</th>
                  <th className="px-3 py-2 font-medium text-right">Direct cost</th>
                </tr>
              </thead>
              {sections.map(sec => {
                const ls = pr.lines.filter(l => l.section === sec);
                return (
                  <tbody key={sec} className="border-t border-rule">
                    <tr><td colSpan={7} className="px-3 pt-3 pb-1 text-xs font-semibold">{sec}</td></tr>
                    {ls.map(l => {
                      const ex = l.extra ? e.extra.find(x => x.id === l.key) : undefined;
                      return (
                        <tr key={l.key} className="border-t border-rule/50 align-middle">
                          <td className="px-3 py-1.5 min-w-[220px]">
                            {ex ? (
                              <div className="flex gap-1 items-center">
                                <input className="field !py-1" value={ex.name} onChange={ev => setExtra(ex.id, { name: ev.target.value })} />
                                <select className="field !py-1 !w-auto" value={ex.section} onChange={ev => setExtra(ex.id, { section: ev.target.value })}>
                                  {pack.sections.map(s => <option key={s}>{s}</option>)}
                                </select>
                                <button className="text-inkSoft hover:text-cloud px-1" aria-label="Remove line" onClick={() => set(x => ({ ...x, extra: x.extra.filter(y => y.id !== ex.id) }), true)}>✕</button>
                              </div>
                            ) : (
                              <span>{l.name} {l.reviewCount > 0 && <Badge tone="amber">review</Badge>}</span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-right whitespace-nowrap tabular-nums">
                            {ex ? <Num className="w-24" value={ex.qty} min={0} suffix={ex.unit} onChange={n => setExtra(ex.id, { qty: n })} /> : qtyFmt(l.qty, l.unit)}
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <Num className="w-24" prefix="$" value={l.materialRate} min={0} onChange={n => ex ? setExtra(ex.id, { material: n }) : setPrice(l.key, "material", n)} />
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <Num className="w-20" value={l.labourRate} min={0} step={0.05} onChange={n => ex ? setExtra(ex.id, { labour: n }) : setPrice(l.key, "labour", n)} />
                          </td>
                          <td className="px-2 py-1.5 text-right tabular-nums">{money(l.material)}</td>
                          <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{money(l.labour)}<div className="text-xs text-inkSoft">{l.hours.toFixed(1)} h</div></td>
                          <td className="px-3 py-1.5 text-right tabular-nums font-medium">{money(l.direct)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                );
              })}
              {!pr.lines.length && <tbody><tr><td colSpan={7} className="px-3 py-6 text-center text-inkSoft">Nothing measured yet. Measure items on the drawings or add a line.</td></tr></tbody>}
              <tfoot className="border-t border-rule bg-sheet text-sm">
                <tr><td className="px-3 py-2" colSpan={4}>Equipment and small tools ({r.equipmentPct}% of material and labour)</td><td colSpan={2} /><td className="px-3 py-2 text-right tabular-nums">{money(pr.equipment)}</td></tr>
                {pr.sub > 0 && <tr><td className="px-3 py-2" colSpan={6}>Sub-subcontracts</td><td className="px-3 py-2 text-right tabular-nums">{money(pr.sub)}</td></tr>}
                <tr className="font-semibold"><td className="px-3 py-2" colSpan={4}>Direct cost</td><td className="px-2 py-2 text-right tabular-nums">{money(pr.material)}</td><td className="px-2 py-2 text-right tabular-nums">{money(pr.labour)}</td><td className="px-3 py-2 text-right tabular-nums">{money(pr.direct)}</td></tr>
              </tfoot>
            </table>
          </div>

          <h3 className="text-sm font-semibold mt-6">Rates for this estimate</h3>
          <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-3">
            <label><span className="label">Labour rate, loaded ($/hour)</span><Num className="w-full" prefix="$" value={r.labourRate} min={0} onChange={n => setRate("labourRate", n)} /></label>
            <label><span className="label">Material price factor</span><Num className="w-full" value={r.materialFactor} step={0.01} min={0} suffix="×" onChange={n => setRate("materialFactor", n)} title="1.00 = trade pack prices. 1.08 = 8% above." /></label>
            <label><span className="label">Equipment and tools (%)</span><Num className="w-full" value={r.equipmentPct} min={0} suffix="%" onChange={n => setRate("equipmentPct", n)} /></label>
            <label><span className="label">Sub-subcontracts ($)</span><Num className="w-full" prefix="$" value={r.sub} min={0} onChange={n => setRate("sub", n)} /></label>
          </div>
        </section>

        {/* Cost stack and margin */}
        <section className="space-y-4 min-w-0">
          <div className="rounded border border-rule bg-paper p-4">
            <h2 className="text-lg font-semibold">From cost to price</h2>
            <table className="w-full text-sm mt-3">
              <tbody>
                <Row label="Direct cost" value={pr.direct} strong />
                <Row label="Site overhead" pctInput={<Num className="w-20" value={st.siteOverhead} min={0} suffix="%" onChange={n => setStack("siteOverhead", n)} />} value={pr.siteOverhead} />
                <Row label="Company overhead" pctInput={<Num className="w-20" value={st.companyOverhead} min={0} suffix="%" onChange={n => setStack("companyOverhead", n)} />} value={pr.companyOverhead} />
                <Row label="Contingency" pctInput={<Num className="w-20" value={st.contingency} min={0} suffix="%" onChange={n => setStack("contingency", n)} />} value={pr.contingency} />
                <Row label="Total cost" value={pr.cost} strong />
                <Row label="Profit (markup on cost)" pctInput={<Num className="w-20" value={st.profit} min={0} suffix="%" onChange={n => setStack("profit", n)} />} value={pr.profit} accent />
                <Row label="Bonds and insurance" pctInput={<Num className="w-20" value={st.bonds} min={0} suffix="%" onChange={n => setStack("bonds", n)} />} value={pr.bonds} />
                <Row label="Selling price" value={pr.price} strong big />
              </tbody>
            </table>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded bg-sheet p-2"><div className="text-inkSoft">Markup on cost</div><div className="text-base font-semibold tabular-nums">{pct(pr.markupPct)}</div></div>
              <div className="rounded bg-approve/10 p-2"><div className="text-inkSoft">Margin on price</div><div className="text-base font-semibold tabular-nums text-approve">{pct(pr.marginPct)}</div></div>
              <div className="rounded bg-sheet p-2"><div className="text-inkSoft">Total markup on direct cost</div><div className="text-base font-semibold tabular-nums">{pct(pr.totalMarkupPct)}</div></div>
              <div className="rounded bg-sheet p-2"><div className="text-inkSoft">Gross margin (price − direct)</div><div className="text-base font-semibold tabular-nums">{pct(pr.grossMarginPct)}</div></div>
            </div>
            <p className="text-xs text-inkSoft mt-3">A {st.profit}% markup on cost is a {pct(marginForMarkup(st.profit / 100))} margin on price. Mixing the two up is one of the most common ways subcontractors under-price.</p>
          </div>

          <div className="rounded border border-rule bg-paper p-4">
            <h3 className="font-semibold">What if?</h3>
            <p className="text-xs text-inkSoft">Drag to try a different profit without changing the estimate.</p>
            <input type="range" min={0} max={30} step={0.5} value={shownProfit} className="w-full mt-3 accent-[#C8322B]" aria-label="Profit percent"
              onChange={ev => setWhatIf(parseFloat(ev.target.value))} />
            <div className="flex justify-between text-xs text-inkSoft"><span>0%</span><span>Profit {shownProfit}%</span><span>30%</span></div>
            {wi && (
              <div className="mt-3 text-sm space-y-1">
                <div className="flex justify-between"><span>Price</span><span className="tabular-nums font-semibold">{money(wi.price)} <span className="text-xs text-inkSoft">({wi.price >= pr.price ? "+" : ""}{money(wi.price - pr.price)})</span></span></div>
                <div className="flex justify-between"><span>Profit</span><span className="tabular-nums">{money(wi.profit)}</span></div>
                <div className="flex justify-between"><span>Margin on price</span><span className="tabular-nums">{pct(wi.marginPct)}</span></div>
                <div className="flex gap-2 pt-2">
                  <button className="btn btn-primary" onClick={() => { setStack("profit", whatIf!); setWhatIf(null); }}>Use {whatIf}%</button>
                  <button className="btn" onClick={() => setWhatIf(null)}>Reset</button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded border border-rule bg-paper p-4">
            <h3 className="font-semibold">Margin by section</h3>
            <p className="text-xs text-inkSoft">Set a different profit for a section if it carries more risk, or to sharpen a competitive part of the price.</p>
            <ul className="mt-3 space-y-3">
              {pr.sections.map(s => (
                <li key={s.section} className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{s.section}</span>
                    <span className="tabular-nums text-xs text-inkSoft whitespace-nowrap">{money(s.price)} · {pct(s.margin)}</span>
                  </div>
                  <div className="mt-1 h-2 rounded bg-sheet overflow-hidden"><div className="h-full bg-ink" style={{ width: `${(s.price / maxSec) * 100}%` }} /></div>
                  {s.section !== "Sub-subcontracts" && (
                    <div className="mt-1 flex items-center gap-2 text-xs text-inkSoft">
                      Profit for this section
                      <Num className="w-20" value={e.sectionProfit[s.section] ?? st.profit} min={0} suffix="%" onChange={n => set(x => ({ ...x, sectionProfit: { ...x.sectionProfit, [s.section]: n } }), true)} />
                      {e.sectionProfit[s.section] !== undefined && <button className="underline" onClick={() => set(x => { const sp = { ...x.sectionProfit }; delete sp[s.section]; return { ...x, sectionProfit: sp }; }, true)}>reset</button>}
                    </div>
                  )}
                </li>
              ))}
              {!pr.sections.length && <li className="text-xs text-inkSoft">Sections appear once items are measured.</li>}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}

function Row({ label, value, pctInput, strong, big, accent }: { label: string; value: number; pctInput?: React.ReactNode; strong?: boolean; big?: boolean; accent?: boolean }) {
  return (
    <tr className={strong ? "border-t border-rule" : ""}>
      <td className={`py-1.5 ${strong ? "font-semibold" : ""}`}>{label}</td>
      <td className="py-1.5 text-right">{pctInput}</td>
      <td className={`py-1.5 pl-3 text-right tabular-nums whitespace-nowrap ${strong ? "font-semibold" : ""} ${big ? "text-lg" : ""} ${accent ? "text-approve" : ""}`}>{money(value)}</td>
    </tr>
  );
}
